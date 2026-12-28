import process from "node:process";

import {
  ADMIN_ALERT_LABELS,
  adminAlertEmail,
  sendServerEmail,
  type AdminAlertKind,
} from "@/lib/email-templates.server";

export type { AdminAlertKind };

/**
 * Alertes administratives hors application.
 * Les messages et alertes destinés à l'administration ne s'affichent JAMAIS dans
 * l'interface des membres ni dans le fil public.
 *
 * Sorties, dans l'ordre de préférence :
 *  1. Email HTML du propriétaire (gabarits unifiés src/lib/email-templates.server.ts)
 *     si RESEND_API_KEY + ALERT_EMAIL_TO sont définis ;
 *  2. Canal WhatsApp administrateur si ADMIN_WHATSAPP_WEBHOOK_URL est défini ;
 *  3. Notification Telegram si TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID sont définis ;
 *  4. Table `admin_alerts` (consultable côté base) — toujours, même si les
 *     sorties externes échouent, afin de ne jamais perdre une alerte.
 */

interface AdminAlert {
  kind: AdminAlertKind;
  title: string;
  body: string;
  link?: string;
}

async function sendEmail(alert: AdminAlert): Promise<boolean> {
  const to = process.env.ALERT_EMAIL_TO;
  if (!to) return false;
  // Gabarit HTML unifié + version texte de repli (mêmes données, même objet).
  const template = adminAlertEmail({
    kind: alert.kind,
    title: alert.title,
    body: alert.body,
    link: alert.link,
  });
  return sendServerEmail({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text,
  });
}

async function sendWhatsApp(alert: AdminAlert): Promise<boolean> {
  const webhook = process.env.ADMIN_WHATSAPP_WEBHOOK_URL;
  if (!webhook) return false;
  try {
    const res = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: `[ADS Admin] ${ADMIN_ALERT_LABELS[alert.kind]} : ${alert.title}\n${alert.body}${alert.link ? `\n${alert.link}` : ""}`,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function sendTelegram(alert: AdminAlert): Promise<boolean> {
  // Module Telegram partagé (envoi au chat admin, meilleure effort)
  const { sendTelegramNotification } = await import("@/lib/telegram.server");
  return sendTelegramNotification(
    `[ADS Admin] ${ADMIN_ALERT_LABELS[alert.kind]} — ${alert.title}\n${alert.body}${alert.link ? `\n${alert.link}` : ""}`,
  );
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

  const [emailed, whatsapped, telegrammed] = await Promise.all([
    sendEmail(alert),
    sendWhatsApp(alert),
    sendTelegram(alert),
  ]);
  if (!emailed && !whatsapped && !telegrammed) {
    console.warn(
      "[admin-alert] Aucune sortie externe configurée (RESEND_API_KEY/ALERT_EMAIL_TO, ADMIN_WHATSAPP_WEBHOOK_URL ou TELEGRAM_BOT_TOKEN/TELEGRAM_CHAT_ID). Alerte conservée en table admin_alerts.",
    );
  }
}
