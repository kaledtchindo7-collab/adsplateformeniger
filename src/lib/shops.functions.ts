import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { belongsToShop, whatsappNumber } from "./shop-policy";

/**
 * Colonnes lisibles publiquement (visiteurs anon) : AUCUN numéro WhatsApp ni
 * donnée privée du vendeur — les échanges passent par la messagerie interne.
 */
const SHOP_PUBLIC_COLUMNS =
  "id,slug,name,description,owner_id,city,logo_url,featured,status,banner_url,category,district,hours,delivery_info,payment_methods,return_policy";

/** Colonnes réservées au propriétaire connecté (dont son contact WhatsApp). */
const SHOP_OWNER_COLUMNS = `${SHOP_PUBLIC_COLUMNS},whatsapp,rejection_reason,submitted_at`;

export const getPublicCatalog = createServerFn({ method: "GET" }).handler(async () => {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  const url = process.env["SUPABASE_URL"];
  if (!key || !url) throw new Error("Catalogue indisponible");
  const client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`)
          headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
  const [shops, products] = await Promise.all([
    client
      .from("boutiques")
      .select(SHOP_PUBLIC_COLUMNS)
      .eq("active", true)
      .eq("status", "approved")
      .order("sort_order"),
    client
      .from("products_publics")
      .select(
        "id,title,price,image_url,boutique_id,seller_id,category,product_type,featured,sales_count,stock_qty",
      )
      .order("created_at", { ascending: false }),
  ]);
  if (shops.error) console.error("Catalogue: boutiques indisponibles", shops.error.message);
  if (products.error) console.error("Catalogue: produits indisponibles", products.error.message);
  if (shops.error || products.error)
    return {
      shops: shops.data ?? [],
      products: [] as NonNullable<typeof products.data>,
      unavailable: true as const,
    };
  return {
    shops: shops.data ?? [],
    products: (products.data ?? []).filter(
      (p) => p.id && p.title && shops.data?.some((s) => belongsToShop(p, s)),
    ),
    unavailable: false as const,
  };
});

export const getMyShop = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: id, error: ensureError } = await context.supabase.rpc("ensure_my_boutique");
    if (ensureError || !id) throw new Error("Boutique indisponible");
    const { data, error } = await context.supabase
      .from("boutiques")
      .select(SHOP_OWNER_COLUMNS)
      .eq("id", id)
      .eq("owner_id", context.userId)
      .single();
    if (error || !data) throw new Error("Boutique introuvable");
    return data;
  });

/** Champs modifiables par le vendeur (brouillon). La validation définitive est faite par la base (RPC save_my_shop_draft). */
const shopDraftSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(1000).optional(),
  category: z.string().trim().max(80).nullish(),
  city: z.string().trim().max(100).nullish(),
  district: z.string().trim().max(120).nullish(),
  whatsapp: z.string().trim().max(30).nullish(),
  hours: z.string().trim().max(200).nullish(),
  delivery_info: z.string().trim().max(600).nullish(),
  payment_methods: z.array(z.string().trim().min(1).max(40)).max(8).nullish(),
  return_policy: z.string().trim().max(600).nullish(),
  logo_url: z.string().max(2000).nullish(),
  banner_url: z.string().max(2000).nullish(),
});

export const saveMyShop = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => shopDraftSchema.parse(input))
  .handler(async ({ data, context }) => {
    if (data.whatsapp) {
      const phone = whatsappNumber(data.whatsapp);
      if (!phone)
        throw new Error("Indiquez le numéro WhatsApp au bon format (8 chiffres ou avec indicatif)");
      data.whatsapp = phone;
    }
    const payload = Object.fromEntries(
      Object.entries(data)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => [key, value === "" ? null : value]),
    );
    if (Object.keys(payload).length === 0) return { ok: true, status: null };
    const { error } = await context.supabase.rpc("save_my_shop_draft", { _data: payload });
    if (error) throw new Error(error.message);
    return { ok: true, status: null };
  });

export const submitMyShopForValidation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await context.supabase.rpc("submit_my_shop_for_validation");
    if (error) throw new Error(error.message);
    // Email « boutique soumise » au membre — meilleure effort, jamais bloquant.
    try {
      const { data: shop } = await context.supabase
        .from("boutiques")
        .select("id")
        .eq("owner_id", context.userId)
        .maybeSingle();
      if (shop) {
        const { sendShopStatusEmail } = await import("./member-emails.server");
        void sendShopStatusEmail({
          shopId: (shop as { id: string }).id,
          status: "submitted",
        }).catch(() => {});
      }
    } catch {
      /* jamais bloquant */
    }
    // Alerte externe (Telegram / email / WhatsApp admin) — meilleure effort
    try {
      const { sendAdminAlert } = await import("@/lib/admin-alerts.server");
      void sendAdminAlert({
        kind: "shop_validation",
        title: "Boutique soumise à validation",
        body: "Un membre vient de soumettre sa boutique pour validation. À examiner dans Admin > Validations.",
        link: "/admin/validations",
      });
    } catch {
      /* l'alerte ne doit jamais bloquer la soumission */
    }
    return { ok: true };
  });

const decisionSchema = z.object({
  shop_id: z.string().uuid(),
  decision: z.enum(["approve", "reject", "suspend", "reinstate"]),
  reason: z.string().trim().max(600).optional(),
});

/** Décision de l'administrateur sur une boutique : le motif est obligatoire pour refuser ou suspendre (vérifié en base). */
export const decideShopValidation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => decisionSchema.parse(input))
  .handler(async ({ data, context }) => {
    if (
      data.decision !== "approve" &&
      data.decision !== "reinstate" &&
      (!data.reason || data.reason.length < 3)
    ) {
      throw new Error("Motif obligatoire pour un refus ou une suspension");
    }
    const { error } = await context.supabase.rpc("decide_shop_validation", {
      _shop_id: data.shop_id,
      _decision: data.decision,
      ...(data.decision === "reject" || data.decision === "suspend"
        ? { _reason: data.reason?.trim() ?? "" }
        : {}),
    });
    if (error) throw new Error(error.message);
    // Email « boutique approuvée / refusée » au propriétaire — meilleure effort.
    try {
      const { sendShopStatusEmail } = await import("./member-emails.server");
      void sendShopStatusEmail({
        shopId: data.shop_id,
        status:
          data.decision === "approve" || data.decision === "reinstate" ? "approved" : "refused",
        refusalReason: data.reason,
      }).catch(() => {});
    } catch {
      /* jamais bloquant */
    }
    return { ok: true };
  });
