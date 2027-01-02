/**
 * Quota de l'assistant IA — partagé par le serveur (application stricte,
 * comptage en base) et l'interface (compteur restant). 10 questions et
 * 10 réponses maximum par membre.
 */
export const ASSISTANT_MAX_QUESTIONS = 10;
export const ASSISTANT_SUPPORT_PHONE = "+227 87 37 97 15";
export const ASSISTANT_SUPPORT_URL = "https://wa.me/22787379715";

/** Questions restantes après `used` questions persistées (jamais négatif). */
export function remainingQuestions(used: number): number {
  if (!Number.isFinite(used) || used <= 0) return ASSISTANT_MAX_QUESTIONS;
  return Math.max(0, ASSISTANT_MAX_QUESTIONS - Math.floor(used));
}

/** Message d'interface : compteur restant ou invitation au support ADS. */
export function quotaMessage(remaining: number): string {
  return remaining > 0
    ? `${remaining} / ${ASSISTANT_MAX_QUESTIONS} questions restantes`
    : `Vous avez utilisé vos ${ASSISTANT_MAX_QUESTIONS} questions. Contactez le support ADS sur WhatsApp : ${ASSISTANT_SUPPORT_PHONE}.`;
}

/** Message renvoyé par le serveur au-delà du quota (refus côté base). */
export const QUOTA_EXCEEDED_MESSAGE = `Vous avez atteint vos ${ASSISTANT_MAX_QUESTIONS} questions. Contactez le support ADS sur WhatsApp : ${ASSISTANT_SUPPORT_PHONE}.`;
