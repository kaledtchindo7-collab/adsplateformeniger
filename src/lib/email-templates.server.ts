import process from "node:process";

import { SITE_URL } from "./site";

/**
 * Système de gabarits d'emails HTML — ADS Plateforme Niger.
 *
 * Module serveur uniquement (suffixe .server.ts) : jamais importé depuis le
 * code client, aucune clé ni secret n'est exposé au navigateur.
 *
 * Principes :
 *  - Emails HTML responsive « mobile-first », largeur max 600 px, construits
 *    en tableaux HTML avec styles inline : compatibles Gmail, Outlook et
 *    clients mobiles. Aucun JavaScript, aucune police externe, aucune image
 *    distante bloquante.
 *  - Identité « néobanque africaine haut de gamme » : sobre, rassurante,
 *    thème sombre cohérent avec l'application.
 *  - Toutes les données dynamiques (noms, titres, références, motifs) sont
 *    échappées contre l'injection HTML (XSS) au moment du rendu.
 *  - Les URL dynamiques passent par resolveUrl/sanitizeUrl : les schémas
 *    dangereux (javascript:, //…) sont bloqués, les liens relatifs sont
 *    absolus.
 *  - Aucun secret, code PIN, mot de passe ou lien de document d'identité
 *    n'apparaît dans un email.
 *  - Le lien de désinscription n'est présent QUE sur les emails de
 *    motivation / relance (jamais sur les emails de sécurité ni les reçus).
 *  - Chaque fonction retourne { subject, html, text } : la version texte
 *    brut sert de repli pour les clients et les filtres antispam.
 */

// ---------------------------------------------------------------------------
// Constantes de marque
// ---------------------------------------------------------------------------

const BRAND = "ADS Plateforme Niger";

const COLORS = {
  bg: "#0A0F1E",
  card: "#111827",
  border: "#1F2937",
  text: "#F8FAFC",
  muted: "#94A3B8",
  accent: "#FF6B35",
  success: "#00D4AA",
  danger: "#EF4444",
} as const;

const FONT_STACK =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** Numéro de support officiel, affiché lisible dans le pied de page. */
export const SUPPORT_WHATSAPP_DISPLAY = "+227 87 37 97 15";
/** Lien WhatsApp direct vers le support officiel. */
export const SUPPORT_WHATSAPP_URL = "https://wa.me/22787379715";
/** Page de gestion des préférences (désinscription des emails de relance). */
export const UNSUBSCRIBE_URL = `${SITE_URL}/parametres`;

// ---------------------------------------------------------------------------
// Échappement et sécurité
// ---------------------------------------------------------------------------

/** Échappe une valeur dynamique pour une injection sûre dans du HTML. */
export function escapeHtml(value: string | null | undefined): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Résout une URL en URL absolue sure : les liens relatifs sont préfixés par
 * l'adresse du site, les schémas dangereux (javascript:, data:, //host) sont
 * rejetés. Retourne "" si le lien est invalide.
 */
export function resolveUrl(url: string | null | undefined): string {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^www\./i.test(trimmed)) return `https://${trimmed}`;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return `${SITE_URL.replace(/\/+$/, "")}${trimmed}`;
  }
  return "";
}

/** URL résolue ET échappée, prête pour un attribut href. */
export function sanitizeUrl(url: string | null | undefined): string {
  return escapeHtml(resolveUrl(url));
}

// ---------------------------------------------------------------------------
// Formatage
// ---------------------------------------------------------------------------

const groupThousands = (digits: string, separator: string): string =>
  digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);

/** « 15 000 FCFA » avec espaces insécables (rendu HTML stable). */
export function formatFcfa(amount: number): string {
  const n = Math.round(Math.abs(Number(amount) || 0));
  return `${groupThousands(String(n), "\u00A0")}\u00A0FCFA`;
}

/** « 15 000 FCFA » avec espaces simples — pour les objets d'emails. */
export function formatFcfaSubject(amount: number): string {
  const n = Math.round(Math.abs(Number(amount) || 0));
  return `${groupThousands(String(n), " ")} FCFA`;
}

/** « 15 000 FCFA » avec espaces normaux (sécables) — grille KPI du rapport quotidien. */
export function formatFcfaBreakable(amount: number): string {
  return formatFcfaSubject(amount);
}

/** « 28 décembre 2026 à 23:15 (heure de Niamey, UTC+1) » — fuseau Africa/Niamey. */
export function formatDateTimeNiamey(date: Date | string | number): string {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Niamey",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")} ${get("month")} ${get("year")} à ${get("hour")}:${get("minute")} (heure de Niamey, UTC+1)`;
}

// ---------------------------------------------------------------------------
// Types communs
// ---------------------------------------------------------------------------

export type EmailBadge =
  | "Sécurité"
  | "Finance"
  | "Boutique"
  | "Compte"
  | "Rapport"
  | "Admin";

export interface EmailTemplate {
  subject: string;
  html: string;
  text: string;
}

type Tone = "success" | "warning" | "danger";

interface SummaryRow {
  label: string;
  value: string;
  /** Valeur affichée en couleur secondaire (défaut : texte principal). */
  mutedValue?: boolean;
}

interface EmailLayoutOptions {
  badge: EmailBadge;
  title: string;
  intro?: string;
  preheader?: string;
  alertBar?: { text: string; tone: Tone };
  amount?: { label: string; value: string; tone: "accent" | "success" };
  status?: { label: string; tone: Tone };
  summary?: SummaryRow[];
  kpiGrid?: { label: string; value: string; tone: "accent" | "success" | "neutral" }[];
  alertsBox?: { title: string; items: string[] };
  notes?: string[];
  cta?: { label: string; url: string };
  /** Ajoute le lien de désinscription — réservé aux emails de motivation / relance. */
  unsubscribe?: boolean;
}

const BADGE_COLORS: Record<EmailBadge, string> = {
  "Sécurité": COLORS.accent,
  "Finance": COLORS.success,
  "Boutique": COLORS.text,
  "Compte": COLORS.muted,
  "Rapport": COLORS.muted,
  "Admin": COLORS.accent,
};

const PILL_COLORS: Record<Tone, { bg: string; fg: string }> = {
  success: { bg: "#0B2B24", fg: "#00D4AA" },
  warning: { bg: "#33200F", fg: "#FFA36B" },
  danger: { bg: "#2F1417", fg: "#FCA5A5" },
};

// ---------------------------------------------------------------------------
// Blocs HTML (tableaux + styles inline, compatibles Gmail / Outlook)
// ---------------------------------------------------------------------------

function headerHtml(badge: EmailBadge): string {
  return `<tr>
  <td style="padding:20px 24px;border-bottom:1px solid ${COLORS.border};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td align="left" style="font-family:${FONT_STACK};font-size:15px;font-weight:700;color:${COLORS.text};letter-spacing:.2px;">${escapeHtml(BRAND)}</td>
        <td align="right" style="padding-left:12px;">
          <span style="display:inline-block;padding:5px 12px;border:1px solid ${COLORS.border};border-radius:999px;background-color:${COLORS.bg};font-family:${FONT_STACK};font-size:10px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:${BADGE_COLORS[badge]};">${escapeHtml(badge)}</span>
        </td>
      </tr>
    </table>
  </td>
