import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const startSaspayDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      amount: z.number().int().min(500).max(1_000_000),
      phone: z.string().regex(/^\d{8}$/, "Numéro Niger à 8 chiffres"),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saspayFetch, pickId, pickStatus } = await import("./saspay.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;
    const email = (context.claims as any)?.email ?? undefined;
    const idem = crypto.randomUUID();

    const { data: row, error } = await supabaseAdmin
      .from("saspay_payments" as any)
      .insert({ user_id: userId, amount: data.amount, phone: `227${data.phone}`, idempotency_key: idem })
      .select("id").single();
    if (error) throw new Error("Impossible de créer le paiement");
    const localId = (row as any).id as string;

    const r = await saspayFetch("/payments/softpay/", {
      method: "POST",
      idempotencyKey: idem,
      body: JSON.stringify({
        amount: `${data.amount}.00`,
        currency: "XOF",
        country: "NE",
        network: "airtel_ne",
        customer: { first_name: "Membre", last_name: "ADS", phone: `+227${data.phone}`, email },
        metadata: { ads_payment_id: localId, user_id: userId },
      }),
    });

    if (!r.ok) {
      await supabaseAdmin.from("saspay_payments" as any).update({ status: "FAILED", raw: r.json }).eq("id", localId);
      const msg = r.json?.detail || r.json?.message || r.json?.error || `Erreur SasPay (${r.status})`;
      return { ok: false as const, error: String(msg) };
    }
    const providerId = pickId(r.json);
    const checkoutUrl = r.json?.checkout_url || r.json?.data?.checkout_url || null;
    await supabaseAdmin.from("saspay_payments" as any)
      .update({ provider_payment_id: providerId, checkout_url: checkoutUrl, status: pickStatus(r.json) || "PENDING", raw: r.json })
      .eq("id", localId);
    return { ok: true as const, id: localId, checkoutUrl: checkoutUrl as string | null };
  });

export const checkSaspayDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: own } = await context.supabase.from("saspay_payments" as any).select("id").eq("id", data.id).maybeSingle();
    if (!own) throw new Error("Introuvable");
    const { reconcileSaspayPayment } = await import("./saspay.server");
    return reconcileSaspayPayment(data.id);
  });
