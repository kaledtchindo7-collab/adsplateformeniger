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
  const base = (process.env["SASPAY_BASE_URL"] || "https://api.saspay.me/api/v1").replace(/\/+$/, "");
  if (!key) throw new Error("SASPAY_API_KEY manquant");
  return { key, base };
}

export async function saspayFetch(path: string, init: RequestInit & { idempotencyKey?: string } = {}) {
  const { key, base } = saspayConfig();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${key}`);
  headers.set("Content-Type", "application/json");
  headers.set("Accept", "application/json");
  if (init.idempotencyKey) headers.set("Idempotency-Key", init.idempotencyKey);
  const res = await fetch(`${base}${path}`, { ...init, headers, redirect: "manual" });
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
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
  const id = p?.id ?? p?.payment_id ?? p?.payout_id ?? j?.id ?? j?.payment_id ?? j?.data?.id ?? j?.data?.payment_id;
  return id ? String(id) : null;
}

function pickAmount(j: any): number | null {
  const p = payloadOf(j);
  const raw = p?.amount ?? j?.amount ?? j?.data?.amount;
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function pickCurrency(j: any): string | null {
  const p = payloadOf(j);
  const raw = p?.currency ?? j?.currency ?? j?.data?.currency;
  const value = typeof raw === "object" ? raw?.code ?? raw?.iso_code : raw;
  return value ? String(value).toUpperCase() : null;
}

/** A SUCCESS response alone is never enough to credit money. */
export function validateSaspaySuccess(j: any, expected: SaspayExpected): SaspayVerification {
  const status = pickStatus(j);
  if (status !== "SUCCESS") return { ok: false, status: status || "PENDING" };
  if (pickId(j) !== expected.providerId) return { ok: false, status: "VERIFICATION_FAILED", reason: "REFERENCE_MISMATCH" };
  if (pickAmount(j) !== expected.amount) return { ok: false, status: "VERIFICATION_FAILED", reason: "AMOUNT_MISMATCH" };
  if (pickCurrency(j) !== expected.currency) return { ok: false, status: "VERIFICATION_FAILED", reason: "CURRENCY_MISMATCH" };
  return { ok: true, status: "SUCCESS" };
}

async function hmacHex(secret: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEq(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function verifySaspaySignature(rawBody: string, signature: string | null, timestamp: string | null) {
  const secret = process.env["SASPAY_WEBHOOK_SECRET"];
  if (!secret || !signature || !timestamp) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  const tsSec = ts > 1e12 ? ts / 1000 : ts;
  if (Math.abs(Date.now() / 1000 - tsSec) > 300) return false;
  const sig = signature.replace(/^sha256=/i, "").trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(sig)) return false;
  const candidates = [await hmacHex(secret, `${timestamp}.${rawBody}`), await hmacHex(secret, `${timestamp}${rawBody}`), await hmacHex(secret, rawBody)];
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

async function saveVerification(table: "saspay_payments" | "product_payments", id: string, previousRaw: any, providerJson: any, status: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from(table as any).update({
    status,
    raw: { ...(previousRaw && typeof previousRaw === "object" ? previousRaw : {}), verification: providerJson },
  }).eq("id", id);
}

/** Re-query provider and credit wallet only after exact SUCCESS, amount, currency and reference checks. */
export async function reconcileSaspayPayment(localId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row } = await supabaseAdmin.from("saspay_payments" as any).select("*").eq("id", localId).maybeSingle();
  const p = row as any;
  if (!p) return { status: "NOT_FOUND" };
  if (p.credited_at) return { status: "SUCCESS" };
  if (!p.provider_payment_id) return { status: p.status };
  const r = await saspayFetch(`/payments/${encodeURIComponent(p.provider_payment_id)}/verify/`, { method: "GET" });
  if (!r.ok) return { status: p.status };
  const result = validateSaspaySuccess(r.json, expectedFromRow(p, String(p.provider_payment_id)));
  if (result.ok) {
    const { error } = await supabaseAdmin.rpc("credit_saspay_payment" as any, { _id: localId });
    if (error) {
      console.error("SasPay wallet credit failed");
      return { status: "CREDIT_ERROR" };
    }
    await saveVerification("saspay_payments", localId, p.raw, r.json, "SUCCESS");
    return { status: "SUCCESS" };
  }
  if (result.status === "VERIFICATION_FAILED" || ["FAILED", "CANCELLED", "EXPIRED", "REJECTED"].includes(result.status)) {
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
  const { data: prod } = await supabaseAdmin.from("products").select("id,title,price,status,seller_id,product_type").eq("id", opts.productId).maybeSingle();
  if (!prod || prod.status !== "active") return { ok: false as const, error: "Produit indisponible" };
  if (opts.buyerId && prod.seller_id === opts.buyerId) return { ok: false as const, error: "Impossible d'acheter votre propre produit" };
  const physical = prod.product_type === "physical";
  if (physical && (!opts.delivery?.city || !opts.delivery.address || !opts.delivery.phone)) return { ok: false as const, error: "Détails de livraison requis" };
  const deliveryFee = physical ? (opts.delivery!.city.trim().toLowerCase() === "niamey" ? 1000 : 2500) : 0;
  const amount = Math.round(Number(prod.price)) + deliveryFee;
  const country = (opts.country ?? "NE").toUpperCase();
  const network = opts.network ?? "airtel_ne";
  const currency = saspayCurrency(country);
  const msisdn = normalizeMsisdn(opts.phone);
  const expected = { amount, currency, country, network };
  const { data: row, error } = await supabaseAdmin.from("product_payments")
    .insert({ product_id: prod.id, buyer_id: opts.buyerId ?? null, guest_name: opts.name ?? null, phone: msisdn, amount, delivery_fee: deliveryFee, delivery: physical ? opts.delivery : null, raw: { expected } })
    .select("id,idempotency_key,access_token").single();
  if (error || !row) return { ok: false as const, error: "Impossible de créer le paiement" };
  const [first, ...rest] = (opts.name || "Client ADS").trim().split(/\s+/);
  const r = await saspayFetch("/payments/softpay/", {
    method: "POST",
    idempotencyKey: row.idempotency_key,
    body: JSON.stringify({
      amount: `${amount}.00`, currency, country, network,
      customer: { first_name: first || "Client", last_name: rest.join(" ") || "ADS", phone: `+${msisdn}`, email: opts.email || `client${msisdn}@ads-niger.com` },
      metadata: { ads_product_payment_id: row.id, product_id: prod.id },
    }),
  });
  if (!r.ok) {
    await supabaseAdmin.from("product_payments").update({ status: "FAILED", raw: { expected, initiation_status: r.status } }).eq("id", row.id);
    return { ok: false as const, error: "Le paiement n'a pas pu être initialisé. Vérifiez le réseau choisi ou réessayez." };
  }
  const checkoutUrl = r.json?.checkout_url || r.json?.data?.checkout_url || null;
  await supabaseAdmin.from("product_payments")
    .update({ provider_payment_id: pickId(r.json), checkout_url: checkoutUrl, status: pickStatus(r.json) || "PENDING", raw: { expected, initiation: r.json } })
    .eq("id", row.id);
  return { ok: true as const, id: row.id, token: row.access_token, checkoutUrl: checkoutUrl as string | null };
}

/** Complete a sale only after exact provider verification. The database RPC prevents double credits. */
export async function reconcileProductPayment(localId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: p } = await supabaseAdmin.from("product_payments").select("*").eq("id", localId).maybeSingle();
  if (!p) return { status: "NOT_FOUND" };
  if (p.paid_at) return { status: "SUCCESS" };
  if (!p.provider_payment_id) return { status: p.status };
  const r = await saspayFetch(`/payments/${encodeURIComponent(p.provider_payment_id)}/verify/`, { method: "GET" });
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
  if (result.status === "VERIFICATION_FAILED" || ["FAILED", "CANCELLED", "EXPIRED", "REJECTED"].includes(result.status)) {
    await saveVerification("product_payments", localId, p.raw, r.json, result.status);
  }
  return { status: result.status, ...(result.reason ? { reason: result.reason } : {}) };
}

export async function confirmPaymentOtp(table: "saspay_payments" | "product_payments", localId: string, otp: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from(table as any).select("id,provider_payment_id,raw").eq("id", localId).maybeSingle();
  const p = data as any;
  if (!p?.provider_payment_id) return { ok: false as const, error: "Paiement introuvable" };
  const r = await saspayFetch(`/payments/${encodeURIComponent(p.provider_payment_id)}/confirm-otp/`, {
    method: "POST", idempotencyKey: crypto.randomUUID(), body: JSON.stringify({ otp }),
  });
  if (!r.ok) return { ok: false as const, error: "Code refusé ou expiré. Demandez un nouveau code sur votre téléphone." };
  const status = pickStatus(r.json) || "PENDING";
  await supabaseAdmin.from(table as any).update({ status, raw: { ...(p.raw ?? {}), otp_confirmation: r.json } }).eq("id", localId);
  return { ok: true as const, status };
}

export async function retryPayment(table: "saspay_payments" | "product_payments", localId: string, method: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from(table as any).select("id,provider_payment_id,raw").eq("id", localId).maybeSingle();
  const p = data as any;
  if (!p?.provider_payment_id) return { ok: false as const, error: "Paiement introuvable" };
  const r = await saspayFetch(`/payments/${encodeURIComponent(p.provider_payment_id)}/retry/`, {
    method: "POST", idempotencyKey: crypto.randomUUID(), body: JSON.stringify({ methods: [method] }),
  });
  if (!r.ok) return { ok: false as const, error: "Nouvelle tentative impossible pour le moment." };
  const status = pickStatus(r.json) || "PENDING";
  const checkoutUrl = r.json?.checkout_url || r.json?.data?.checkout_url || null;
  await supabaseAdmin.from(table as any).update({ status, checkout_url: checkoutUrl, raw: { ...(p.raw ?? {}), retry: r.json, expected: { ...(p.raw?.expected ?? {}), network: method } } }).eq("id", localId);
  return { ok: true as const, status, checkoutUrl: checkoutUrl as string | null };
}
