import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdminRole } from "@/lib/admin-guard";
import {
  accountActivatedEmail,
  adminAlertEmail,
  buyerOrderEmail,
  courseBuyerEmail,
  courseCreatorEmail,
  dailyReportEmail,
  depositReceiptEmail,
  emailVerificationEmail,
  identityVerificationEmail,
  motivationEmail,
  newChatMessageEmail,
  newLoginEmail,
  passwordResetEmail,
  sellerSaleEmail,
  sessionEndedEmail,
  shopStatusEmail,
  transferReceivedEmail,
  transferSentEmail,
  welcomeEmail,
  credentialsChangedEmail,
  withdrawalEmail,
} from "@/lib/email-templates.server";

export interface EmailPreviewItem {
  key: string;
  category:
    | "A · Sécurité du compte"
    | "B · Finance"
    | "C · E-commerce"
    | "D · Engagement"
    | "E · Admin";
  title: string;
  subject: string;
  html: string;
  text: string;
}

/** Construit les 19 aperçus avec des données d'exemple réalistes. */
function buildPreviews(): EmailPreviewItem[] {
  return [
    {
      key: "A1",
      category: "A · Sécurité du compte",
      title: "Bienvenue",
      ...payload(welcomeEmail({ name: "Aïcha" })),
    },
    {
      key: "A2",
      category: "A · Sécurité du compte",
      title: "Vérification d'email",
      ...payload(
        emailVerificationEmail({
          name: "Aïcha",
          verificationUrl: "https://ads.example/verifier?token=demo",
          expiresInHours: 24,
        }),
      ),
    },
    {
      key: "A3",
      category: "A · Sécurité du compte",
      title: "Nouvelle connexion",
      ...payload(
        newLoginEmail({
          name: "Aïcha",
          date: "2026-12-30T14:05:00+01:00",
          device: "Android · Chrome",
          location: "Niamey, Niger",
        }),
      ),
    },
    {
      key: "A4",
      category: "A · Sécurité du compte",
      title: "Session sensible terminée",
      ...payload(
        sessionEndedEmail({
          name: "Aïcha",
          date: "2026-12-30T14:05:00+01:00",
        }),
      ),
    },
    {
      key: "A5",
      category: "A · Sécurité du compte",
      title: "Identifiants modifiés",
      ...payload(
        credentialsChangedEmail({
          name: "Aïcha",
          changed: "password",
          date: "2026-12-30T14:05:00+01:00",
        }),
      ),
    },
    {
      key: "A6",
      category: "A · Sécurité du compte",
      title: "Réinitialisation du mot de passe",
      ...payload(
        passwordResetEmail({
          name: "Aïcha",
          resetUrl: "https://ads.example/reinitialiser?token=demo",
          expiresInMinutes: 30,
        }),
      ),
    },
    {
      key: "B7",
      category: "B · Finance",
      title: "Dépôt confirmé",
      ...payload(
        depositReceiptEmail({
          name: "Aïcha",
          amount: 15000,
          status: "confirmed",
          reference: "SAS-2026-001",
          method: "ADS Pay — Orange Money",
          newBalance: 47500,
        }),
      ),
    },
    {
      key: "B8",
      category: "B · Finance",
      title: "Retrait demandé",
      ...payload(
        withdrawalEmail({
          name: "Aïcha",
          amount: 10000,
          status: "pending",
          fees: 300,
          net: 9700,
          beneficiary: "+227 87 00 00 00",
          operator: "Airtel Money",
          reference: "RET-2026-014",
        }),
      ),
    },
    {
      key: "B9a",
      category: "B · Finance",
      title: "Transfert envoyé",
      ...payload(
        transferSentEmail({
          name: "Aïcha",
          amount: 4950,
          fees: 50,
          totalDebited: 5000,
          recipient: "Moussa (ADS-00142)",
          reference: "TRF-2026-0311",
        }),
      ),
    },
    {
      key: "B9b",
      category: "B · Finance",
      title: "Transfert reçu",
      ...payload(
        transferReceivedEmail({
          name: "Moussa",
          amount: 4950,
          sender: "Aïcha",
          reference: "TRF-2026-0311",
          newBalance: 12000,
        }),
      ),
    },
    {
      key: "B10",
      category: "B · Finance",
      title: "Compte activé",
      ...payload(
        accountActivatedEmail({
          name: "Aïcha",
          amount: 2000,
          reference: "ACT-2026-77",
        }),
      ),
    },
    {
      key: "C11",
      category: "C · E-commerce",
      title: "Nouvelle vente (vendeur)",
      ...payload(
        sellerSaleEmail({
          sellerName: "Khaled",
          buyerName: "Aïcha",
          items: [{ title: "Formation Marketing digital", quantity: 1, unitPrice: 25000 }],
          delivery: "digital",
          netSeller: 23750,
        }),
      ),
    },
    {
      key: "C12",
      category: "C · E-commerce",
      title: "Commande confirmée (acheteur)",
      ...payload(
        buyerOrderEmail({
          buyerName: "Aïcha",
          orders: [
            {
              sellerName: "Khaled",
              items: [{ title: "Formation Marketing digital", quantity: 1, unitPrice: 25000 }],
            },
          ],
          total: 25000,
          deliveryMode: "digital",
        }),
      ),
    },
    {
      key: "C13",
      category: "C · E-commerce",
      title: "Achat de formation (80/20)",
      ...payload(
        courseBuyerEmail({
          buyerName: "Aïcha",
          courseTitle: "Marketing digital pour débutants",
          amount: 25000,
          creatorShare: 20000,
          adsShare: 5000,
        }),
      ),
    },
    {
      key: "C13b",
      category: "C · E-commerce",
      title: "Vente de formation (créateur)",
      ...payload(
        courseCreatorEmail({
          creatorName: "Khaled",
          courseTitle: "Marketing digital pour débutants",
          amount: 25000,
          creatorShare: 20000,
          adsShare: 5000,
        }),
      ),
    },
    {
      key: "C14",
      category: "C · E-commerce",
      title: "Boutique approuvée",
      ...payload(
        shopStatusEmail({
          ownerName: "Khaled",
          shopName: "Khaled ADS Shop 227",
          status: "approved",
        }),
      ),
    },
    {
      key: "C15",
      category: "C · E-commerce",
      title: "Vérification d'identité",
      ...payload(
        identityVerificationEmail({
          name: "Aïcha",
          status: "received",
        }),
      ),
    },
    {
      key: "D16",
      category: "D · Engagement",
      title: "Nouveau message",
      ...payload(
        newChatMessageEmail({
          recipientName: "Aïcha",
          senderName: "Khaled",
          preview: "Bonjour, votre commande est prête. Quand souhaitez-vous la livraison ?",
          ctaUrl: "/messages/demo",
        }),
      ),
    },
    {
      key: "D17",
      category: "D · Engagement",
      title: "Motivation — publier un produit",
      ...payload(
        motivationEmail({
          name: "Aïcha",
          kind: "publish_product",
        }),
      ),
    },
    {
      key: "E18",
      category: "E · Admin",
      title: "Alerte admin — retrait",
      ...payload(
        adminAlertEmail({
          kind: "withdrawal_request",
          title: "Nouvelle demande de retrait",
          body: "Moussa (ADS-00142) demande un retrait de 25 000 FCFA vers Airtel Money.",
          link: "/admin/withdrawals",
        }),
      ),
    },
    {
      key: "F19",
      category: "E · Admin",
      title: "Rapport quotidien 23h00",
      ...payload(
        dailyReportEmail({
          date: "mercredi 30 décembre 2026",
          revenue: 185000,
          commissions: 8250,
          orders: 14,
          pendingValidations: 3,
          alerts: ["2 retraits en attente depuis plus de 24 h", "1 boutique à examiner"],
        }),
      ),
    },
  ];
}

function payload(template: { subject: string; html: string; text: string }) {
  return { subject: template.subject, html: template.html, text: template.text };
}

/** Aperçu visuel des 19 gabarits — réservé aux administrateurs. */
export const getEmailPreviews = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdminRole(context.supabase, context.userId);
    return {
      previews: buildPreviews(),
      /** Variables d'environnement encore manquantes côté Lovable. */
      missing: {
        alertEmailTo: !process.env.ALERT_EMAIL_TO,
        alertEmailFrom: !process.env.ALERT_EMAIL_FROM,
        resendKey: !process.env.RESEND_API_KEY,
        telegram: !(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID),
        whatsappWebhook: !process.env.ADMIN_WHATSAPP_WEBHOOK_URL,
      },
    };
  });
