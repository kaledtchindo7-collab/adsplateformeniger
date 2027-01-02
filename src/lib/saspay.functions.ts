import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const countrySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/);
const networkSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{2,50}$/);
const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9]{8,15}$/, "Numéro international à 8–15 chiffres");
const otpSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{4,8}$/);

function rowsOf(json: any): any[] {
  const value = json?.data ?? json;
  if (Array.isArray(value)) return value;
  for (const key of ["results", "rates", "methods", "countries"]) {
    if (Array.isArray(value?.[key])) return value[key];
  }
  return [];
}

/**
 * Zones de paiement réellement actives sur ADS : le catalogue SasPay peut
 * couvrir d'autres pays (Cameroun, Tchad…), mais la plateforme n'opère
 * aujourd'hui qu'au Niger (support, livraison, validation). Seuls les pays et
 * opérateurs listés ici sont proposés — étendre cette liste à l'ouverture
 * d'une nouvelle zone.
 */
const ACTIVE_PAYMENT_COUNTRIES = new Set(["NE"]);

/** Public, sanitized catalog: no merchant balance, credential or private rate is returned. */
export const getSaspayPaymentOptions = createServerFn({ method: "GET" }).handler(async () => {
  const { saspayFetch } = await import("./saspay.server");
  const [countriesResponse, ratesResponse] = await Promise.all([
    saspayFetch("/countries/", { method: "GET" }),
    saspayFetch("/pricing/my-rates/", { method: "GET" }),
  ]);
  const countries = rowsOf(countriesResponse.json)
    .map((c) => ({
      code: String(c.iso_code ?? c.code ?? c.country_code ?? "").toUpperCase(),
      name: String(c.name ?? c.country ?? c.iso_code ?? ""),
      currency: String(
        c.default_currency ??
          c.currency ??
          (["CM", "CF", "TD", "CG", "GQ", "GA"].includes(String(c.iso_code).toUpperCase())
            ? "XAF"
            : "XOF"),
      ).toUpperCase(),
    }))
    .filter((c) => /^[A-Z]{2}$/.test(c.code) && ACTIVE_PAYMENT_COUNTRIES.has(c.code));
  const methods = rowsOf(ratesResponse.json)
    .map((m) => {
      const country =
        m.country && typeof m.country === "object"
          ? (m.country.iso_code ?? m.country.code)
          : (m.country ?? m.country_code ?? m.iso_code);
      const networkCode = m.network_code ?? m.method ?? m.network ?? m.code;
      const networkName = m.network_name ?? m.label ?? m.name ?? m.operator ?? networkCode;
      return {
        id: String(networkCode ?? "").toLowerCase(),
        label: String(networkName ?? "Mobile Money"),
        country: String(country ?? "").toUpperCase(),
        active: m.is_active !== false && m.active !== false,
      };
    })
    .filter(
      (m) =>
        /^[a-z0-9_]{2,50}$/.test(m.id) &&
        /^[A-Z]{2}$/.test(m.country) &&
        m.active &&
        ACTIVE_PAYMENT_COUNTRIES.has(m.country),
    )
    .map(({ id, label, country }) => ({ id, label, country }));
  if (!methods.some((m) => m.id === "airtel_ne" && m.country === "NE")) {
    methods.unshift({ id: "airtel_ne", label: "Airtel Money", country: "NE" });
  }
  if (!countries.some((c) => c.code === "NE"))
    countries.unshift({ code: "NE", name: "Niger", currency: "XOF" });
  return { ok: countriesResponse.ok, countries, methods };
});

export const startSaspayDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        amount: z.number().int().min(500).max(1_000_000),
        phone: phoneSchema,
        country: countrySchema.default("NE"),
        network: networkSchema.default("airtel_ne"),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saspayFetch, pickId, pickStatus, normalizeMsisdn, saspayCurrency } =
      await import("./saspay.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;
    const email = (context.claims as any)?.email ?? undefined;
    const idem = crypto.randomUUID();
    const msisdn = normalizeMsisdn(data.phone);
    const currency = saspayCurrency(data.country);
    const expected = {
      amount: data.amount,
      currency,
      country: data.country,
      network: data.network,
    };

    const { data: row, error } = await supabaseAdmin
      .from("saspay_payments" as any)
      .insert({
        user_id: userId,
        amount: data.amount,
        phone: msisdn,
        network: data.network,
        idempotency_key: idem,
        raw: { expected },
      })
      .select("id")
      .single();
    if (error) throw new Error("Impossible de créer le paiement");
    const localId = (row as any).id as string;

    const r = await saspayFetch("/payments/softpay/", {
      method: "POST",
      idempotencyKey: idem,
      body: JSON.stringify({
        amount: `${data.amount}.00`,
        currency,
        country: data.country,
        network: data.network,
        customer: { first_name: "Membre", last_name: "ADS", phone: `+${msisdn}`, email },
        metadata: { ads_payment_id: localId, user_id: userId },
      }),
    });

    if (!r.ok) {
      await supabaseAdmin
        .from("saspay_payments" as any)
        .update({ status: "FAILED", raw: { expected, initiation_status: r.status } })
        .eq("id", localId);
      return {
        ok: false as const,
        error: "Le paiement n'a pas pu être initialisé. Vérifiez le pays, le réseau et le numéro.",
      };
    }
    const providerId = pickId(r.json);
    const checkoutUrl = r.json?.checkout_url || r.json?.data?.checkout_url || null;
    await supabaseAdmin
      .from("saspay_payments" as any)
      .update({
        provider_payment_id: providerId,
        checkout_url: checkoutUrl,
        status: pickStatus(r.json) || "PENDING",
        raw: { expected, initiation: r.json },
      })
      .eq("id", localId);
    return { ok: true as const, id: localId, checkoutUrl: checkoutUrl as string | null };
  });

