import { test, expect } from 'vitest';
import { belongsToShop, whatsappNumber } from './shop-policy';

test('une boutique ne montre que les produits de son propriétaire', () => {
  const shop = { id: 'shop-a', owner_id: 'seller-a' };
  expect(belongsToShop({ boutique_id: 'shop-a', seller_id: 'seller-a' }, shop)).toBe(true);
  expect(belongsToShop({ boutique_id: 'shop-a', seller_id: 'seller-b' }, shop)).toBe(false);
  expect(belongsToShop({ boutique_id: 'shop-b', seller_id: 'seller-a' }, shop)).toBe(false);
});

test('une boutique sans propriétaire ne montre aucun produit', () => {
  expect(belongsToShop({ boutique_id: 'shop-a', seller_id: null }, { id: 'shop-a', owner_id: null })).toBe(false);
});

test('le contact WhatsApp reste celui fourni par le vendeur (réservé à sa boutique)', () => {
  expect(whatsappNumber('+227 87 37 97 15')).toBe('22787379715');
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