</tr>`;
}

function alertBarHtml(text: string, tone: Tone): string {
  const c = PILL_COLORS[tone];
  return `<tr><td style="padding:0;">
  <div style="padding:14px 24px;background-color:${c.bg};border-bottom:1px solid ${COLORS.border};font-family:${FONT_STACK};font-size:13px;font-weight:600;line-height:19px;color:${c.fg};">${escapeHtml(text)}</div>
</td></tr>`;
}

function kpiGridHtml(
  cells: NonNullable<EmailLayoutOptions["kpiGrid"]>,
): string {
  const cell = (c: NonNullable<EmailLayoutOptions["kpiGrid"]>[number]) => {
    const color =
      c.tone === "accent"
        ? COLORS.accent
        : c.tone === "success"
          ? COLORS.success
          : COLORS.text;
    return `<div style="background-color:${COLORS.bg};border:1px solid ${COLORS.border};border-radius:10px;padding:12px 6px;min-height:64px;text-align:center;">
      <p style="margin:0 0 6px;font-family:${FONT_STACK};font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${COLORS.muted};">${escapeHtml(c.label)}</p>
      <p style="margin:0;font-family:${FONT_STACK};font-size:17px;line-height:22px;font-weight:700;color:${color};overflow-wrap:break-word;word-break:break-word;">${escapeHtml(c.value)}</p>
    </div>`;
  };
  const rows: string[] = [];
  for (let i = 0; i < cells.length; i += 2) {
    rows.push(
      `<tr>
        <td width="50%" style="padding:4px;">${cell(cells[i])}</td>
        <td width="50%" style="padding:4px;">${cells[i + 1] ? cell(cells[i + 1]) : ""}</td>
      </tr>`,
    );
  }
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px;">${rows.join("")}</table>`;
}

function alertsBoxHtml(box: NonNullable<EmailLayoutOptions["alertsBox"]>): string {
  const items = box.items.length
    ? box.items
    : ["Aucune alerte prioritaire aujourd'hui."];
  const lines = items
    .map(
      (item) =>
        `<div style="margin:0 0 6px;font-family:${FONT_STACK};font-size:13px;line-height:19px;color:${COLORS.text};">— ${escapeHtml(item)}</div>`,
    )
    .join("");
  return `<div style="margin-top:18px;background-color:#2F1417;border:1px solid ${COLORS.danger};border-radius:10px;padding:14px 16px;">
    <p style="margin:0 0 8px;font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#FCA5A5;">${escapeHtml(box.title)}</p>
    ${lines}
  </div>`;
}

function bodyHtml(o: EmailLayoutOptions): string {
  const parts: string[] = [];
  parts.push(
    `<h1 style="margin:0 0 12px;font-family:${FONT_STACK};font-size:22px;line-height:28px;font-weight:700;color:${COLORS.text};">${escapeHtml(o.title)}</h1>`,
  );
  if (o.intro) {
    parts.push(
      `<p style="margin:0 0 16px;font-family:${FONT_STACK};font-size:14px;line-height:22px;color:${COLORS.muted};">${escapeHtml(o.intro)}</p>`,
    );
  }
  if (o.amount) {
    parts.push(
      `<p style="margin:18px 0 6px;font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${COLORS.muted};">${escapeHtml(o.amount.label)}</p>`,
      `<p style="margin:0 0 8px;font-family:${FONT_STACK};font-size:34px;line-height:40px;font-weight:700;color:${o.amount.tone === "success" ? COLORS.success : COLORS.accent};">${escapeHtml(o.amount.value)}</p>`,
    );
  }
  if (o.status) {
    const c = PILL_COLORS[o.status.tone];
    parts.push(
      `<span style="display:inline-block;margin:6px 0 4px;padding:6px 14px;border-radius:999px;background-color:${c.bg};font-family:${FONT_STACK};font-size:12px;font-weight:700;letter-spacing:.4px;color:${c.fg};">${escapeHtml(o.status.label)}</span>`,
    );
  }
  if (o.summary?.length) {
    const rows = o.summary
      .map(
        (r) => `<tr>
        <td style="padding:10px 0;border-bottom:1px solid ${COLORS.border};font-family:${FONT_STACK};font-size:13px;line-height:19px;color:${COLORS.muted};">${escapeHtml(r.label)}</td>
        <td align="right" style="padding:10px 0 10px 16px;border-bottom:1px solid ${COLORS.border};font-family:${FONT_STACK};font-size:13px;line-height:19px;font-weight:600;color:${r.mutedValue ? COLORS.muted : COLORS.text};">${escapeHtml(r.value)}</td>
      </tr>`,
      )
      .join("");
    parts.push(
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:16px;border-top:1px solid ${COLORS.border};">${rows}</table>`,
    );
  }
  if (o.kpiGrid?.length) parts.push(kpiGridHtml(o.kpiGrid));
  if (o.alertsBox) parts.push(alertsBoxHtml(o.alertsBox));
  if (o.notes?.length) {
    for (const note of o.notes) {
      parts.push(
        `<p style="margin:14px 0 0;font-family:${FONT_STACK};font-size:13px;line-height:20px;color:${COLORS.muted};">${escapeHtml(note)}</p>`,
      );
    }
  }
  return `<tr><td style="padding:26px 24px 8px;">${parts.join("")}</td></tr>`;
}

