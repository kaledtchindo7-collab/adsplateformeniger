export function belongsToShop(product: { boutique_id: string | null; seller_id: string | null }, shop: { id: string; owner_id: string | null }) {
  return !!shop.owner_id && product.boutique_id === shop.id && product.seller_id === shop.owner_id;
}
export function whatsappNumber(input: string | null) {
  const value = (input ?? '').replace(/[\s()+-]/g, '');
  return /^[1-9]\d{7,14}$/.test(value) ? value : null;
}
export function productWhatsApp(phone: string | null, title: string, price: number, url: string, city = '') {
  const number = whatsappNumber(phone);
  if (!number) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(`Bonjour, je souhaite commander « ${title} » (${price.toLocaleString('fr-FR')} FCFA).${city ? ` Ville de la boutique : ${city}.` : ''} Ma ville de livraison : …\n${url}`)}`;
}
