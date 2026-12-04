import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const delivery = z.object({ city: z.string().trim().min(2).max(60), address: z.string().trim().min(3).max(200), phone: z.string().trim().min(8).max(20), notes: z.string().trim().max(300).optional() }).nullable().optional();
const phone = z.string().trim().regex(/^\+?[0-9]{8,15}$/, "Numéro international à 8–15 chiffres");
const country = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default("NE");
const network = z.string().trim().toLowerCase().regex(/^[a-z0-9_]{2,50}$/).default("airtel_ne");
const paymentAccess = z.object({ id: z.string().uuid(), token: z.string().min(20).max(100) });

async function ownedProductPayment(id: string, token: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: p } = await supabaseAdmin.from("product_payments").select("id,access_token,product_id").eq("id", id).maybeSingle();
  if (!p || p.access_token !== token) return null;
  return { supabaseAdmin, payment: p };
}

export const startGuestProductPayment = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ productId: z.string().uuid(), phone, country, network, name: z.string().trim().min(2).max(80), delivery }).parse(d))
  .handler(async ({ data }) => {
    const { startProductSaspay } = await import("./saspay.server");
    return startProductSaspay({ productId: data.productId, phone: data.phone, country: data.country, network: data.network, name: data.name, delivery: data.delivery ?? null });
  });

export const startMemberProductPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ productId: z.string().uuid(), phone, country, network, delivery }).parse(d))
  .handler(async ({ data, context }) => {
    const { startProductSaspay } = await import("./saspay.server");
    const c = context.claims as { email?: string; user_metadata?: { full_name?: string } };
    return startProductSaspay({ productId: data.productId, phone: data.phone, country: data.country, network: data.network, buyerId: context.userId, email: c?.email, name: c?.user_metadata?.full_name, delivery: data.delivery ?? null });
  });

export const confirmProductPaymentOtp = createServerFn({ method: "POST" })
  .inputValidator((d) => paymentAccess.extend({ otp: z.string().trim().regex(/^[0-9]{4,8}$/) }).parse(d))
  .handler(async ({ data }) => {
    const owned = await ownedProductPayment(data.id, data.token);
    if (!owned) return { ok: false as const, error: "Paiement introuvable" };
    const { confirmPaymentOtp } = await import("./saspay.server");
    return confirmPaymentOtp("product_payments", data.id, data.otp);
  });

export const retryProductPayment = createServerFn({ method: "POST" })
  .inputValidator((d) => paymentAccess.extend({ method: network }).parse(d))
  .handler(async ({ data }) => {
    const owned = await ownedProductPayment(data.id, data.token);
    if (!owned) return { ok: false as const, error: "Paiement introuvable" };
    const { retryPayment } = await import("./saspay.server");
    return retryPayment("product_payments", data.id, data.method);
  });

// The secret access token authorizes guest status checks; files remain in private storage.
export const checkProductPayment = createServerFn({ method: "POST" })
  .inputValidator((d) => paymentAccess.parse(d))
  .handler(async ({ data }) => {
    const owned = await ownedProductPayment(data.id, data.token);
    if (!owned) return { status: "NOT_FOUND" as string, url: null as string | null };
    const { reconcileProductPayment } = await import("./saspay.server");
    const r = await reconcileProductPayment(owned.payment.id);
    if (r.status !== "SUCCESS") return { status: r.status as string, url: null as string | null };
    const { data: prod } = await owned.supabaseAdmin.from("products").select("file_url,product_type").eq("id", owned.payment.product_id).maybeSingle();
    if (prod?.product_type === "physical" || !prod?.file_url || !prod.file_url.startsWith("product-files/")) {
      return { status: "SUCCESS", url: null as string | null };
    }
    const path = prod.file_url.slice("product-files/".length);
    const { data: signed, error } = await owned.supabaseAdmin.storage.from("product-files").createSignedUrl(path, 120, { download: true });
    return { status: "SUCCESS", url: error || !signed ? null : signed.signedUrl };
  });
