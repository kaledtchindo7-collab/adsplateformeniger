import { SITE_URL } from '@/lib/site';

const COUNTRY_CODE = '227'; // Niger

export function belongsToShop(product: { boutique_id: string | null; seller_id: string | null }, shop: { id: string; owner_id: string | null }) {
  return !!shop.owner_id && product.boutique_id === shop.id && product.seller_id === shop.owner_id;
}

/** Renvoie le numéro au format international sans « + » (ex. 22787379715), ou null s'il est invalide. */
export function whatsappNumber(input: string | null) {
  let value = (input ?? '').replace(/[\s().+-]/g, '');
  if (value.startsWith('00')) value = value.slice(2);        // 00227… -> 227…
  if (/^\d{8}$/.test(value)) value = COUNTRY_CODE + value;   // numéro local à 8 chiffres -> on ajoute 227
  return /^[1-9]\d{7,14}$/.test(value) ? value : null;
}

/** Accepte une adresse complète ou un chemin (« /produits/abc ») et renvoie toujours une adresse complète. */
function absoluteUrl(url: string) {
  if (/^https?:\/\//i.test(url)) return url;
  return `${SITE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function productWhatsApp(phone: string | null, title: string, price: number, url: string, city = '') {
  const number = whatsappNumber(phone);
  if (!number) return null;
  const message =
    `Bonjour, je souhaite commander « ${title} » (${price.toLocaleString('fr-FR')} FCFA).` +
    `${city ? ` Ville de la boutique : ${city}.` : ''}` +
    ` Ma ville de livraison : …\n\nLien du produit :\n${absoluteUrl(url)}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
