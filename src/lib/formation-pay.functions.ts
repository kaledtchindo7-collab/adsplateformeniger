import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const phone = z.string().trim().regex(/^\+?[0-9]{8,15}$/, "Numéro international à 8–15 chiffres");
const country = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default("NE");
const network = z.string().trim().toLowerCase().regex(/^[a-z0-9_]{2,50}$/).default("airtel_ne");
const paymentAccess = z.object({ id: z.string().uuid(), token: z.string().min(20).max(100) });

async function ownedFormationPayment(id: string, token: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: p } = await supabaseAdmin
    .from("formation_payments")
    .select("id,access_token,buyer_id")
    .eq("id", id)
    .maybeSingle();
  if (!p || p.access_token !== token) return null;
  return { supabaseAdmin, payment: p };
}

export const startFormationPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ formationId: z.string().uuid(), phone, country, network }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { startFormationSaspay } = await import("./saspay.server");
    const c = context.claims as { email?: string; user_metadata?: { full_name?: string } };
    return startFormationSaspay({
      formationId: data.formationId,
      buyerId: context.userId!,
      phone: data.phone,
      country: data.country,
      network: data.network,
      email: c?.email,
      name: c?.user_metadata?.full_name,
    });
  });

export const confirmFormationPaymentOtp = createServerFn({ method: "POST" })
  .inputValidator((d) => paymentAccess.extend({ otp: z.string().trim().regex(/^[0-9]{4,8}$/) }).parse(d))
  .handler(async ({ data }) => {
    const owned = await ownedFormationPayment(data.id, data.token);
    if (!owned) return { ok: false as const, error: "Paiement introuvable" };
    const { confirmPaymentOtp } = await import("./saspay.server");
    return confirmPaymentOtp("formation_payments", data.id, data.otp);
  });

export const retryFormationPayment = createServerFn({ method: "POST" })
  .inputValidator((d) => paymentAccess.extend({ method: network }).parse(d))
  .handler(async ({ data }) => {
    const owned = await ownedFormationPayment(data.id, data.token);
    if (!owned) return { ok: false as const, error: "Paiement introuvable" };
    const { retryPayment } = await import("./saspay.server");
    return retryPayment("formation_payments", data.id, data.method);
  });

// The secret access token authorizes status checks without exposing member data.
export const checkFormationPayment = createServerFn({ method: "POST" })
  .inputValidator((d) => paymentAccess.parse(d))
  .handler(async ({ data }) => {
    const owned = await ownedFormationPayment(data.id, data.token);
    if (!owned) return { status: "NOT_FOUND" as string };
    const { reconcileFormationPayment } = await import("./saspay.server");
    const r = await reconcileFormationPayment(owned.payment.id);
    return { status: r.status as string };
  });
