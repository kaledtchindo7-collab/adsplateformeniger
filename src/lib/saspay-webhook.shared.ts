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
 * `reconcileSaspayPayment` / `reconcileProductPayment`.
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
  let q = supabaseAdmin.from("saspay_payments" as any).select("id");
  q = providerId
    ? q.eq("provider_payment_id", providerId)
    : q.eq("id", localHint ?? "00000000-0000-0000-0000-000000000000");
  const { data: row } = await q.maybeSingle();
  if (row) {
    const res = await reconcileSaspayPayment((row as any).id);
    return Response.json({ ok: true, status: res.status });
  }

  // 2) Paiement produit (commande)
  const { reconcileProductPayment } = await import("@/lib/saspay.server");
  const productHint = payload?.metadata?.ads_product_payment_id;
  let pq = supabaseAdmin.from("product_payments").select("id");
  pq = providerId
    ? pq.eq("provider_payment_id", providerId)
    : pq.eq("id", productHint ?? "00000000-0000-0000-0000-000000000000");
  const { data: pr } = await pq.maybeSingle();
  if (!pr) return Response.json({ ok: true, ignored: true });
  const res = await reconcileProductPayment(pr.id);
  return Response.json({ ok: true, status: res.status });
}
