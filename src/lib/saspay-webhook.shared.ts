/**
 * Gestionnaire unique du webhook SasPay.
 *
 * Deux routes publiques exposent ce webhook et pointent toutes deux vers ce
 * module partagé (l'URL historique `/api/public/saspay-webhook` et l'URL
 * actuelle `/api/public/webhooks/saspay`) : la logique de rapprochement des
 * paiements n'existe donc qu'à un seul endroit, sans casser l'URL configurée
 * chez SasPay.
 *
 * Principe : ne JAMAIS créditer sur la seule foi du corps du webhook — la
 * signature est vérifiée puis le paiement est re-vérifié auprès de SasPay via
 * `reconcileSaspayPayment` / `reconcileProductPayment` /
 * `reconcileFormationPayment`.
 *
 * Notification Telegram (meilleure effort, jamais bloquante) lorsque le
 * rapprochement confirme un paiement : recharge du portefeuille, commande
 * produit payée ou formation débloquée en Mobile Money.
 */

export async function handleSaspayWebhook(request: Request): Promise<Response> {
  const raw = await request.text();
  const { verifySaspaySignature, reconcileSaspayPayment, pickId } = await import("@/lib/saspay.server");
  const ok = await verifySaspaySignature(
    raw,
    request.headers.get("x-webhook-signature"),
    request.headers.get("x-webhook-timestamp"),
  );
  if (!ok) return new Response("Invalid signature", { status: 401 });

  let evt: any;
  try {
    evt = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }
  const type = String(evt?.event ?? evt?.type ?? "");
  if (type === "webhook.test") return Response.json({ ok: true });

  const payload = evt?.data ?? evt?.payment ?? evt;
  const providerId = pickId(payload);
  const localHint = payload?.metadata?.ads_payment_id;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  // 1) Paiement de recharge / portefeuille
  let q = supabaseAdmin.from("saspay_payments" as any).select("id,amount,user_id");
  q = providerId
    ? q.eq("provider_payment_id", providerId)
    : q.eq("id", localHint ?? "00000000-0000-0000-0000-000000000000");
  const { data: row } = await q.maybeSingle();
  if (row) {
    const res = await reconcileSaspayPayment((row as any).id);
    if (res.status === "SUCCESS") {
      const { sendTelegramNotification } = await import("@/lib/telegram.server");
      void sendTelegramNotification(
        `[ADS] Recharge SasPay confirmée\nMontant : ${Number((row as any).amount ?? 0).toLocaleString("fr-FR")} FCFA\nMembre : ${String((row as any).user_id ?? "").slice(0, 8)}…`,
      );
    }
    return Response.json({ ok: true, status: res.status });
  }

  // 2) Paiement produit (commande)
  const { reconcileProductPayment } = await import("@/lib/saspay.server");
  const productHint = payload?.metadata?.ads_product_payment_id;
  let pq = supabaseAdmin.from("product_payments" as any).select("id,amount,product_id");
  pq = providerId
    ? pq.eq("provider_payment_id", providerId)
    : pq.eq("id", productHint ?? "00000000-0000-0000-0000-000000000000");
  const { data: pr } = await pq.maybeSingle();
  if (pr) {
    const res = await reconcileProductPayment((pr as any).id);
    if (res.status === "SUCCESS") {
      const { sendTelegramNotification } = await import("@/lib/telegram.server");
      void sendTelegramNotification(
        `[ADS] Commande payée (produit numérique)\nMontant : ${Number((pr as any).amount ?? 0).toLocaleString("fr-FR")} FCFA\nProduit : ${(pr as any).product_id ?? "n/a"}`,
      );
    }
    return Response.json({ ok: true, status: res.status });
  }

  // 2b) Paiement formation (Mobile Money — 80 % créateur / 20 % plateforme)
  const { reconcileFormationPayment } = await import("@/lib/saspay.server");
  const formationHint = payload?.metadata?.ads_formation_payment_id;
  let fq = supabaseAdmin.from("formation_payments" as any).select("id,amount,formation_id");
  fq = providerId
    ? fq.eq("provider_payment_id", providerId)
    : fq.eq("id", formationHint ?? "00000000-0000-0000-0000-000000000000");
  const { data: fr } = await fq.maybeSingle();
  if (fr) {
    const res = await reconcileFormationPayment((fr as any).id);
    if (res.status === "SUCCESS") {
      const { sendTelegramNotification } = await import("@/lib/telegram.server");
      void sendTelegramNotification(
        `[ADS] Formation payée (Mobile Money)\nMontant : ${Number((fr as any).amount ?? 0).toLocaleString("fr-FR")} FCFA\nFormation : ${(fr as any).formation_id ?? "n/a"}`,
      );
    }
    return Response.json({ ok: true, status: res.status });
  }

  // 3) Paiement d'activation d'inscription (2 000 FCFA)
  //    Les webhooks SasPay ne transportent pas les métadonnées : le
  //    rapprochement se fait par identifiant de transaction (re-lecture de
  //    chaque session d'activation en attente), puis la transaction est
  //    re-lue et contrôlée (montant 2 000, devise XOF) avant l'activation
  //    unique du compte — jamais sur la seule foi du corps du webhook.
  if (providerId && (type === "transaction.success" || type === "transaction.failed")) {
    const { reconcileActivationByTransaction, failActivationByTransaction } = await import("@/lib/activation.server");
    const activation =
      type === "transaction.success"
        ? await reconcileActivationByTransaction(providerId)
        : await failActivationByTransaction(providerId);
    if (activation.status !== "NOT_FOUND") {
      if (activation.status === "SUCCESS") {
        const { sendTelegramNotification } = await import("@/lib/telegram.server");
        void sendTelegramNotification("[ADS] Inscription payée — compte activé\nMontant : 2 000 FCFA");
      }
      return Response.json({ ok: true, activation: activation.status });
    }
  }

  return Response.json({ ok: true, ignored: true });
}
