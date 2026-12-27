import process from "node:process";

/**
 * Notifications Telegram pour l'administration d'ADS Plateforme Niger.
 *
 * Sortie « meilleure effort » : ce module ne lève JAMAIS d'exception et ne
 * bloque JAMAIS le flux principal (paiements, alertes, soumissions). Si les
 * variables ne sont pas configurées ou si l'API Telegram est indisponible,
 * l'envoi est simplement ignoré.
 *
 * Variables d'environnement requises (serveur uniquement — ne jamais exposer
 * au navigateur, ne jamais committer dans le dépôt) :
 *   - TELEGRAM_BOT_TOKEN : token du bot fourni par @BotFather
 *   - TELEGRAM_CHAT_ID   : identifiant du chat admin destinataire
 *
 * Sur Vercel : Settings → Environment Variables → ajouter les deux valeurs
 * (Production + Preview), puis Redeploy.
 */

const TELEGRAM_API_BASE = "https://api.telegram.org";
const MAX_MESSAGE_LENGTH = 4000;
const TIMEOUT_MS = 5000;

export function isTelegramConfigured(): boolean {
  return Boolean(
    (process.env.TELEGRAM_BOT_TOKEN ?? "").trim() &&
      (process.env.TELEGRAM_CHAT_ID ?? "").trim(),
  );
}

/**
 * Envoie un message texte au chat admin.
 * - Variables absentes  -> false (silencieux, sans erreur)
 * - Erreur réseau / API -> false + avertissement console
 */
export async function sendTelegramNotification(text: string): Promise<boolean> {
  const token = (process.env.TELEGRAM_BOT_TOKEN ?? "").trim();
  const chatId = (process.env.TELEGRAM_CHAT_ID ?? "").trim();
  if (!token || !chatId) return false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${TELEGRAM_API_BASE}/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: text.slice(0, MAX_MESSAGE_LENGTH),
        disable_web_page_preview: true,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      console.warn(`[telegram] envoi refusé (${res.status})`);
      return false;
    }
    return true;
  } catch (e) {
    console.warn("[telegram] envoi impossible:", e instanceof Error ? e.message : e);
    return false;
  } finally {
    clearTimeout(timer);
  }
}
