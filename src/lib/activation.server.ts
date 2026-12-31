/**
 * Paiement d'activation de compte — 2 000 FCFA via SasPay.
 * Module serveur uniquement : jamais d'import depuis le code client.
 *
 * Principes (conformes à la documentation officielle https://docs.saspay.me) :
 *  - Le montant et la devise sont fixés ICI, côté serveur (2 000 FCFA / XOF).
 *    Le client ne transmet aucun montant.
 *  - Le paiement est créé via POST /checkout-sessions/ (session checkout
 *    hébergée SasPay) ; l'utilisateur paie sur pay.saspay.me.
 *  - Le statut est relu chez SasPay via GET /checkout-sessions/{id}/status/
 *    puis la transaction est re-lue via GET /payments/{id}/verify/ :
 *    seuls statut SUCCESS + montant 2000 + devise XOF activent le compte,
 *    et une seule fois (RPC complete_activation_payment, service_role).
 *  - Le retour sur la page de succès n'active rien à lui seul.
 */

export const ACTIVATION_AMOUNT = 2000;
export const ACTIVATION_CURRENCY = "XOF";

export type ActivationRow = {
  id: string;
  user_id: string;
  amount: number;
  currency: string;
  provider_checkout_id: string | null;
  provider_transaction_id: string | null;
  checkout_url: string | null;
  status: string;
  activated_at: string | null;
  created_at: string;
};

type SaspayFetch = typeof import("./saspay.server").saspayFetch;

function sessionOf(j: any): any {
  return j?.data ?? j ?? {};
}

/** Statut en majuscules d'une réponse SasPay. */
function statusOf(j: any): string {
  const s = sessionOf(j);
  return String(s?.status ?? s?.transaction_status ?? j?.status ?? "").toUpperCase();
}

function txIdOf(j: any): string | null {
  const s = sessionOf(j);
  const id = s?.transaction_id ?? s?.id ?? j?.id;
  return id ? String(id) : null;
}

/**
 * Montant demandé par la transaction : l'endpoint /payments/{id}/verify/
 * renvoie « requested_amount » (montant demandé) ; d'autres réponses
 * utilisent « amount ». Jamais debited_amount (frais ADD_ON) ni net_amount.
 */
