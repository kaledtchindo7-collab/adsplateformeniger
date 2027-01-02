const COUNTRY_CODE = '227'; // Niger

export function belongsToShop(product: { boutique_id: string | null; seller_id: string | null }, shop: { id: string; owner_id: string | null }) {
  return !!shop.owner_id && product.boutique_id === shop.id && product.seller_id === shop.owner_id;
}

/**
 * Valide un numéro WhatsApp saisi par le vendeur pour SA boutique.
 * Renvoie le numéro au format international sans « + » (ex. 22787379715),
 * ou null s'il est invalide. Ce numéro n'est plus exposé publiquement :
 * les clients passent par la messagerie interne ADS.
 */
export function whatsappNumber(input: string | null) {
  let value = (input ?? '').replace(/[\s().+-]/g, '');
  if (value.startsWith('00')) value = value.slice(2);        // 00227… -> 227…
  if (/^\d{8}$/.test(value)) value = COUNTRY_CODE + value;   // numéro local à 8 chiffres -> on ajoute 227
  return /^[1-9]\d{7,14}$/.test(value) ? value : null;
}