function ctaHtml(label: string, url: string): string {
  const href = sanitizeUrl(url);
  if (!href) return "";
  return `<tr><td align="center" style="padding:24px;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center">
    <tr>
      <td align="center" bgcolor="${COLORS.accent}" style="border-radius:8px;">
        <a href="${href}" style="display:inline-block;padding:14px 34px;font-family:${FONT_STACK};font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:8px;">${escapeHtml(label)}</a>
      </td>
    </tr>
  </table>
</td></tr>`;
}

function footerHtml(unsubscribe: boolean): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;margin:0 auto;">
  <tr>
    <td style="padding:18px 24px 8px;font-family:${FONT_STACK};font-size:11px;line-height:18px;color:${COLORS.muted};text-align:center;">
      ADS ne vous demandera jamais votre code PIN ni votre mot de passe.<br>
      Support officiel WhatsApp : ${SUPPORT_WHATSAPP_DISPLAY}<br>
      Niamey, Niger — heure locale UTC+1
      ${unsubscribe ? `<br>Vous recevez cet email car vous êtes membre d'ADS Plateforme Niger. <a href="${sanitizeUrl(UNSUBSCRIBE_URL)}" style="color:${COLORS.muted};text-decoration:underline;">Ne plus recevoir ces messages</a>` : ""}
    </td>
  </tr>
</table>`;
}

function renderEmailHtml(o: EmailLayoutOptions): string {
  const preheader = o.preheader ?? o.intro ?? o.title;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${escapeHtml(o.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:${COLORS.bg};">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${COLORS.bg};">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${COLORS.bg};">
  <tr>
    <td align="center" style="padding:24px 12px;">
      <!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:${COLORS.card};border:1px solid ${COLORS.border};border-radius:12px;overflow:hidden;">
        ${headerHtml(o.badge)}
        ${o.alertBar ? alertBarHtml(o.alertBar.text, o.alertBar.tone) : ""}
        ${bodyHtml(o)}
        ${o.cta ? ctaHtml(o.cta.label, o.cta.url) : ""}
      </table>
      ${footerHtml(Boolean(o.unsubscribe))}
      <!--[if mso]></td></tr></table><![endif]-->
    </td>
  </tr>
</table>
</body>
</html>`;
}

