// Server-only SasPay helpers. Never import from client code.
export function saspayConfig() {
  const key = process.env.SASPAY_API_KEY;
  const base = (process.env.SASPAY_BASE_URL || "https://api.saspay.me/api/v1").replace(/\/+$/, "");
  if (!key) throw new Error("SASPAY_API_KEY manquant");
  return { key, base };
}

export async function saspayFetch(path: string, init: RequestInit & { idempotencyKey?: string } = {}) {
  const { key, base } = saspayConfig();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (init.idempotencyKey) headers["Idempotency-Key"] = init.idempotencyKey;
  const res = await fetch(`${base}${path}`, { ...init, headers });
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
  if (!res.ok) {
    console.error(`SasPay ${path} [${res.status}]: ${text.slice(0, 500)}`);
  }
  return { ok: res.ok, status: res.status, json };
}

export function pickStatus(j: any): string {
  const s = j?.status ?? j?.data?.status ?? j?.payment?.status ?? "";
  return String(s).toUpperCase();
}
export function pickId(j: any): string | null {
  const id = j?.id ?? j?.payment_id ?? j?.data?.id ?? j?.data?.payment_id ?? j?.payment?.id;
  return id ? String(id) : null;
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
  const secret = process.env.SASPAY_WEBHOOK_SECRET;
  if (!secret || !signature || !timestamp) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  const tsSec = ts > 1e12 ? ts / 1000 : ts;
  if (Math.abs(Date.now() / 1000 - tsSec) > 300) return false;
  const sig = signature.replace(/^sha256=/i, "").trim().toLowerCase();
  const candidates = [await hmacHex(secret, `${timestamp}.${rawBody}`), await hmacHex(secret, `${timestamp}${rawBody}`), await hmacHex(secret, rawBody)];
  return candidates.some((c) => safeEq(c, sig));
}

/** Re-query provider and credit wallet only on verified SUCCESS. Idempotent. */
export async function reconcileSaspayPayment(localId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row } = await supabaseAdmin.from("saspay_payments" as any).select("*").eq("id", localId).maybeSingle();
  const p = row as any;
  if (!p) return { status: "NOT_FOUND" };
  if (p.credited_at) return { status: "SUCCESS" };
  if (!p.provider_payment_id) return { status: p.status };
  const r = await saspayFetch(`/payments/${encodeURIComponent(p.provider_payment_id)}/`, { method: "GET" });
  if (!r.ok) return { status: p.status }; // unknown: keep pending, never assume failure
  const status = pickStatus(r.json);
  if (status === "SUCCESS" || status === "SUCCESSFUL" || status === "COMPLETED") {
    await supabaseAdmin.rpc("credit_saspay_payment" as any, { _id: localId });
    return { status: "SUCCESS" };
  }
  if (["FAILED", "CANCELLED", "EXPIRED", "REJECTED"].includes(status)) {
    await supabaseAdmin.from("saspay_payments" as any).update({ status, raw: r.json }).eq("id", localId);
  }
  return { status: status || p.status };
}
