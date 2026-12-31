import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdminRole } from "@/lib/admin-guard";

/**
 * Santé de l'application — réservé aux administrateurs.
 * Statut des canaux sortants (emails, push, webhooks SasPay, Telegram/WhatsApp)
 * et compteurs de la file d'attente interne. Aucun secret n'est renvoyé :
 * uniquement des booléens et des quantités.
 */
export const getAdsAppHealth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdminRole(context.supabase, context.userId);

    // Canaux sortants — présence des variables d'environnement uniquement.
    const emailsConfigured = Boolean(
      process.env.RESEND_API_KEY && (process.env.ALERT_EMAIL_TO || process.env.ALERT_EMAIL_FROM),
    );
    const pushConfigured = Boolean(
      process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT,
    );
    const saspayConfigured = Boolean(process.env.SASPAY_API_KEY && process.env.SASPAY_BASE_URL);
    const telegramConfigured = Boolean(
      process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID,
    );
    const whatsappWebhookConfigured = Boolean(process.env.ADMIN_WHATSAPP_WEBHOOK_URL);

    // File d'attente interne — compteurs temps réel.
    const [
      pendingPayments,
      pendingWithdrawals,
      pendingShops,
      pendingVerifications,
      pendingValidations,
    ] = await Promise.all([
      context.supabase
        .from("payment_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
      context.supabase
        .from("withdrawal_requests")
        .select("id", { count: "exact", head: true })
        .in("status", ["pending", "processing"]),
      context.supabase
        .from("boutiques")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending")
        .not("owner_id", "is", null),
      context.supabase
        .from("identity_verifications")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
      context.supabase
        .from("account_validations")
        .select("user_id", { count: "exact", head: true })
        .eq("status", "pending"),
    ]);

    return {
      channels: {
        emails: emailsConfigured,
        push: pushConfigured,
        saspayWebhooks: saspayConfigured,
        telegram: telegramConfigured,
        whatsappWebhook: whatsappWebhookConfigured,
      },
      queue: {
        pendingPayments: pendingPayments.count ?? 0,
        pendingWithdrawals: pendingWithdrawals.count ?? 0,
        pendingShops: pendingShops.count ?? 0,
        pendingVerifications: pendingVerifications.count ?? 0,
        pendingValidations: pendingValidations.count ?? 0,
      },
    };
  });
