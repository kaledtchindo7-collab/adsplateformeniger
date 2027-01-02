// Server-only SasPay helpers. Never import from client code.
export type SaspayExpected = { providerId: string; amount: number; currency: string };
export type SaspayVerification =
  | { ok: true; status: "SUCCESS" }
  | { ok: false; status: string; reason?: string };

function payloadOf(j: any): any {
  const root = j?.data ?? j;
  return root?.payment ?? root?.transaction ?? root?.payout ?? root ?? j;
}

export function saspayConfig() {
  const key = process.env["SASPAY_API_KEY"];
  const base = (process.env["SASPAY_BASE_URL"] || "https://api.saspay.me/api/v1").replace(
    /\/+$/,
    "",
  );
  if (!key) throw new Error("SASPAY_API_KEY manquant");
  return { key, base };
}

export async function saspayFetch(
  path: string,
  init: RequestInit & { idempotencyKey?: string } = {},
) {
  const { key, base } = saspayConfig();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${key}`);
  headers.set("Content-Type", "application/json");
  headers.set("Accept", "application/json");
  if (init.idempotencyKey) headers.set("Idempotency-Key", init.idempotencyKey);
  const res = await fetch(`${base}${path}`, { ...init, headers, redirect: "manual" });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) console.error(`SasPay request failed with HTTP ${res.status}`);
  return { ok: res.ok, status: res.status, json };
}

export function pickStatus(j: any): string {
  const p = payloadOf(j);
  const s = p?.status ?? p?.payment_status ?? j?.status ?? j?.data?.status ?? "";
  return String(s).toUpperCase();
}

export function pickId(j: any): string | null {
  const p = payloadOf(j);
  const id =
    p?.id ??
    p?.payment_id ??
    p?.payout_id ??
    j?.id ??
    j?.payment_id ??
    j?.data?.id ??
    j?.data?.payment_id;
  return id ? String(id) : null;
}

function pickAmount(j: any): number | null {
  const p = payloadOf(j);
  // /payments/{id}/verify/ renvoie « requested_amount » (montant demandé) ;
  // les autres réponses utilisent « amount ». Jamais debited_amount (frais).
  const raw = p?.amount ?? p?.requested_amount ?? j?.amount ?? j?.data?.amount;
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function pickCurrency(j: any): string | null {
  const p = payloadOf(j);
  const raw = p?.currency ?? j?.currency ?? j?.data?.currency;
  const value = typeof raw === "object" ? (raw?.code ?? raw?.iso_code) : raw;
  return value ? String(value).toUpperCase() : null;
}

/** A SUCCESS response alone is never enough to credit money. */
export function validateSaspaySuccess(j: any, expected: SaspayExpected): SaspayVerification {
  const status = pickStatus(j);
  if (status !== "SUCCESS") return { ok: false, status: status || "PENDING" };
  if (pickId(j) !== expected.providerId)
    return { ok: false, status: "VERIFICATION_FAILED", reason: "REFERENCE_MISMATCH" };
  if (pickAmount(j) !== expected.amount)
    return { ok: false, status: "VERIFICATION_FAILED", reason: "AMOUNT_MISMATCH" };
  if (pickCurrency(j) !== expected.currency)
    return { ok: false, status: "VERIFICATION_FAILED", reason: "CURRENCY_MISMATCH" };
  return { ok: true, status: "SUCCESS" };
}

async function hmacHex(secret: string, msg: string) {
  const k = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function safeEq(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function verifySaspaySignature(
  rawBody: string,
  signature: string | null,
  timestamp: string | null,
) {
  const secret = process.env["SASPAY_WEBHOOK_SECRET"];
  if (!secret || !signature || !timestamp) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  const tsSec = ts > 1e12 ? ts / 1000 : ts;
  if (Math.abs(Date.now() / 1000 - tsSec) > 300) return false;
  const sig = signature
    .replace(/^sha256=/i, "")
    .trim()
    .toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(sig)) return false;
  const candidates = [
    await hmacHex(secret, `${timestamp}.${rawBody}`),
    await hmacHex(secret, `${timestamp}${rawBody}`),
    await hmacHex(secret, rawBody),
  ];
  return candidates.some((c) => safeEq(c, sig));
}

export function saspayCurrency(country: string): string {
  return ["CM", "CF", "TD", "CG", "GQ", "GA"].includes(country.toUpperCase()) ? "XAF" : "XOF";
}

export function normalizeMsisdn(phone: string): string {
  return phone.replace(/\D/g, "");
}

function expectedFromRow(row: any, providerId: string): SaspayExpected {
  return {
    providerId,
    amount: Number(row.amount),
    currency: String(row.raw?.expected?.currency ?? "XOF").toUpperCase(),
  };
}

async function saveVerification(
  table: "saspay_payments" | "product_payments" | "formation_payments",
  id: string,
  previousRaw: any,
  providerJson: any,
  status: string,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin
    .from(table as any)
    .update({
      status,
      raw: {
        ...(previousRaw && typeof previousRaw === "object" ? previousRaw : {}),
        verification: providerJson,
      },
    })
    .eq("id", id);
}

/** Re-query provider and credit wallet only after exact SUCCESS, amount, currency and reference checks. */
export async function reconcileSaspayPayment(localId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row } = await supabaseAdmin
    .from("saspay_payments" as any)
    .select("*")
    .eq("id", localId)
    .maybeSingle();
  const p = row as any;
  if (!p) return { status: "NOT_FOUND" };
  if (p.credited_at) return { status: "SUCCESS" };
  if (!p.provider_payment_id) return { status: p.status };
  const r = await saspayFetch(`/payments/${encodeURIComponent(p.provider_payment_id)}/verify/`, {
    method: "GET",
  });
  if (!r.ok) return { status: p.status };
  const result = validateSaspaySuccess(r.json, expectedFromRow(p, String(p.provider_payment_id)));
  if (result.ok) {
    const { error } = await supabaseAdmin.rpc("credit_saspay_payment" as any, { _id: localId });
    if (error) {
      console.error("SasPay wallet credit failed");
      return { status: "CREDIT_ERROR" };
    }
    await saveVerification("saspay_payments", localId, p.raw, r.json, "SUCCESS");
    // Email « dépôt confirmé » au membre — meilleure effort, jamais bloquant.
    try {
      const { sendDepositEmail } = await import("./member-emails.server");
      void sendDepositEmail({
        userId: p.user_id as string,
        amount: Number(p.amount),
        status: "confirmed",
        method: "ADS Pay — " + String(p.network ?? "Mobile Money"),
        reference: p.provider_payment_id ? String(p.provider_payment_id) : localId,
      }).catch(() => {});
    } catch {
      /* jamais bloquant */
    }
    return { status: "SUCCESS" };
  }
  if (
    result.status === "VERIFICATION_FAILED" ||
    ["FAILED", "CANCELLED", "EXPIRED", "REJECTED"].includes(result.status)
  ) {
    await saveVerification("saspay_payments", localId, p.raw, r.json, result.status);
  }
  return { status: result.status, ...(result.reason ? { reason: result.reason } : {}) };
}

export type Delivery = { city: string; address: string; phone: string; notes?: string };
export async function startProductSaspay(opts: {
  productId: string;
  phone: string;
  country?: string;
  network?: string;
  name?: string;
  buyerId?: string | null;
  email?: string;
  delivery?: Delivery | null;
}) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: prod } = await supabaseAdmin
    .from("products")
    .select("id,title,price,status,seller_id,product_type,stock_qty")
    .eq("id", opts.productId)
    .maybeSingle();
  if (!prod || prod.status !== "active")
    return { ok: false as const, error: "Produit indisponible" };
  // Rupture de stock : aucun paiement n'est initié (vérifié à nouveau
  // côté base à la confirmation de la vente).
  if (prod.stock_qty != null && prod.stock_qty <= 0)
    return { ok: false as const, error: "Rupture de stock pour ce produit" };
  if (opts.buyerId && prod.seller_id === opts.buyerId)
    return { ok: false as const, error: "Impossible d'acheter votre propre produit" };
  const physical = prod.product_type === "physical";
  if (physical && (!opts.delivery?.city || !opts.delivery.address || !opts.delivery.phone))
    return { ok: false as const, error: "Détails de livraison requis" };
  const deliveryFee = physical
    ? opts.delivery!.city.trim().toLowerCase() === "niamey"
      ? 1000
      : 2500
    : 0;
  const amount = Math.round(Number(prod.price)) + deliveryFee;
  const country = (opts.country ?? "NE").toUpperCase();
  const network = opts.network ?? "airtel_ne";
  const currency = saspayCurrency(country);
  const msisdn = normalizeMsisdn(opts.phone);
  const expected = { amount, currency, country, network };
  const { data: row, error } = await supabaseAdmin
    .from("product_payments")
    .insert({
      product_id: prod.id,
      buyer_id: opts.buyerId ?? null,
      guest_name: opts.name ?? null,
      phone: msisdn,
      amount,
      delivery_fee: deliveryFee,
      delivery: physical ? opts.delivery : null,
      raw: { expected },
    })
    .select("id,idempotency_key,access_token")
    .single();
  if (error || !row) return { ok: false as const, error: "Impossible de créer le paiement" };
  const [first, ...rest] = (opts.name || "Client ADS").trim().split(/\s+/);
  const r = await saspayFetch("/payments/softpay/", {
    method: "POST",
    idempotencyKey: row.idempotency_key,
    body: JSON.stringify({
      amount: `${amount}.00`,
      currency,
      country,
      network,
      customer: {
        first_name: first || "Client",
        last_name: rest.join(" ") || "ADS",
        phone: `+${msisdn}`,
        email: opts.email || `client${msisdn}@ads-niger.com`,
      },
      metadata: { ads_product_payment_id: row.id, product_id: prod.id },
    }),
  });
  if (!r.ok) {
    await supabaseAdmin
      .from("product_payments")
      .update({ status: "FAILED", raw: { expected, initiation_status: r.status } })
      .eq("id", row.id);
    return {
      ok: false as const,
      error: "Le paiement n'a pas pu être initialisé. Vérifiez le réseau choisi ou réessayez.",
    };
  }
  const checkoutUrl = r.json?.checkout_url || r.json?.data?.checkout_url || null;
  await supabaseAdmin
    .from("product_payments")
    .update({
      provider_payment_id: pickId(r.json),
      checkout_url: checkoutUrl,
      status: pickStatus(r.json) || "PENDING",
      raw: { expected, initiation: r.json },
    })
    .eq("id", row.id);
  return {
    ok: true as const,
    id: row.id,
    token: row.access_token,
    checkoutUrl: checkoutUrl as string | null,
  };
}

/** Complete a sale only after exact provider verification. The database RPC prevents double credits. */
export async function reconcileProductPayment(localId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: p } = await supabaseAdmin
    .from("product_payments")
    .select("*")
    .eq("id", localId)
    .maybeSingle();
  if (!p) return { status: "NOT_FOUND" };
  if (p.paid_at) return { status: "SUCCESS" };
  if (!p.provider_payment_id) return { status: p.status };
  const r = await saspayFetch(`/payments/${encodeURIComponent(p.provider_payment_id)}/verify/`, {
    method: "GET",
  });
  if (!r.ok) return { status: p.status };
  const result = validateSaspaySuccess(r.json, expectedFromRow(p, String(p.provider_payment_id)));
  if (result.ok) {
    const { error } = await supabaseAdmin.rpc("complete_product_payment", { _id: localId });
    if (error) {
      console.error("SasPay product sale completion failed");
      return { status: "CREDIT_ERROR" };
    }
    await saveVerification("product_payments", localId, p.raw, r.json, "SUCCESS");
    return { status: "SUCCESS" };
  }
  if (
    result.status === "VERIFICATION_FAILED" ||
    ["FAILED", "CANCELLED", "EXPIRED", "REJECTED"].includes(result.status)
  ) {
    await saveVerification("product_payments", localId, p.raw, r.json, result.status);
  }
  return { status: result.status, ...(result.reason ? { reason: result.reason } : {}) };
}

/** Initialize a direct SasPay formation payment (20 % platform / 80 % creator). */
export async function startFormationSaspay(opts: {
  formationId: string;
  buyerId: string;
  phone: string;
  country?: string;
  network?: string;
  name?: string;
  email?: string;
}) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: f } = await supabaseAdmin
    .from("formations")
    .select("id,titre,statut,prix,prix_promo,gratuite,creator_id")
    .eq("id", opts.formationId)
    .maybeSingle();
  if (!f || f.statut !== "active")
    return { ok: false as const, error: "Formation indisponible" };
  if (f.creator_id === opts.buyerId)
    return { ok: false as const, error: "Vous êtes l'auteur de cette formation" };
  if (f.gratuite)
    return { ok: false as const, error: "Cette formation est gratuite : débloquez-la directement" };
  const price = Math.round(Number(f.prix_promo ?? f.prix));
  if (!(price > 0)) return { ok: false as const, error: "Prix invalide" };
  const { data: already } = await supabaseAdmin
    .from("formation_orders")
    .select("formation_id")
    .eq("user_id", opts.buyerId)
    .eq("formation_id", f.id)
    .eq("status", "paid")
    .maybeSingle();
  if (already) return { ok: false as const, error: "Vous possédez déjà cette formation" };

  const country = (opts.country ?? "NE").toUpperCase();
  const network = opts.network ?? "airtel_ne";
  const currency = saspayCurrency(country);
  const msisdn = normalizeMsisdn(opts.phone);
  const expected = { amount: price, currency, country, network };
  const { data: row, error } = await supabaseAdmin
    .from("formation_payments")
    .insert({
      formation_id: f.id,
      buyer_id: opts.buyerId,
      phone: msisdn,
      amount: price,
      raw: { expected },
    })
    .select("id,idempotency_key,access_token")
    .single();
  if (error || !row) return { ok: false as const, error: "Impossible de créer le paiement" };
  const [first, ...rest] = (opts.name || "Membre ADS").trim().split(/\s+/);
  const r = await saspayFetch("/payments/softpay/", {
    method: "POST",
    idempotencyKey: row.idempotency_key,
    body: JSON.stringify({
      amount: `${price}.00`,
      currency,
      country,
      network,
      customer: {
        first_name: first || "Membre",
        last_name: rest.join(" ") || "ADS",
        phone: `+${msisdn}`,
        email: opts.email || `membre${msisdn}@ads-niger.com`,
      },
      metadata: { ads_formation_payment_id: row.id, formation_id: f.id },
    }),
  });
  if (!r.ok) {
    await supabaseAdmin
      .from("formation_payments")
      .update({ status: "FAILED", raw: { expected, initiation_status: r.status } })
      .eq("id", row.id);
    return {
      ok: false as const,
      error: "Le paiement n'a pas pu être initialisé. Vérifiez le réseau choisi ou réessayez.",
    };
  }
  const checkoutUrl = r.json?.checkout_url || r.json?.data?.checkout_url || null;
  await supabaseAdmin
    .from("formation_payments")
    .update({
      provider_payment_id: pickId(r.json),
      checkout_url: checkoutUrl,
      status: pickStatus(r.json) || "PENDING",
      raw: { expected, initiation: r.json },
    })
    .eq("id", row.id);
  return {
    ok: true as const,
    id: row.id,
    token: row.access_token,
    checkoutUrl: checkoutUrl as string | null,
  };
}

/** Complete a formation enrollment only after exact provider verification. */
export async function reconcileFormationPayment(localId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: p } = await supabaseAdmin
    .from("formation_payments")
    .select("*")
    .eq("id", localId)
    .maybeSingle();
  if (!p) return { status: "NOT_FOUND" };
  if (p.paid_at) return { status: "SUCCESS" };
  if (!p.provider_payment_id) return { status: p.status };
  const r = await saspayFetch(`/payments/${encodeURIComponent(p.provider_payment_id)}/verify/`, {
    method: "GET",
  });
  if (!r.ok) return { status: p.status };
  const result = validateSaspaySuccess(r.json, expectedFromRow(p, String(p.provider_payment_id)));
  if (result.ok) {
    const { error } = await supabaseAdmin.rpc("complete_formation_payment", { _id: localId });
    if (error) {
      console.error("SasPay formation completion failed");
      return { status: "CREDIT_ERROR" };
    }
    await saveVerification("formation_payments", localId, p.raw, r.json, "SUCCESS");
    return { status: "SUCCESS" };
  }
  if (
    result.status === "VERIFICATION_FAILED" ||
    ["FAILED", "CANCELLED", "EXPIRED", "REJECTED"].includes(result.status)
  ) {
    await saveVerification("formation_payments", localId, p.raw, r.json, result.status);
  }
  return { status: result.status, ...(result.reason ? { reason: result.reason } : {}) };
}

export async function confirmPaymentOtp(
  table: "saspay_payments" | "product_payments" | "formation_payments",
  localId: string,
  otp: string,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from(table as any)
    .select("id,provider_payment_id,raw")
    .eq("id", localId)
    .maybeSingle();
  const p = data as any;
  if (!p?.provider_payment_id) return { ok: false as const, error: "Paiement introuvable" };
  const r = await saspayFetch(
    `/payments/${encodeURIComponent(p.provider_payment_id)}/confirm-otp/`,
    {
      method: "POST",
      idempotencyKey: crypto.randomUUID(),
      body: JSON.stringify({ otp }),
    },
  );
  if (!r.ok)
    return {
      ok: false as const,
      error: "Code refusé ou expiré. Demandez un nouveau code sur votre téléphone.",
    };
  const status = pickStatus(r.json) || "PENDING";
  await supabaseAdmin
    .from(table as any)
    .update({ status, raw: { ...(p.raw ?? {}), otp_confirmation: r.json } })
    .eq("id", localId);
  return { ok: true as const, status };
}

export async function retryPayment(
  table: "saspay_payments" | "product_payments" | "formation_payments",
  localId: string,
  method: string,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from(table as any)
    .select("id,provider_payment_id,raw")
    .eq("id", localId)
    .maybeSingle();
  const p = data as any;
  if (!p?.provider_payment_id) return { ok: false as const, error: "Paiement introuvable" };
  const r = await saspayFetch(`/payments/${encodeURIComponent(p.provider_payment_id)}/retry/`, {
    method: "POST",
    idempotencyKey: crypto.randomUUID(),
    body: JSON.stringify({ methods: [method] }),
  });
  if (!r.ok) return { ok: false as const, error: "Nouvelle tentative impossible pour le moment." };
  const status = pickStatus(r.json) || "PENDING";
  const checkoutUrl = r.json?.checkout_url || r.json?.data?.checkout_url || null;
  await supabaseAdmin
    .from(table as any)
    .update({
      status,
      checkout_url: checkoutUrl,
      raw: {
        ...(p.raw ?? {}),
        retry: r.json,
        expected: { ...(p.raw?.expected ?? {}), network: method },
      },
    })
    .eq("id", localId);
  return { ok: true as const, status, checkoutUrl: checkoutUrl as string | null };
}

async function failPayout(localId: string, reason: string, providerStatus = "FAILED") {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.rpc("fail_saspay_withdrawal", {
    _id: localId,
    _reason: reason,
    _provider_status: providerStatus,
  });
  if (error) console.error("SasPay withdrawal refund failed");
}

export type SaspayPayoutResult = { ok: boolean; status: string; error?: string; message?: string };

/** Initialize a payout once, using the withdrawal UUID as its stable idempotency key. */
export async function initializeSaspayPayout(localId: string): Promise<SaspayPayoutResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("withdrawal_requests")
    .select("*")
    .eq("id", localId)
    .maybeSingle();
  const withdrawal = data as any;
  if (!withdrawal) return { ok: false as const, status: "NOT_FOUND", error: "Retrait introuvable" };
  if (withdrawal.status === "approved") return { ok: true as const, status: "SUCCESS" };
  if (withdrawal.status === "rejected")
    return {
      ok: false as const,
      status: "FAILED",
      error: "Retrait non abouti ; le solde a été recrédité.",
    };
  if (withdrawal.provider_payout_id) return reconcileSaspayPayout(localId);
  if (withdrawal.status !== "pending")
    return { ok: true as const, status: String(withdrawal.provider_status ?? "PROCESSING") };

  let response: Awaited<ReturnType<typeof saspayFetch>>;
  try {
    response = await saspayFetch("/payouts/initialize/", {
      method: "POST",
      idempotencyKey: String(withdrawal.idempotency_key),
      body: JSON.stringify({
        amount: Number(withdrawal.net_amount).toFixed(2),
        currency: withdrawal.currency,
        country: withdrawal.country,
        method: withdrawal.method,
        customer: { phone: `+${withdrawal.destination}` },
        recipient: { msisdn: withdrawal.destination },
        description: `Retrait ADS ${withdrawal.id}`,
        metadata: { ads_withdrawal_id: withdrawal.id },
      }),
    });
  } catch {
    return {
      ok: true as const,
      status: "PENDING",
      message:
        "SasPay n’a pas encore confirmé la demande. Vérifiez le statut avant toute nouvelle demande.",
    };
  }

  if (!response.ok) {
    if (response.status >= 400 && response.status < 500) {
      await failPayout(localId, "SasPay a refusé l’initialisation du payout", "REJECTED");
      return {
        ok: false as const,
        status: "FAILED",
        error:
          "Le retrait a été refusé et le montant recrédité. Vérifiez le pays, l’opérateur et le numéro.",
      };
    }
    return {
      ok: true as const,
      status: "PENDING",
      message: "SasPay est momentanément indisponible. Aucun second payout ne sera créé.",
    };
  }

  const providerId = pickId(response.json);
  if (!providerId)
    return {
      ok: true as const,
      status: "PENDING",
      message: "La référence SasPay est attendue ; vérifiez le statut avant de réessayer.",
    };
  const providerStatus = pickStatus(response.json) || "PENDING";
  await supabaseAdmin
    .from("withdrawal_requests")
    .update({
      provider_payout_id: providerId,
      provider_status: providerStatus,
      status: "processing",
      updated_at: new Date().toISOString(),
    })
    .eq("id", localId)
    .is("provider_payout_id", null);
  return reconcileSaspayPayout(localId);
}

/** A payout completes only after exact SUCCESS, net amount, currency and provider reference checks. */
export async function reconcileSaspayPayout(localId: string): Promise<SaspayPayoutResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("withdrawal_requests")
    .select("*")
    .eq("id", localId)
    .maybeSingle();
  const withdrawal = data as any;
  if (!withdrawal) return { ok: false as const, status: "NOT_FOUND", error: "Retrait introuvable" };
  if (withdrawal.status === "approved") return { ok: true as const, status: "SUCCESS" };
  if (withdrawal.status === "rejected")
    return {
      ok: false as const,
      status: "FAILED",
      error: "Retrait non abouti ; le solde a été recrédité.",
    };
  if (!withdrawal.provider_payout_id) {
    if (withdrawal.status === "pending") return initializeSaspayPayout(localId);
    return { ok: true as const, status: "PENDING" };
  }

  const response = await saspayFetch(
    `/payouts/${encodeURIComponent(String(withdrawal.provider_payout_id))}/verify/`,
    { method: "GET" },
  );
  if (!response.ok)
    return { ok: true as const, status: String(withdrawal.provider_status ?? "PENDING") };
  const result = validateSaspaySuccess(response.json, {
    providerId: String(withdrawal.provider_payout_id),
    amount: Number(withdrawal.net_amount),
    currency: String(withdrawal.currency).toUpperCase(),
  });

  if (result.ok) {
    const { error } = await supabaseAdmin.rpc("complete_saspay_withdrawal", {
      _id: localId,
      _provider_id: String(withdrawal.provider_payout_id),
      _verification: response.json,
    });
    if (error)
      return {
        ok: true as const,
        status: "FINALIZE_ERROR",
        message: "Paiement confirmé, finalisation du reçu en cours.",
      };
    return { ok: true as const, status: "SUCCESS" };
  }

  if (["FAILED", "CANCELLED", "EXPIRED", "REJECTED"].includes(result.status)) {
    await failPayout(localId, "SasPay a confirmé l’échec du payout", result.status);
    return {
      ok: false as const,
      status: "FAILED",
      error: "Le payout a échoué et le montant a été recrédité.",
    };
  }

  await supabaseAdmin
    .from("withdrawal_requests")
    .update({
      provider_status: result.status,
      provider_verification: response.json,
      failure_reason: result.reason ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", localId);
  if (result.status === "VERIFICATION_FAILED") {
    return {
      ok: false as const,
      status: "VERIFICATION_FAILED",
      error:
        "Contrôle du montant, de la devise ou de la référence non conforme. Aucune confirmation n’est affichée.",
    };
  }
  return { ok: true as const, status: result.status || "PENDING" };
}
