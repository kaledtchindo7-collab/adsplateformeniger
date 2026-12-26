import process from "node:process";

/**
 * Alertes administratives hors application.
 * Les messages et alertes destinés à l'administration ne s'affichent JAMAIS dans
 * l'interface des membres ni dans le fil public.
 *
 * Sorties, dans l'ordre de préférence :
 *  1. Email du propriétaire si RESEND_API_KEY + ALERT_EMAIL_TO sont définis ;
 *  2. Canal WhatsApp administrateur si ADMIN_WHATSAPP_WEBHOOK_URL est défini ;
 *  3. Table `admin_alerts` (consultable côté base) — toujours, même si les
 *     sorties externes échouent, afin de ne jamais perdre une alerte.
 */

export type AdminAlertKind =
  | "admin_login"
  | "manual_balance"
  | "withdrawal_request"
  | "identity_verification"
  | "critical_report";

interface AdminAlert {
  kind: AdminAlertKind;
  title: string;
  body: string;
  link?: string;
}

const KIND_LABELS: Record<AdminAlertKind, string> = {
  admin_login: "Nouvelle connexion admin",
  manual_balance: "Ajustement manuel de solde",
  withdrawal_request: "Demande de retrait",
  identity_verification: "Demande de vérification d'identité",
  critical_report: "Signalement critique",
};

async function sendEmail(alert: AdminAlert): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.ALERT_EMAIL_TO;
  if (!key || !to) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.ALERT_EMAIL_FROM ?? "alerts@ads-niger.com",
        to: [to],
        subject: `[ADS Admin] ${KIND_LABELS[alert.kind]} — ${alert.title}`,
        text: `${alert.body}\n\n${alert.link ?? ""}`.trim(),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function sendWhatsApp(alert: AdminAlert): Promise<boolean> {
  const webhook = process.env.ADMIN_WHATSAPP_WEBHOOK_URL;
  if (!webhook) return false;
  try {
    const res = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: `[ADS Admin] ${KIND_LABELS[alert.kind]} : ${alert.title}\n${alert.body}${alert.link ? `\n${alert.link}` : ""}`,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendAdminAlert(alert: AdminAlert): Promise<void> {
  // Toujours enregistrer l'alerte (file de secours consultable côté base)
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("admin_alerts").insert({
      kind: alert.kind,
      title: alert.title.slice(0, 200),
      body: alert.body.slice(0, 2000),
      link: alert.link?.slice(0, 500) ?? null,
    });
    if (error) console.error("[admin-alert] insertion impossible:", error.message);
  } catch (e) {
    console.error("[admin-alert] admin client indisponible:", e);
  }

  const [emailed, whatsapped] = await Promise.all([sendEmail(alert), sendWhatsApp(alert)]);
  if (!emailed && !whatsapped) {
    console.warn(
      "[admin-alert] Aucune sortie externe configurée (RESEND_API_KEY/ALERT_EMAIL_TO ou ADMIN_WHATSAPP_WEBHOOK_URL). Alerte conservée en table admin_alerts.",
    );
  }
}
