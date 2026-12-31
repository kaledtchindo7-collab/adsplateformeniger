import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Vérification d'identité (badge Vérifié).
 * Les documents restent dans un stockage PRIVÉ ; seuls les administrateurs
 * obtiennent des liens temporaires signés (5 minutes) via ces fonctions serveur.
 */

const submitSchema = z.object({
  doc_type: z.enum(["cni", "passeport", "permis"]),
  doc_path: z.string().min(5).max(300),
  doc_back_path: z.string().min(5).max(300),
  selfie_path: z.string().min(5).max(300),
  activity_path: z.string().min(5).max(300).nullish(),
  consent: z.literal(true),
});

export const submitIdentityVerification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => submitSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("submit_identity_verification", {
      _doc_type: data.doc_type,
      _doc_path: data.doc_path,
      _selfie_path: data.selfie_path,
      _doc_back_path: data.doc_back_path,
      _activity_path: data.activity_path ?? undefined,
      _consent: data.consent,
    });
    if (error) throw new Error(error.message);
    // Email « documents reçus » au membre — meilleure effort, jamais bloquant.
    try {
      const { sendIdentityEmail } = await import("./member-emails.server");
      void sendIdentityEmail({ userId: context.userId, status: "received" }).catch(() => {});
    } catch {
      /* jamais bloquant */
    }
    const { sendAdminAlert } = await import("@/lib/admin-alerts.server");
    void sendAdminAlert({
      kind: "identity_verification",
      title: "Nouvelle demande de vérification d'identité",
      body: "Un membre vient de soumettre ses documents d'identité pour le badge Vérifié. Consultez la file : Admin > Validations > Documents.",
      link: "/admin/verifications",
    });
    return { ok: true };
  });

export const getMyVerification = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("identity_verifications")
      .select("status,reason,doc_type,created_at,decided_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(1);
    if (error) return { verification: null, unavailable: true as const };
    return { verification: data?.[0] ?? null, unavailable: false as const };
  });

const docUrlSchema = z.object({ file_path: z.string().min(5).max(300) });

/** Lien temporaire (5 min) vers un document privé — réservé aux administrateurs, vérifié côté serveur. */
export const getVerificationDocUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => docUrlSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: roles, error: rolesError } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (rolesError) throw new Error("Vérification du rôle impossible");
    const isAdmin = (roles ?? []).some(
      (r: { role: string }) => r.role === "admin" || r.role === "super_admin",
    );
    if (!isAdmin) throw new Error("Réservé aux administrateurs");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: url, error } = await supabaseAdmin.storage
      .from("identity-docs")
      .createSignedUrl(data.file_path, 300);
    if (error || !url) throw new Error("Lien temporaire indisponible");
    return { url: url.signedUrl };
  });

const decisionSchema = z.object({
  verification_id: z.string().uuid(),
  decision: z.enum(["approve", "refuse"]),
  reason: z.string().trim().max(600).optional(),
});

/** Approbation (badge Vérifié attribué) ou refus motivé — contrôle admin en base. */
export const decideIdentityVerification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => decisionSchema.parse(input))
  .handler(async ({ data, context }) => {
    if (data.decision === "refuse" && (!data.reason || data.reason.length < 3)) {
      throw new Error("Motif obligatoire pour un refus");
    }
    const { error } = await context.supabase.rpc("decide_identity_verification", {
      _verification_id: data.verification_id,
      _decision: data.decision,
      _reason: data.reason ?? undefined,
    });
    if (error) throw new Error(error.message);
    // Email « badge activé / vérification refusée » au membre — meilleure effort.
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { sendIdentityEmail } = await import("./member-emails.server");
      const { data: verif } = await supabaseAdmin
        .from("identity_verifications")
        .select("user_id")
        .eq("id", data.verification_id)
        .maybeSingle();
      const userId = (verif as { user_id?: string } | null)?.user_id;
      if (userId) {
        void sendIdentityEmail({
          userId,
          status: data.decision === "approve" ? "approved" : "refused",
          refusalReason: data.reason,
        }).catch(() => {});
      }
    } catch {
      /* jamais bloquant */
    }
    return { ok: true };
  });

/** Journal des alertes administratives (sorties externes) — admin uniquement. */
export const getAdminAlerts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    const isAdmin = (roles ?? []).some(
      (r: { role: string }) => r.role === "admin" || r.role === "super_admin",
    );
    if (!isAdmin) throw new Error("Réservé aux administrateurs");
    const { data, error } = await context.supabase
      .from("admin_alerts")
      .select("id,kind,title,body,created_at")
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) return { alerts: [], unavailable: true as const };
    return { alerts: data ?? [], unavailable: false as const };
  });
