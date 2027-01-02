/**
 * Normalisation E.164 du numéro de téléphone — côté client (inscription).
 * Doit rester strictement identique à public.normalize_phone (migration 0025)
 * pour que l'unicité en base et le contrôle d'affichage coïncident.
 *
 * Règles : indicatif + chiffres uniquement (aucun espace, tiret ni point),
 * format final +227XXXXXXXX. Un numéro local nigérien à 8 chiffres reçoit
 * l'indicatif +227 ; un préfixe 00 est converti en +.
 */
export function normalizePhoneE164(raw: string, defaultDial = "227"): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  const hasPlus = trimmed.startsWith("+");
  const intl00 = digits.startsWith("00") && !hasPlus;
  let d = intl00 ? digits.slice(2) : digits;
  if (!hasPlus && !intl00) {
    // Numéro national sans indicatif : 8 chiffres (éventuellement précédés
    // d'un 0 de départ) → indicatif Niger.
    const local = d.replace(/^0+/, "");
    if (local.length === 8) d = `${defaultDial}${local}`;
  }
  const e164 = `+${d}`;
  return /^\+[1-9]\d{7,14}$/.test(e164) ? e164 : null;
}