function requestedAmountOf(j: any): number | null {
  const s = sessionOf(j);
  const raw = s?.requested_amount ?? s?.amount ?? j?.amount;
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function currencyOf(j: any): string | null {
  const s = sessionOf(j);
  const raw = s?.currency ?? j?.currency;
  return raw ? String(raw).toUpperCase() : null;
}

const FAILED_STATUSES = ["FAILED", "CANCELLED", "EXPIRED", "REJECTED"];

/** Vérifie la relecture SasPay d'une transaction d'activation : SUCCESS + 2 000 + XOF + référence. */
export function validateActivationVerification(j: any, expectedTxId: string) {
  const s = sessionOf(j);
  const status = String(s?.status ?? j?.status ?? "").toUpperCase();
  if (status !== "SUCCESS") return { ok: false as const, reason: `STATUS_${status || "UNKNOWN"}` };
  const txId = String(s?.id ?? j?.id ?? "");
  if (txId !== expectedTxId) return { ok: false as const, reason: "REFERENCE_MISMATCH" };
  const amount = requestedAmountOf(j);
  if (amount === null || Math.round(amount) !== ACTIVATION_AMOUNT)
    return { ok: false as const, reason: "AMOUNT_MISMATCH" };
  const currency = currencyOf(j);
  if (currency !== ACTIVATION_CURRENCY) return { ok: false as const, reason: "CURRENCY_MISMATCH" };
  return { ok: true as const };
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function fetchSaspay(): Promise<SaspayFetch> {
  const { saspayFetch } = await import("./saspay.server");
  return saspayFetch;
}

/**
 * Crée (ou reprend) le paiement d'activation d'un membre.
 * Un compte déjà actif ne repaie jamais. Le montant est fixé ici.
 */
export async function startActivationPayment(opts: {
  userId: string;
  email?: string;
  name?: string;
  origin: string;
}): Promise<
  | { ok: true; alreadyActive: true }
  | { ok: true; id: string; checkoutUrl: string | null }
  | { ok: false; error: string }
> {
  const supabaseAdmin = await admin();

  // 1) Un membre déjà actif ne doit pas repayer.
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("status, full_name")
    .eq("id", opts.userId)
    .maybeSingle();
  if ((profile as any)?.status === "active") return { ok: true, alreadyActive: true };

  // 2) Reprise d'une session toute récente (garde anti double-clic, < 5 min).
  const { data: recent } = await supabaseAdmin
    .from("activation_payments")
    .select("*")
    .eq("user_id", opts.userId)
    .eq("status", "PENDING")
    .not("checkout_url", "is", null)
    .gt("created_at", new Date(Date.now() - 5 * 60_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (recent) {
    return { ok: true, id: (recent as any).id, checkoutUrl: (recent as any).checkout_url };
  }

  // 3) Nouveau paiement local : montant imposé par le serveur.
  const name = (opts.name || (profile as any)?.full_name || "Membre ADS").toString().trim();
  const [first, ...rest] = name.split(/\s+/);
  const email = opts.email || `membre.${opts.userId.slice(0, 8)}@ads-niger.com`;
  const { data: row, error } = await supabaseAdmin
    .from("activation_payments")
    .insert({
      user_id: opts.userId,
      amount: ACTIVATION_AMOUNT,
      currency: ACTIVATION_CURRENCY,
      status: "PENDING",
      raw: { expected: { amount: ACTIVATION_AMOUNT, currency: ACTIVATION_CURRENCY } },
    })
    .select("id")
    .single();
  if (error || !row) return { ok: false, error: "Impossible de créer le paiement d'activation" };
  const localId = (row as any).id as string;

  // 4) Session checkout hébergée SasPay — POST /checkout-sessions/
  //    (cet endpoint ne prend pas d'en-tête Idempotency-Key).
  let r: Awaited<ReturnType<SaspayFetch>>;
  try {
    const saspayFetch = await fetchSaspay();
    r = await saspayFetch("/checkout-sessions/", {
      method: "POST",
      body: JSON.stringify({
        amount: `${ACTIVATION_AMOUNT.toFixed(2)}`,
        currency: ACTIVATION_CURRENCY,
        customer_email: email,
        customer_name: `${first || "Membre"} ${rest.join(" ") || "ADS"}`.trim(),
        description: "Activation de compte ADS — 2 000 FCFA",
        country: "NE",
        return_url: `${opts.origin}/activer?retour=paiement`,
        metadata: { ads_activation_payment_id: localId, user_id: opts.userId },
      }),
    });
  } catch {
    await supabaseAdmin
      .from("activation_payments")
      .update({ status: "FAILED", updated_at: new Date().toISOString() })
      .eq("id", localId);
    return { ok: false, error: "SasPay est momentanément injoignable. Réessayez dans un instant." };
  }

  if (!r.ok) {
    await supabaseAdmin
      .from("activation_payments")
      .update({
        status: "FAILED",
        updated_at: new Date().toISOString(),
        raw: {
          expected: { amount: ACTIVATION_AMOUNT, currency: ACTIVATION_CURRENCY },
          initiation_status: r.status,
        },
      })
      .eq("id", localId);
    return { ok: false, error: "Le paiement n'a pas pu être initialisé. Réessayez." };
  }

  const session = sessionOf(r.json);
  const providerCheckoutId = session?.id ? String(session.id) : null;
  const checkoutUrl = session?.checkout_url ? String(session.checkout_url) : null;
  await supabaseAdmin
    .from("activation_payments")
    .update({
      provider_checkout_id: providerCheckoutId,
      checkout_url: checkoutUrl,
      status: statusOf(r.json) || "PENDING",
      updated_at: new Date().toISOString(),
      raw: {
        expected: { amount: ACTIVATION_AMOUNT, currency: ACTIVATION_CURRENCY },
        initiation: r.json,
      },
    })
    .eq("id", localId);
  return { ok: true, id: localId, checkoutUrl };
}

async function markFailed(localId: string, providerStatus: string) {
  const supabaseAdmin = await admin();
  await supabaseAdmin.rpc("fail_activation_payment", {
    _id: localId,
    _provider_status: providerStatus,
  });
}

/**
 * Rapprochement d'un paiement d'activation :
 * relit la session chez SasPay, puis la transaction elle-même
 * (GET /payments/{id}/verify/) et n'active qu'en cas de conformité exacte.
 */
export async function reconcileActivationPayment(
  localId: string,
): Promise<{ status: string; reason?: string; checkoutUrl?: string | null }> {
  const supabaseAdmin = await admin();
  const { data } = await supabaseAdmin
    .from("activation_payments")
    .select("*")
    .eq("id", localId)
    .maybeSingle();
  const p = data as any as ActivationRow | null;
  if (!p) return { status: "NOT_FOUND" };
  if (p.activated_at) return { status: "SUCCESS" };
  if (FAILED_STATUSES.includes(p.status) && !p.provider_checkout_id) return { status: p.status };
  if (!p.provider_checkout_id) return { status: p.status, checkoutUrl: p.checkout_url };

  let r: Awaited<ReturnType<SaspayFetch>>;
  try {
    const saspayFetch = await fetchSaspay();
    r = await saspayFetch(
      `/checkout-sessions/${encodeURIComponent(p.provider_checkout_id)}/status/`,
      { method: "GET" },
    );
  } catch {
    return { status: "PENDING", checkoutUrl: p.checkout_url };
  }
  if (!r.ok) return { status: "PENDING", checkoutUrl: p.checkout_url };

  const session = sessionOf(r.json);
  const sessionStatus = String(session?.status ?? "").toUpperCase();
  const txStatus = String(session?.transaction_status ?? "").toUpperCase();
  const transactionId = session?.transaction_id ? String(session.transaction_id) : null;

  // Échec côté SasPay → écran « échoué » avec « Réessayer ».
  if (
    FAILED_STATUSES.includes(sessionStatus) ||
    (transactionId && FAILED_STATUSES.includes(txStatus))
  ) {
    const failed = FAILED_STATUSES.includes(txStatus) ? txStatus : sessionStatus;
    await markFailed(p.id, failed);
    return { status: failed };
  }

  // Session payée : relecture OBLIGATOIRE de la transaction chez SasPay.
  if (sessionStatus === "PAID" && transactionId) {
    await supabaseAdmin
      .from("activation_payments")
      .update({ provider_transaction_id: transactionId, updated_at: new Date().toISOString() })
      .eq("id", p.id);
    const verification = await fetchSaspay()
      .then((f) => f(`/payments/${encodeURIComponent(transactionId)}/verify/`, { method: "GET" }))
      .catch(() => null);
    if (!verification || !verification.ok)
      return { status: "PENDING", checkoutUrl: p.checkout_url };

    const check = validateActivationVerification(verification.json, transactionId);
    if (check.ok) {
      const { error } = await supabaseAdmin.rpc("complete_activation_payment", {
        _id: p.id,
        _provider_tx: verification.json ?? null,
      });
      if (error) return { status: "CREDIT_ERROR" };
      // Email « compte activé — carte virtuelle ADS » — meilleure effort.
      try {
        const { sendActivationEmail } = await import("./member-emails.server");
        void sendActivationEmail({
          userId: p.user_id,
          amount: Number(p.amount) || 2000,
          reference: transactionId,
        }).catch(() => {});
      } catch {
        /* jamais bloquant */
      }
      return { status: "SUCCESS" };
    }
    await markFailed(p.id, "VERIFICATION_FAILED");
    return { status: "VERIFICATION_FAILED", reason: check.reason };
  }

  return { status: "PENDING", checkoutUrl: p.checkout_url };
}

/**
 * Retrouve le paiement d'activation correspondant à une transaction SasPay
 * (webhook). Les webhooks SasPay ne transportent pas les métadonnées :
 * on rapproche par l'identifiant de transaction annoncé par la session.
 */
export async function reconcileActivationByTransaction(
  providerTxId: string,
): Promise<{ status: string }> {
  const supabaseAdmin = await admin();
  const { data: direct } = await supabaseAdmin
    .from("activation_payments")
    .select("id, activated_at")
    .eq("provider_transaction_id", providerTxId)
    .maybeSingle();
  if (direct) {
    if ((direct as any).activated_at) return { status: "SUCCESS" };
    return reconcileActivationPayment((direct as any).id);
  }

  // Sessions d'activation en attente (recentes d'abord, volume borné).
  const { data: pending } = await supabaseAdmin
    .from("activation_payments")
    .select("id, provider_checkout_id")
    .eq("status", "PENDING")
    .not("provider_checkout_id", "is", null)
    .is("activated_at", null)
    .gt("created_at", new Date(Date.now() - 7 * 24 * 3600_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(30);

  const saspayFetch = await fetchSaspay();
  for (const row of (pending ?? []) as any[]) {
    let r: Awaited<ReturnType<SaspayFetch>>;
    try {
      r = await saspayFetch(
        `/checkout-sessions/${encodeURIComponent(String(row.provider_checkout_id))}/status/`,
        { method: "GET" },
      );
    } catch {
      continue;
    }
    if (!r.ok) continue;
    if (txIdOf(r.json) === providerTxId) {
      return reconcileActivationPayment(row.id);
    }
  }
  return { status: "NOT_FOUND" };
}

/** Webhook transaction.failed : marque l'échec pour l'écran « Réessayer ». */
export async function failActivationByTransaction(
  providerTxId: string,
): Promise<{ status: string }> {
  const supabaseAdmin = await admin();
  const found = await reconcileActivationByTransaction(providerTxId).then((r) => r.status);
  if (found === "NOT_FOUND") return { status: "NOT_FOUND" };
  if (found === "SUCCESS") return { status: "SUCCESS" };
  // reconcile a déjà marqué l'échec (statut SasPay lu) ; on force FAILED si besoin.
  if (found === "PENDING") {
    const { data: row } = await supabaseAdmin
      .from("activation_payments")
      .select("id")
      .eq("provider_transaction_id", providerTxId)
      .maybeSingle();
    if (row) await markFailed((row as any).id, "FAILED");
  }
  return { status: found };
}
