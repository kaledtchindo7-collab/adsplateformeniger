import { test, expect } from 'bun:test';
import { belongsToShop, whatsappNumber, productWhatsApp } from './shop-policy';
test('une boutique ne montre que les produits de son propriétaire', () => {
  const shop = { id: 'shop-a', owner_id: 'seller-a' };
  expect(belongsToShop({ boutique_id: 'shop-a', seller_id: 'seller-a' }, shop)).toBe(true);
  expect(belongsToShop({ boutique_id: 'shop-a', seller_id: 'seller-b' }, shop)).toBe(false);
  expect(belongsToShop({ boutique_id: 'shop-b', seller_id: 'seller-a' }, shop)).toBe(false);
});
test('le contact WhatsApp reste celui fourni par le vendeur', () => {
  expect(whatsappNumber('+227 87 37 97 15')).toBe('22787379715');
  expect(productWhatsApp(null, 'Livre', 2000, 'https://example.com')).toBe(null);
  expect(productWhatsApp('+22787379715', 'Livre', 2000, 'https://example.com')?.startsWith('https://wa.me/22787379715?text=')).toBe(true);
});