export const checkSaspayDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: own } = await context.supabase
      .from("saspay_payments" as any)
      .select("id")
      .eq("id", data.id)
      .maybeSingle();
    if (!own) throw new Error("Introuvable");
    const { reconcileSaspayPayment } = await import("./saspay.server");
    return reconcileSaspayPayment(data.id);
  });

export const confirmSaspayDepositOtp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), otp: otpSchema }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: own } = await context.supabase
      .from("saspay_payments" as any)
      .select("id")
      .eq("id", data.id)
      .maybeSingle();
    if (!own) return { ok: false as const, error: "Paiement introuvable" };
    const { confirmPaymentOtp } = await import("./saspay.server");
    return confirmPaymentOtp("saspay_payments", data.id, data.otp);
  });

export const retrySaspayDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), method: networkSchema }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: own } = await context.supabase
      .from("saspay_payments" as any)
      .select("id")
      .eq("id", data.id)
      .maybeSingle();
    if (!own) return { ok: false as const, error: "Paiement introuvable" };
    const { retryPayment } = await import("./saspay.server");
    return retryPayment("saspay_payments", data.id, data.method);
  });

export const setWithdrawalPin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        newPin: z.string().regex(/^[0-9]{4}$/),
        currentPin: z.union([z.string().regex(/^[0-9]{4}$/), z.literal("")]).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("set_withdrawal_pin", {
      _new_pin: data.newPin,
      ...(data.currentPin ? { _current_pin: data.currentPin } : {}),
    });
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

export const startSaspayWithdrawal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        amount: z.number().int().min(1000).max(90_000),
        destination: phoneSchema,
        country: countrySchema,
        method: networkSchema,
        pin: z.string().regex(/^[0-9]{4}$/),
        requestId: z.string().uuid(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: created, error } = await context.supabase.rpc("request_saspay_withdrawal", {
      _amount: data.amount,
      _method: data.method,
      _destination: data.destination,
      _country: data.country,
      _pin: data.pin,
      _request_id: data.requestId,
    });
    if (error) {
      // RPC absente de la base (PGRST202) : message clair au lieu du texte brut PostgREST.
      const rpcAbsente =
        error.code === "PGRST202" || /Could not find the function/i.test(error.message);
      return {
        ok: false as const,
        status: "REJECTED",
        error: rpcAbsente
          ? "Retrait automatique momentanément indisponible (mise à jour en cours). Utilisez le retrait standard."
          : error.message,
      };
    }
    const withdrawal = created as { id?: string; fee?: number; net?: number } | null;
    if (!withdrawal?.id)
      return { ok: false as const, status: "REJECTED", error: "Retrait non créé" };
    // Email « retrait demandé » au membre — meilleure effort, jamais bloquant.
    try {
      const { sendWithdrawalEmail } = await import("./member-emails.server");
      void sendWithdrawalEmail({
        userId: context.userId,
        amount: data.amount,
        status: "pending",
        fees: Number(withdrawal.fee ?? Math.round(data.amount * 0.03)),
        net: Number(
          withdrawal.net ?? data.amount - (withdrawal.fee ?? Math.round(data.amount * 0.03)),
        ),
        beneficiary: data.destination,
        operator: data.method,
        reference: withdrawal.id,
      }).catch(() => {});
    } catch {
      /* jamais bloquant */
    }
    const { initializeSaspayPayout } = await import("./saspay.server");
    const result = await initializeSaspayPayout(withdrawal.id);
    return { ...result, id: withdrawal.id };
  });

export const checkSaspayWithdrawal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: own } = await context.supabase
      .from("withdrawal_requests")
      .select("id")
      .eq("id", data.id)
      .maybeSingle();
    if (!own) return { ok: false as const, status: "NOT_FOUND", error: "Retrait introuvable" };
    const { reconcileSaspayPayout } = await import("./saspay.server");
    return reconcileSaspayPayout(data.id);
  });
