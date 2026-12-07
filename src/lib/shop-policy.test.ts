import { test, expect } from 'vitest';
import { belongsToShop, whatsappNumber, productWhatsApp } from './shop-policy';

test('une boutique ne montre que les produits de son propriétaire', () => {
  const shop = { id: 'shop-a', owner_id: 'seller-a' };
  expect(belongsToShop({ boutique_id: 'shop-a', seller_id: 'seller-a' }, shop)).toBe(true);
  expect(belongsToShop({ boutique_id: 'shop-a', seller_id: 'seller-b' }, shop)).toBe(false);
  expect(belongsToShop({ boutique_id: 'shop-b', seller_id: 'seller-a' }, shop)).toBe(false);
});

test('une boutique sans propriétaire ne montre aucun produit', () => {
  expect(belongsToShop({ boutique_id: 'shop-a', seller_id: null }, { id: 'shop-a', owner_id: null })).toBe(false);
});

test('le contact WhatsApp reste celui fourni par le vendeur', () => {
  expect(whatsappNumber('+227 87 37 97 15')).toBe('22787379715');
  expect(productWhatsApp(null, 'Livre', 2000, 'https://example.com')).toBe(null);
  expect(productWhatsApp('+22787379715', 'Livre', 2000, 'https://example.com')?.startsWith('https://wa.me/22787379715?text=')).toBe(true);
});

test('un numéro local à 8 chiffres reçoit l’indicatif 227', () => {
  expect(whatsappNumber('87 37 97 15')).toBe('22787379715');
});

test('le préfixe 00 est accepté', () => {
  expect(whatsappNumber('00227 87379715')).toBe('22787379715');
});

test('les numéros invalides sont refusés', () => {
  expect(whatsappNumber('abc')).toBe(null);
  expect(whatsappNumber('123')).toBe(null);
  expect(whatsappNumber(null)).toBe(null);
});

test('le message WhatsApp contient toujours un lien complet vers le produit', () => {
  const link = productWhatsApp('87379715', 'Sac', 6000, '/produits/abc', 'Niamey');
  const message = decodeURIComponent(link ?? '');
  expect(message).toContain('https://');
  expect(message).toContain('/produits/abc');
  expect(message).toContain('Niamey');
});

test('une adresse déjà complète n’est pas modifiée', () => {
  const link = productWhatsApp('87379715', 'Livre', 2000, 'https://example.com/produits/xyz');
  expect(decodeURIComponent(link ?? '')).toContain('https://example.com/produits/xyz');
});