function renderEmailText(o: EmailLayoutOptions): string {
  const out: string[] = [];
  out.push(`${BRAND.toUpperCase()} — ${o.badge.toUpperCase()}`, "");
  out.push(o.title.toUpperCase(), "");
  if (o.intro) out.push(o.intro, "");
  if (o.alertBar) {
    out.push(
      o.alertBar.tone === "danger"
        ? `[PRIORITÉ HAUTE] ${o.alertBar.text}`
        : `[ALERTE] ${o.alertBar.text}`,
      "",
    );
  }
  if (o.amount) out.push(o.amount.label.toUpperCase(), o.amount.value, "");
  if (o.status) out.push(`Statut : ${o.status.label}`, "");
  if (o.summary?.length) {
    for (const r of o.summary) out.push(`${r.label} : ${r.value}`);
    out.push("");
  }
  if (o.kpiGrid?.length) {
    for (const c of o.kpiGrid) out.push(`${c.label} : ${c.value}`);
    out.push("");
  }
  if (o.alertsBox) {
    out.push(o.alertsBox.title.toUpperCase());
    const items = o.alertsBox.items.length
      ? o.alertsBox.items
      : ["Aucune alerte prioritaire aujourd'hui."];
    for (const item of items) out.push(`- ${item}`);
    out.push("");
  }
  if (o.cta) {
    const url = resolveUrl(o.cta.url);
    if (url) out.push(`${o.cta.label} : ${url}`, "");
  }
  if (o.notes?.length) for (const note of o.notes) out.push(note, "");
  out.push("--");
  out.push("ADS ne vous demandera jamais votre code PIN ni votre mot de passe.");
  out.push(`Support officiel WhatsApp : ${SUPPORT_WHATSAPP_DISPLAY}`);
  out.push("Niamey, Niger — heure locale UTC+1");
  if (o.unsubscribe) out.push(`Ne plus recevoir ces messages : ${UNSUBSCRIBE_URL}`);
  return `${out.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

/** Nettoie l'objet (aucun saut de ligne, longueur bornée). */
function finalize(subject: string, html: string, text: string): EmailTemplate {
  return {
    subject: subject
      .replace(/[\u0000-\u001F\u007F]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 200),
    html,
    text,
  };
}

const greeting = (name?: string): string =>
  name ? `Bonjour ${name},` : "Bonjour,";

// ---------------------------------------------------------------------------
// A. Compte et sécurité (utilisateurs)
// ---------------------------------------------------------------------------

export interface WelcomeEmailData {
  name: string;
  ctaUrl?: string;
}

/** A1 — Bienvenue / inscription : confirmation + 3 prochaines étapes. */
export function welcomeEmail(data: WelcomeEmailData): EmailTemplate {
  const layout: EmailLayoutOptions = {
    badge: "Compte",
    title: `Bienvenue, ${data.name}`,
    intro:
      "Votre compte ADS Plateforme Niger a été créé avec succès. Votre espace est prêt — trois étapes suffisent pour démarrer.",
    notes: [
      "1. Activer votre compte (paiement unique de 2 000 FCFA) pour débloquer le portefeuille et les paiements.",
      "2. Configurer votre code PIN dans Paramètres pour sécuriser vos opérations.",
      "3. Découvrir le catalogue et publier votre premier produit, service ou formation.",
    ],
    cta: { label: "Accéder à mon espace", url: data.ctaUrl ?? "/dashboard" },
  };
  return finalize(
    "Bienvenue sur ADS Plateforme Niger",
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

export interface EmailVerificationData {
  name: string;
  verificationUrl: string;
  expiresInHours?: number;
}

/** A2 — Confirmation d'adresse email : lien unique + durée de validité. */
export function emailVerificationEmail(data: EmailVerificationData): EmailTemplate {
  const hours = data.expiresInHours ?? 24;
  const layout: EmailLayoutOptions = {
    badge: "Compte",
    title: "Confirmez votre adresse email",
    intro: `Bonjour ${data.name}, confirmez votre adresse email pour finaliser la création de votre compte ADS.`,
    summary: [
      { label: "Validité du lien", value: `${hours} heures` },
    ],
    cta: { label: "Confirmer mon adresse", url: data.verificationUrl },
    notes: [
      "Si vous n'êtes pas à l'origine de cette demande, ignorez cet email : aucune action ne sera effectuée et votre adresse ne sera pas enregistrée.",
    ],
  };
  return finalize(
    "Confirmez votre adresse email",
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

export interface NewLoginEmailData {
  name?: string;
  date: Date | string;
  device?: string;
  browser?: string;
  location?: string;
  ctaUrl?: string;
}

/** A3 — Nouvelle connexion détectée : date/heure Niamey, appareil, alerte. */
export function newLoginEmail(data: NewLoginEmailData): EmailTemplate {
  const summary: SummaryRow[] = [
    { label: "Date et heure", value: formatDateTimeNiamey(data.date) },
  ];
  if (data.device) summary.push({ label: "Appareil", value: data.device });
  if (data.browser) summary.push({ label: "Navigateur", value: data.browser });
  if (data.location) {
    summary.push({ label: "Localisation approximative", value: data.location });
  }
  const layout: EmailLayoutOptions = {
    badge: "Sécurité",
    title: "Nouvelle connexion détectée",
    intro: `${greeting(data.name)} une nouvelle connexion à votre compte ADS vient d'être enregistrée.`,
    alertBar: {
      text: "Ce n'était pas vous ? Changez votre mot de passe immédiatement.",
      tone: "warning",
    },
    summary,
    cta: { label: "Sécuriser mon compte", url: data.ctaUrl ?? "/parametres" },
  };
  return finalize(
    "Nouvelle connexion détectée",
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

export interface SessionEndedEmailData {
  name?: string;
  date: Date | string;
  ctaUrl?: string;
}

/**
 * A4 — Déconnexion / fin de session sensible.
 * À n'envoyer que sur demande de sécurité ou révocation de toutes les
 * sessions (jamais à chaque fermeture, pour éviter le spam).
 */
export function sessionEndedEmail(data: SessionEndedEmailData): EmailTemplate {
  const layout: EmailLayoutOptions = {
    badge: "Sécurité",
    title: "Votre session a été fermée",
    intro:
      "Votre session a été déconnectée à votre demande ou après une révocation de sécurité. Aucune action supplémentaire n'est nécessaire.",
    summary: [
      { label: "Date et heure", value: formatDateTimeNiamey(data.date) },
    ],
    notes: [
      "Cet email n'est envoyé qu'après une déconnexion de sécurité ou la révocation de toutes vos sessions.",
    ],
    cta: { label: "Se reconnecter", url: data.ctaUrl ?? "/auth" },
  };
  return finalize(
    "Déconnexion confirmée",
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

export interface CredentialsChangedEmailData {
  name?: string;
  changed: "password" | "pin";
  date: Date | string;
  supportUrl?: string;
}

/** A5 — Changement de mot de passe ou de code PIN : confirmation + alerte. */
export function credentialsChangedEmail(
  data: CredentialsChangedEmailData,
): EmailTemplate {
  const isPassword = data.changed === "password";
  const element = isPassword ? "mot de passe" : "code PIN";
  const layout: EmailLayoutOptions = {
    badge: "Sécurité",
    title: isPassword ? "Mot de passe modifié" : "Code PIN modifié",
    intro: `${greeting(data.name)} la modification de votre ${element} a bien été enregistrée.`,
    alertBar: {
      text: "Si vous n'êtes pas à l'origine de ce changement, contactez le support immédiatement.",
      tone: "warning",
    },
    summary: [
      { label: "Élément modifié", value: isPassword ? "Mot de passe" : "Code PIN" },
      { label: "Date et heure", value: formatDateTimeNiamey(data.date) },
    ],
    cta: {
      label: "Contacter le support",
      url: data.supportUrl ?? SUPPORT_WHATSAPP_URL,
    },
  };
  return finalize(
    isPassword ? "Votre mot de passe a été modifié" : "Votre code PIN a été modifié",
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

export interface PasswordResetEmailData {
  name?: string;
  resetUrl: string;
  expiresInMinutes?: number;
}

/** A6 — Réinitialisation de mot de passe : bouton unique + expiration. */
export function passwordResetEmail(data: PasswordResetEmailData): EmailTemplate {
  const minutes = data.expiresInMinutes ?? 60;
  const layout: EmailLayoutOptions = {
    badge: "Sécurité",
    title: "Réinitialiser votre mot de passe",
    intro:
      "Vous avez demandé la réinitialisation de votre mot de passe. Ce bouton unique est valable pendant une durée limitée.",
    summary: [
      { label: "Validité du lien", value: `${minutes} minutes` },
    ],
    cta: { label: "Choisir un nouveau mot de passe", url: data.resetUrl },
    notes: [
      "Si vous n'êtes pas à l'origine de cette demande, ignorez cet email : votre mot de passe actuel reste inchangé.",
    ],
  };
  return finalize(
    "Réinitialisation de votre mot de passe",
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

// ---------------------------------------------------------------------------
// B. Opérations financières (reçus officiels)
// ---------------------------------------------------------------------------

export interface DepositReceiptEmailData {
  name?: string;
  amount: number;
  reference?: string;
  method?: string;
  status: "confirmed" | "pending";
  /** Solde après crédit — affiché uniquement si le dépôt est confirmé. */
  newBalance?: number;
  ctaUrl?: string;
}

/** B7 — Dépôt réussi / en attente : montant, référence, méthode, statut. */
export function depositReceiptEmail(
  data: DepositReceiptEmailData,
): EmailTemplate {
  const confirmed = data.status === "confirmed";
  const summary: SummaryRow[] = [];
  if (data.reference) {
    summary.push({ label: "Référence", value: data.reference });
  }
  if (data.method) {
    summary.push({ label: "Méthode de paiement", value: data.method });
  }
  if (confirmed && data.newBalance != null) {
    summary.push({ label: "Nouveau solde", value: formatFcfa(data.newBalance) });
  }
  const layout: EmailLayoutOptions = {
    badge: "Finance",
    title: confirmed ? "Dépôt confirmé" : "Dépôt en attente",
    intro: confirmed
      ? `${greeting(data.name)} votre dépôt a été confirmé et crédité sur votre portefeuille ADS.`
      : `${greeting(data.name)} nous avons reçu votre demande de dépôt. La confirmation de l'opérateur de paiement est en cours.`,
    amount: {
      label: "Montant du dépôt",
      value: formatFcfa(data.amount),
      tone: confirmed ? "success" : "accent",
    },
    status: confirmed
      ? { label: "Confirmé", tone: "success" }
      : { label: "En attente", tone: "warning" },
    summary,
    cta: { label: "Voir mon portefeuille", url: data.ctaUrl ?? "/wallet" },
  };
  return finalize(
    confirmed
      ? `Dépôt confirmé — ${formatFcfaSubject(data.amount)}`
      : `Dépôt en attente — ${formatFcfaSubject(data.amount)}`,
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

export interface WithdrawalEmailData {
  name?: string;
  amount: number;
  fees?: number;
  net?: number;
  beneficiary?: string;
  operator?: string;
  reference?: string;
  status: "pending" | "validated" | "refused";
  refusalReason?: string;
  ctaUrl?: string;
}

/** B8 — Demande de retrait, retrait validé ou refusé (frais 3 %). */
export function withdrawalEmail(data: WithdrawalEmailData): EmailTemplate {
  const summary: SummaryRow[] = [];
  if (data.fees != null) {
    summary.push({ label: "Frais (3 %)", value: formatFcfa(data.fees) });
  }
  if (data.net != null) {
    summary.push({ label: "Montant net envoyé", value: formatFcfa(data.net) });
  }
  if (data.beneficiary) {
    summary.push({
      label: "Bénéficiaire",
      value: `${data.operator ? `${data.operator} — ` : ""}${data.beneficiary}`,
    });
  }
  if (data.reference) {
    summary.push({ label: "Référence", value: data.reference });
  }

  const config = {
    pending: {
      subject: `Demande de retrait reçue — ${formatFcfaSubject(data.amount)}`,
      title: "Demande de retrait reçue",
      intro:
        "Votre demande de retrait a bien été enregistrée. Elle sera examinée par l'équipe ADS.",
      status: { label: "En attente", tone: "warning" as Tone },
    },
    validated: {
      subject: `Retrait validé — ${formatFcfaSubject(data.net ?? data.amount)}`,
      title: "Retrait validé",
      intro:
        "Votre retrait a été validé et le montant net a été envoyé au bénéficiaire.",
      status: { label: "Validé", tone: "success" as Tone },
    },
    refused: {
      subject: `Retrait refusé — ${formatFcfaSubject(data.amount)}`,
      title: "Retrait refusé",
      intro:
        "Votre demande de retrait a été refusée. Le motif vous est communiqué ci-dessous.",
      status: { label: "Refusé", tone: "danger" as Tone },
    },
  }[data.status];

  const layout: EmailLayoutOptions = {
    badge: "Finance",
    title: config.title,
    intro: `${greeting(data.name)} ${config.intro.charAt(0).toLowerCase()}${config.intro.slice(1)}`,
    amount: {
      label: "Montant brut",
      value: formatFcfa(data.amount),
      tone: data.status === "validated" ? "success" : "accent",
    },
    status: config.status,
    summary,
    alertBar:
      data.status === "refused"
        ? {
            text: `Motif du refus : ${data.refusalReason ?? "non communiqué"}.`,
            tone: "danger",
          }
        : undefined,
    notes:
      data.status === "refused"
        ? ["Le montant reste disponible sur votre portefeuille ADS."]
        : undefined,
    cta: { label: "Suivre mon retrait", url: data.ctaUrl ?? "/retrait" },
  };
  return finalize(
    config.subject,
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

export interface TransferSentEmailData {
  name?: string;
  amount: number;
  fees?: number;
  totalDebited?: number;
  recipient: string;
  reference?: string;
  ctaUrl?: string;
}

/** B9a — Transfert entre membres, côté expéditeur (frais 1 %). */
export function transferSentEmail(data: TransferSentEmailData): EmailTemplate {
  const summary: SummaryRow[] = [
    { label: "Destinataire", value: data.recipient },
  ];
  if (data.fees != null) {
    summary.push({ label: "Frais (1 %)", value: formatFcfa(data.fees) });
  }
  if (data.totalDebited != null) {
    summary.push({ label: "Total débité", value: formatFcfa(data.totalDebited) });
  }
  if (data.reference) {
    summary.push({ label: "Référence", value: data.reference });
  }
  const layout: EmailLayoutOptions = {
    badge: "Finance",
    title: "Transfert envoyé",
    intro:
      "Votre transfert vers un membre ADS a été effectué depuis votre portefeuille.",
    amount: { label: "Montant envoyé", value: formatFcfa(data.amount), tone: "accent" },
    status: { label: "Envoyé", tone: "success" },
    summary,
    cta: { label: "Voir la transaction", url: data.ctaUrl ?? "/wallet" },
  };
  return finalize(
    `Transfert envoyé — ${formatFcfaSubject(data.amount)}`,
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

export interface TransferReceivedEmailData {
  name?: string;
  amount: number;
  sender: string;
  reference?: string;
  newBalance?: number;
  ctaUrl?: string;
}

/** B9b — Transfert entre membres, côté bénéficiaire. */
export function transferReceivedEmail(
  data: TransferReceivedEmailData,
): EmailTemplate {
  const summary: SummaryRow[] = [
    { label: "Expéditeur", value: data.sender },
  ];
  if (data.reference) {
    summary.push({ label: "Référence", value: data.reference });
  }
  if (data.newBalance != null) {
    summary.push({ label: "Nouveau solde", value: formatFcfa(data.newBalance) });
  }
  const layout: EmailLayoutOptions = {
    badge: "Finance",
    title: "Transfert reçu",
    intro:
      "Vous avez reçu un transfert d'un membre ADS. Le montant est immédiatement disponible sur votre portefeuille.",
    amount: { label: "Montant reçu", value: formatFcfa(data.amount), tone: "success" },
    status: { label: "Crédité", tone: "success" },
    summary,
    cta: { label: "Voir mon portefeuille", url: data.ctaUrl ?? "/wallet" },
  };
  return finalize(
    `Vous avez reçu ${formatFcfaSubject(data.amount)}`,
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

export interface AccountActivatedEmailData {
  name?: string;
  /** Montant réel confirmé par le serveur (jamais une valeur client). */
  amount: number;
  reference?: string;
  ctaUrl?: string;
}

/** B10 — Activation de compte / carte virtuelle ADS : paiement confirmé. */
export function accountActivatedEmail(
  data: AccountActivatedEmailData,
): EmailTemplate {
  const summary: SummaryRow[] = [];
  if (data.reference) {
    summary.push({ label: "Référence", value: data.reference });
  }
  summary.push({ label: "Statut", value: "Activé" });
  const layout: EmailLayoutOptions = {
    badge: "Finance",
    title: "Compte activé — carte virtuelle ADS",
    intro:
      "Votre paiement d'activation a été confirmé par le serveur ADS. Votre compte est désormais actif et votre carte virtuelle ADS est disponible.",
    amount: {
      label: "Paiement d'activation",
      value: formatFcfa(data.amount),
      tone: "success",
    },
    status: { label: "Activé", tone: "success" },
    summary,
    cta: { label: "Voir ma carte", url: data.ctaUrl ?? "/carte" },
  };
  return finalize(
    "Compte activé — Carte virtuelle ADS",
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

// ---------------------------------------------------------------------------
// C. Boutique, ventes et formations
// ---------------------------------------------------------------------------

export interface SaleItem {
  title: string;
  quantity: number;
  unitPrice: number;
}

export interface SellerSaleEmailData {
  sellerName?: string;
  buyerName: string;
  items: SaleItem[];
  delivery: "niamey" | "regions" | "digital";
  deliveryFee?: number;
  netSeller: number;
  orderUrl?: string;
}

/** C11 — Vente boutique (vendeur) : articles, acheteur, livraison, net. */
export function sellerSaleEmail(data: SellerSaleEmailData): EmailTemplate {
  const deliveryLabel =
    data.delivery === "niamey"
      ? "Livraison Niamey"
      : data.delivery === "regions"
        ? "Livraison régions"
        : "Produit numérique — livraison offerte";
  const summary: SummaryRow[] = [];
  const shown = data.items.slice(0, 5);
  for (const item of shown) {
    summary.push({
      label: `${item.title} ×${item.quantity}`,
      value: formatFcfa(item.unitPrice * item.quantity),
    });
  }
  if (data.items.length > 5) {
    summary.push({
      label: `+ ${data.items.length - 5} autre(s) article(s)`,
      value: "",
    });
  }
  summary.push({ label: "Mode de livraison", value: deliveryLabel });
  if (data.delivery !== "digital" && data.deliveryFee != null) {
    summary.push({ label: "Frais de livraison", value: formatFcfa(data.deliveryFee) });
  }
  const layout: EmailLayoutOptions = {
    badge: "Boutique",
    title: "Nouvelle vente",
    intro: `${greeting(data.sellerName)} vous venez de réaliser une vente. Acheteur : ${data.buyerName}.`,
    amount: { label: "Net vendeur", value: formatFcfa(data.netSeller), tone: "success" },
    status: { label: "Vente enregistrée", tone: "success" },
    summary,
    cta: { label: "Voir la commande", url: data.orderUrl ?? "/commandes-vendeur" },
  };
  return finalize(
    `Nouvelle vente — ${formatFcfaSubject(data.netSeller)}`,
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

export interface BuyerOrderEmailData {
  buyerName?: string;
  orders: { sellerName: string; items: SaleItem[] }[];
  total: number;
  deliveryMode: "niamey" | "regions" | "digital";
  orderUrl?: string;
}

/** C12 — Confirmation de commande (acheteur) : articles groupés par vendeur. */
export function buyerOrderEmail(data: BuyerOrderEmailData): EmailTemplate {
  const deliveryLabel =
    data.deliveryMode === "niamey"
      ? "Livraison Niamey"
      : data.deliveryMode === "regions"
        ? "Livraison régions"
        : "Produit numérique — accès immédiat";
  const summary: SummaryRow[] = [];
  let rows = 0;
  for (const order of data.orders) {
    for (const item of order.items) {
      if (rows >= 10) break;
      summary.push({
        label: `${order.sellerName} — ${item.title} ×${item.quantity}`,
        value: formatFcfa(item.unitPrice * item.quantity),
      });
      rows += 1;
    }
    if (rows >= 10) break;
  }
  if (summary.length >= 10) {
    summary.push({ label: "Détail complet disponible dans l'application", value: "" });
  }
  summary.push({ label: "Mode de livraison", value: deliveryLabel });
  const layout: EmailLayoutOptions = {
    badge: "Boutique",
    title: "Commande confirmée",
    intro: `${greeting(data.buyerName)} merci pour votre achat. Voici le récapitulatif de votre commande.`,
    amount: { label: "Total payé", value: formatFcfa(data.total), tone: "accent" },
    status: { label: "Confirmée", tone: "success" },
    summary,
    cta: { label: "Suivre ma commande", url: data.orderUrl ?? "/suivi" },
  };
  return finalize(
    `Commande confirmée — ${formatFcfaSubject(data.total)}`,
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

export interface CourseBuyerEmailData {
  buyerName?: string;
  courseTitle: string;
  amount: number;
  creatorShare: number;
  adsShare: number;
  courseUrl?: string;
}

/** C13a — Achat de formation (acheteur) : répartition 80 % / 20 %. */
export function courseBuyerEmail(data: CourseBuyerEmailData): EmailTemplate {
  const layout: EmailLayoutOptions = {
    badge: "Boutique",
    title: "Formation disponible",
    intro: `${greeting(data.buyerName)} votre achat est confirmé. La formation est désormais accessible depuis votre espace.`,
    summary: [
      { label: "Formation", value: data.courseTitle },
      { label: "Montant payé", value: formatFcfa(data.amount) },
      { label: "Part créateur (80 %)", value: formatFcfa(data.creatorShare) },
      { label: "Part ADS (20 %)", value: formatFcfa(data.adsShare) },
    ],
    cta: { label: "Commencer la formation", url: data.courseUrl ?? "/formations" },
  };
  return finalize(
    `Votre formation est prête : ${data.courseTitle}`,
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

export interface CourseCreatorEmailData {
  creatorName?: string;
  courseTitle: string;
  amount: number;
  creatorShare: number;
  adsShare: number;
  buyerName?: string;
  courseUrl?: string;
}

/** C13b — Achat de formation (créateur) : vente + part 80 %. */
export function courseCreatorEmail(data: CourseCreatorEmailData): EmailTemplate {
  const summary: SummaryRow[] = [
    { label: "Formation", value: data.courseTitle },
    { label: "Montant payé par l'acheteur", value: formatFcfa(data.amount) },
    { label: "Part ADS (20 %)", value: formatFcfa(data.adsShare) },
  ];
  if (data.buyerName) {
    summary.push({ label: "Acheteur", value: data.buyerName });
  }
  const layout: EmailLayoutOptions = {
    badge: "Boutique",
    title: "Nouvelle vente de formation",
    intro: `Votre formation « ${data.courseTitle} » vient d'être achetée.`,
    amount: {
      label: "Votre part (80 %)",
      value: formatFcfa(data.creatorShare),
      tone: "success",
    },
    status: { label: "Crédité sur votre portefeuille", tone: "success" },
    summary,
    cta: { label: "Voir mes ventes", url: data.courseUrl ?? "/monetisation" },
  };
  return finalize(
    `Nouvelle vente de formation — ${formatFcfaSubject(data.creatorShare)}`,
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

export interface ShopStatusEmailData {
  ownerName?: string;
  shopName: string;
  status: "submitted" | "approved" | "refused";
  refusalReason?: string;
  ctaUrl?: string;
}

/** C14 — Boutique soumise / approuvée / refusée. */
export function shopStatusEmail(data: ShopStatusEmailData): EmailTemplate {
  const config = {
    submitted: {
      subject: `Boutique soumise : ${data.shopName}`,
      title: "Boutique soumise à validation",
      intro:
        "Votre boutique a bien été soumise à validation. L'examen prend généralement 24 à 48 heures.",
      status: { label: "En examen", tone: "warning" as Tone },
    },
    approved: {
      subject: `Boutique approuvée : ${data.shopName}`,
      title: "Boutique approuvée",
      intro:
        "Votre boutique a été approuvée. Elle est désormais visible publiquement et vous pouvez y publier vos produits.",
      status: { label: "Approuvée", tone: "success" as Tone },
    },
    refused: {
      subject: `Boutique refusée : ${data.shopName}`,
      title: "Boutique refusée",
      intro:
        "Votre boutique n'a pas été validée. Corrigez les points signalés puis soumettez-la à nouveau.",
      status: { label: "Refusée", tone: "danger" as Tone },
    },
  }[data.status];

  const layout: EmailLayoutOptions = {
    badge: "Boutique",
    title: config.title,
    intro: `${greeting(data.ownerName)} ${config.intro.charAt(0).toLowerCase()}${config.intro.slice(1)}`,
    status: config.status,
    summary: [{ label: "Boutique", value: data.shopName }],
    alertBar:
      data.status === "refused"
        ? {
            text: `Motif du refus : ${data.refusalReason ?? "non communiqué"}.`,
            tone: "danger",
          }
        : undefined,
    cta: { label: "Gérer ma boutique", url: data.ctaUrl ?? "/ma-boutique" },
  };
  return finalize(config.subject, renderEmailHtml(layout), renderEmailText(layout));
}

export interface IdentityVerificationEmailData {
  name?: string;
  status: "received" | "approved" | "refused";
  refusalReason?: string;
  ctaUrl?: string;
}

/** C15 — Vérification d'identité et badge : reçu, approuvé ou refusé. */
export function identityVerificationEmail(
  data: IdentityVerificationEmailData,
): EmailTemplate {
  const config = {
    received: {
      subject: "Vérification d'identité — documents reçus",
      title: "Documents reçus",
      intro:
        "Nous avons bien reçu vos documents d'identité. L'examen prend généralement 24 à 48 heures.",
      status: { label: "En examen", tone: "warning" as Tone },
      cta: { label: "Voir le statut", url: "/verification" },
    },
    approved: {
      subject: "Badge Vérifié activé",
      title: "Badge Vérifié activé",
      intro:
        "Votre identité a été vérifiée. Le badge Vérifié est désormais affiché sur votre profil et vos boutiques.",
      status: { label: "Approuvée", tone: "success" as Tone },
      cta: { label: "Voir mon profil", url: "/dashboard" },
    },
    refused: {
      subject: "Vérification d'identité refusée",
      title: "Vérification refusée",
      intro:
        "Votre demande de vérification d'identité n'a pas été validée. Vous pouvez renvoyer vos documents après correction.",
      status: { label: "Refusée", tone: "danger" as Tone },
      cta: { label: "Renvoyer mes documents", url: "/verification" },
    },
  }[data.status];

  const layout: EmailLayoutOptions = {
    badge: "Sécurité",
    title: config.title,
    intro: `${greeting(data.name)} ${config.intro.charAt(0).toLowerCase()}${config.intro.slice(1)}`,
    status: config.status,
    alertBar:
      data.status === "refused"
        ? {
            text: `Motif du refus : ${data.refusalReason ?? "non communiqué"}.`,
            tone: "danger",
          }
        : undefined,
    cta: data.ctaUrl
      ? { label: config.cta.label, url: data.ctaUrl }
      : config.cta,
  };
  return finalize(config.subject, renderEmailHtml(layout), renderEmailText(layout));
}

// ---------------------------------------------------------------------------
// D. Messages et engagement
// ---------------------------------------------------------------------------

export interface NewChatMessageEmailData {
  recipientName?: string;
  senderName: string;
  /** Aperçu court — sans information sensible, tronqué côté serveur. */
  preview: string;
  ctaUrl?: string;
}

/** D16 — Nouveau message dans le chat interne. */
export function newChatMessageEmail(
  data: NewChatMessageEmailData,
): EmailTemplate {
  const preview = data.preview.replace(/\s+/g, " ").trim().slice(0, 100);
  const layout: EmailLayoutOptions = {
    badge: "Compte",
    title: "Nouveau message",
    intro: "Vous avez reçu un nouveau message dans la messagerie ADS.",
    summary: [
      { label: "De", value: data.senderName },
      { label: "Aperçu", value: preview || "(message vide)" },
    ],
    cta: { label: "Répondre dans ADS", url: data.ctaUrl ?? "/connect" },
  };
  return finalize(
    `Nouveau message de ${data.senderName}`,
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

export type MotivationKind =
  | "publish_product"
  | "complete_profile"
  | "share_shop";

export interface MotivationEmailData {
  name?: string;
  kind: MotivationKind;
  ctaUrl?: string;
}

/**
 * D17 — Motivation et relance membre : ultra-court (titre + 2 phrases +
 * 1 bouton). Seul email à proposer le lien de désinscription.
 */
export function motivationEmail(data: MotivationEmailData): EmailTemplate {
  const config = {
    publish_product: {
      subject: "Publiez votre premier produit",
      title: "Votre premier produit peut être en ligne en 5 minutes",
      intro:
        "Publier sur ADS est rapide et gratuit. Commencez à vendre dès aujourd'hui.",
      cta: { label: "Publier un produit", url: "/produits" },
    },
    complete_profile: {
      subject: "Complétez votre profil",
      title: "Un profil complet inspire confiance",
      intro:
        "Les membres avec un profil complet vendent davantage. Ajoutez votre photo et vos informations.",
      cta: { label: "Compléter mon profil", url: "/parametres" },
    },
    share_shop: {
      subject: "Faites connaître votre boutique",
      title: "Partagez votre boutique autour de vous",
      intro:
        "Votre boutique dispose d'un lien public. Partagez-le sur WhatsApp pour trouver vos premiers clients.",
      cta: { label: "Partager ma boutique", url: "/ma-boutique" },
    },
  }[data.kind];

  const layout: EmailLayoutOptions = {
    badge: "Boutique",
    title: config.title,
    intro: `${greeting(data.name)} ${config.intro}`,
    cta: data.ctaUrl ? { label: config.cta.label, url: data.ctaUrl } : config.cta,
    unsubscribe: true,
  };
  return finalize(config.subject, renderEmailHtml(layout), renderEmailText(layout));
}

// ---------------------------------------------------------------------------
// E. Alertes et rapports admin (hors interface membre)
// ---------------------------------------------------------------------------

export type AdminAlertKind =
  | "admin_login"
  | "manual_balance"
  | "withdrawal_request"
  | "identity_verification"
  | "shop_validation"
  | "critical_report";

/** Libellés des types d'alerte — repris par les canaux WhatsApp / Telegram. */
export const ADMIN_ALERT_LABELS: Record<AdminAlertKind, string> = {
  admin_login: "Nouvelle connexion admin",
  manual_balance: "Ajustement manuel de solde",
  withdrawal_request: "Demande de retrait",
  identity_verification: "Demande de vérification d'identité",
  shop_validation: "Boutique soumise à validation",
  critical_report: "Signalement critique",
};

const ADMIN_ALERT_CONFIG: Record<
  AdminAlertKind,
  {
    ctaLabel: string;
    ctaUrl: string;
    alertBar?: { text: string; tone: Tone };
  }
> = {
  admin_login: {
    ctaLabel: "Sécuriser l'accès",
    ctaUrl: "/admin/settings",
    alertBar: {
      text: "Connexion à l'espace administration détectée. Si ce n'est pas vous, changez immédiatement votre mot de passe.",
      tone: "warning",
    },
  },
  manual_balance: {
    ctaLabel: "Vérifier le journal d'audit",
    ctaUrl: "/admin/audit",
    alertBar: {
      text: "Opération sensible : ajustement manuel de solde hors processus standard.",
      tone: "warning",
    },
  },
  withdrawal_request: {
    ctaLabel: "Contrôler la demande",
    ctaUrl: "/admin/withdrawals",
  },
  identity_verification: {
    ctaLabel: "Vérifier la pièce",
    ctaUrl: "/admin/verifications",
  },
  shop_validation: {
    ctaLabel: "Valider la boutique",
    ctaUrl: "/admin/validations",
  },
  critical_report: {
    ctaLabel: "Ouvrir le signalement",
    ctaUrl: "/admin/messages",
    alertBar: {
      text: "Priorité haute — signalement critique nécessitant un examen immédiat.",
      tone: "danger",
    },
  },
};

export interface AdminAlertEmailData {
  kind: AdminAlertKind;
  title: string;
  body: string;
  link?: string;
}

/** E18 — Les 6 alertes admin sur le design HTML commun. */
export function adminAlertEmail(data: AdminAlertEmailData): EmailTemplate {
  const config = ADMIN_ALERT_CONFIG[data.kind];
  const layout: EmailLayoutOptions = {
    badge: "Admin",
    title: data.title,
    intro: data.body,
    alertBar: config.alertBar,
    summary: [
      { label: "Type", value: ADMIN_ALERT_LABELS[data.kind] },
      { label: "Date et heure", value: formatDateTimeNiamey(Date.now()) },
    ],
    cta: {
      label: config.ctaLabel,
      url: data.link ?? config.ctaUrl,
    },
  };
  return finalize(
    `[ADS Admin] ${ADMIN_ALERT_LABELS[data.kind]} — ${data.title}`,
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

export interface DailyReportEmailData {
  /** Libellé de la date du rapport (ex. « dimanche 28 décembre 2026 »). */
  date: string;
  revenue: number;
  commissions: number;
  orders: number;
  pendingValidations: number;
  alerts: string[];
  ctaUrl?: string;
}

/** E19 — Rapport quotidien ADS (généré à 23h00, heure de Niamey). */
export function dailyReportEmail(data: DailyReportEmailData): EmailTemplate {
  const layout: EmailLayoutOptions = {
    badge: "Rapport",
    title: "Rapport quotidien",
    intro: `Synthèse de l'activité du ${data.date} (heure de Niamey).`,
    kpiGrid: [
      { label: "Chiffre d'affaires", value: formatFcfaBreakable(data.revenue), tone: "accent" },
      { label: "Commissions ADS", value: formatFcfaBreakable(data.commissions), tone: "success" },
      { label: "Commandes du jour", value: String(data.orders), tone: "neutral" },
      { label: "Validations en attente", value: String(data.pendingValidations), tone: "neutral" },
    ],
    alertsBox: { title: "Alertes prioritaires", items: data.alerts },
    cta: { label: "Ouvrir le tableau de bord admin", url: data.ctaUrl ?? "/admin" },
  };
  return finalize(
    `Rapport quotidien ADS — ${data.date}`,
    renderEmailHtml(layout),
    renderEmailText(layout),
  );
}

// ---------------------------------------------------------------------------
// Fonction d'envoi (service email configuré — jamais de clé côté client)
// ---------------------------------------------------------------------------

export interface ServerEmailMessage {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  from?: string;
  replyTo?: string;
}

/** Indique si le service email est configuré (RESEND_API_KEY présent). */
export function isEmailServiceConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

/**
 * Envoi d'un email via le service configuré (Resend). Retourne false sans
 * lever d'erreur si le service n'est pas configuré ou si l'envoi échoue :
 * l'appelant décide du repli (table admin_alerts, etc.).
 */
export async function sendServerEmail(
  message: ServerEmailMessage,
): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const to = Array.isArray(message.to) ? message.to : [message.to];
  if (to.length === 0) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: message.from ?? process.env.ALERT_EMAIL_FROM ?? "alerts@ads-niger.com",
        to,
        subject: message.subject,
        html: message.html,
        text: message.text,
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
