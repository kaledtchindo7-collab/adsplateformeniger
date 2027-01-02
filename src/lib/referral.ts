/**
 * Code parrain — nettoyage partagé entre le formulaire d'inscription,
 * la lecture du paramètre `?ref=` et les tests unitaires.
 *
 * Règles : trim + MAJUSCULES, valeur vide acceptée (champ facultatif),
 * aucune autre transformation (le format final est validé côté base par
 * `handle_new_user`, jamais côté client).
 */

/** Nettoie une saisie de code parrain (trim + MAJUSCULES). "" si vide. */
export function cleanReferralCode(raw: string | null | undefined): string {
  return (raw ?? "").trim().toUpperCase();
}

/** Lit et nettoie le paramètre `ref` d'une chaîne de requête (« ?ref=… »). */
export function referralFromSearch(search: string): string {
  try {
    return cleanReferralCode(new URLSearchParams(search).get("ref"));
  } catch {
    return "";
  }
}

/**
 * Onglet d'ouverture de /auth : un lien de parrainage (?ref=… présent)
 * ouvre directement « Créer un compte » au lieu de « Connexion ».
 */
export function initialAuthView(referral: string): "login" | "signup" {
  return referral ? "signup" : "login";
}
