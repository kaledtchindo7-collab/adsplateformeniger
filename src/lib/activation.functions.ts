/**
 * Paiement d'activation de compte (2 000 FCFA, SasPay) — fonctions serveur.
 *
 * - startAccountActivation : le serveur fixe le montant (2 000 FCFA / XOF),
 *   crée la session de paiement SasPay et renvoie l'URL de paiement.
 *   Un compte déjà actif ne repaie jamais.
 * - checkAccountActivation : relit le paiement chez SasPay et renvoie
 *   PENDING / SUCCESS / FAILED — le client n'active rien de lui-même.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const startAccountActivation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { startActivationPayment } = await import("./activation.server");
    let origin = "";
    try {
      const { getRequest } = await import("@tanstack/react-start/server");
      const request = getRequest();
      if (request) origin = new URL(request.url).origin;
    } catch {
      /* origine indisponible : la page fournit son origine */
    }
    if (!origin && typeof window !== "undefined") origin = window.location.origin;
    if (!origin) return { ok: false as const, error: "Origine inconnue : impossible de créer le paiement." };
    return startActivationPayment({
      userId: context.userId,
      email: (context.claims as any)?.email ?? undefined,
      origin,
    });
  });

export const checkAccountActivation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid().optional() }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    // Lecture du paiement du membre uniquement (RLS : ses lignes à lui).
    const q = context.supabase
      .from("activation_payments")
      .select("id,status,activated_at,checkout_url,created_at")
      .eq("user_id", context.userId);
    const { data: row, error } = data.id
      ? await q.eq("id", data.id).maybeSingle()
      : await q.order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) return { status: "NONE" };
    if (!row) return { status: "NONE" };
    if ((row as any).activated_at) return { status: "SUCCESS", id: (row as any).id };

    // Re-lecture chez SasPay : seul le serveur décide de l'activation.
    const { reconcileActivationPayment } = await import("./activation.server");
    const res = await reconcileActivationPayment((row as any).id);
    return { status: res.status, reason: res.reason, id: (row as any).id, checkoutUrl: res.checkoutUrl ?? (row as any).checkout_url ?? null };
  });
