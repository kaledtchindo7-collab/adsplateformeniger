import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Alerte « nouvelle connexion admin » — envoyée hors de l'app (email / WhatsApp admin). */
export const recordAdminLoginAlert = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (!((roles ?? []).some((r: { role: string }) => r.role === "admin" || r.role === "super_admin"))) {
      return { ok: false };
    }
    const { sendAdminAlert } = await import("@/lib/admin-alerts.server");
    await sendAdminAlert({
      kind: "admin_login",
      title: "Nouvelle connexion administrateur",
      body: `Connexion à l'espace admin détecte (membre ${context.userId.slice(0, 8)}…). Si ce n'est pas vous, changez immédiatement votre mot de passe.`,
    });
    return { ok: true };
  });

const withdrawalSchema = z.object({
  amount: z.number().int().positive().max(50_000_000),
  method: z.string().trim().max(80).optional(),
});

/** Alerte « demande de retrait de trésorerie » — envoyée hors de l'app membre. */
export const recordWithdrawalAlert = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => withdrawalSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { sendAdminAlert } = await import("@/lib/admin-alerts.server");
    await sendAdminAlert({
      kind: "withdrawal_request",
      title: `Demande de retrait : ${data.amount.toLocaleString("fr-FR")} FCFA`,
      body: `Un membre vient de demander un retrait${data.method ? ` via ${data.method}` : ""}. Vérifiez-le dans Admin > Retraits.`,
      link: "/admin/withdrawals",
    });
    return { ok: true };
  });

const balanceSchema = z.object({
  amount: z.number().int().max(50_000_000),
  reason: z.string().trim().min(3).max(300),
  target_label: z.string().trim().max(120).optional(),
});

/** Alerte « ajustement manuel de solde » — à appeler depuis l'espace admin. */
export const recordManualBalanceAlert = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => balanceSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (!((roles ?? []).some((r: { role: string }) => r.role === "admin" || r.role === "super_admin"))) {
      throw new Error("Réservé aux administrateurs");
    }
    const { sendAdminAlert } = await import("@/lib/admin-alerts.server");
    await sendAdminAlert({
      kind: "manual_balance",
      title: `Ajustement manuel de solde : ${data.amount.toLocaleString("fr-FR")} FCFA`,
      body: `${data.reason}${data.target_label ? ` — Cible : ${data.target_label}` : ""}. Vérifiez cette opération dans le journal d'audit.`,
      link: "/admin/audit",
    });
    return { ok: true };
  });
