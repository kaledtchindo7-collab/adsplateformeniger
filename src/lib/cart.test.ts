import { describe, expect, it } from "vitest";
import {
  cartCount,
  cartSubtotal,
  cartTotal,
  cartDeliveryTotal,
  clampQuantity,
  deliveryFeeForZone,
  deliveryZoneForCity,
  groupBySeller,
  isSoldOut,
  maxQtyFor,
  type CartItem,
} from "./cart";

function item(overrides: Partial<CartItem> = {}): CartItem {
  return {
    id: `p-${Math.random().toString(36).slice(2, 8)}`,
    title: "Produit",
    price: 2000,
    quantity: 1,
    stock_qty: null,
    product_type: "physical",
    seller_id: "seller-1",
    shop_id: "shop-1",
    shop_name: "Boutique 1",
    ...overrides,
  };
}

describe("panier — quantités", () => {
  it("compte la SOMME des quantités, pas le nombre de lignes", () => {
    expect(
      cartCount([item({ quantity: 3 }), item({ quantity: 2, seller_id: "s2" })]),
    ).toBe(5);
  });

  it("borne la quantité : minimum 1, plafond stock", () => {
    expect(clampQuantity({ product_type: "physical", stock_qty: 5 }, 9)).toBe(5);
    expect(clampQuantity({ product_type: "physical", stock_qty: 5 }, 0)).toBe(1);
    expect(clampQuantity({ product_type: "physical", stock_qty: 5 }, 2.9)).toBe(2);
  });

  it("stock NULL = quantité illimitée (jusqu'à 99)", () => {
    expect(maxQtyFor({ product_type: "physical", stock_qty: null })).toBe(99);
    expect(maxQtyFor({ product_type: "physical", stock_qty: 7 })).toBe(7);
  });

  it("produit numérique : limité à 1 exemplaire", () => {
    expect(maxQtyFor({ product_type: "digital", stock_qty: null })).toBe(1);
    expect(clampQuantity({ product_type: "digital", stock_qty: null }, 5)).toBe(1);
  });

  it("stock 0 = rupture", () => {
    expect(isSoldOut({ stock_qty: 0 })).toBe(true);
    expect(isSoldOut({ stock_qty: null })).toBe(false);
    expect(isSoldOut({ stock_qty: 3 })).toBe(false);
  });
});

describe("panier — frais de livraison par vendeur", () => {
  it("Niamey 1 000 FCFA, autres régions 2 500 FCFA", () => {
    expect(deliveryFeeForZone("niamey")).toBe(1000);
    expect(deliveryFeeForZone("regions")).toBe(2500);
    expect(deliveryZoneForCity("Niamey")).toBe("niamey");
    expect(deliveryZoneForCity("zinder")).toBe("regions");
  });

  it("facture les frais UNE seule fois par vendeur physique", () => {
    const items = [
      item({ seller_id: "a", shop_id: "shop-a", product_type: "physical", quantity: 2 }),
      item({ seller_id: "a", shop_id: "shop-a", product_type: "physical", quantity: 1 }),
      item({ seller_id: "b", shop_id: "shop-b", product_type: "physical", quantity: 1 }),
    ];
    const groups = groupBySeller(items, "niamey");
    expect(groups).toHaveLength(2);
    expect(groups.find((g) => g.sellerId === "a")?.deliveryFee).toBe(1000);
    expect(groups.find((g) => g.sellerId === "b")?.deliveryFee).toBe(1000);
    expect(cartDeliveryTotal(items, "niamey")).toBe(2000);
  });

  it("produits numériques : 0 FCFA de livraison", () => {
    const items = [item({ product_type: "digital" })];
    expect(groupBySeller(items, "niamey")[0].deliveryFee).toBe(0);
    expect(cartDeliveryTotal(items, "regions")).toBe(0);
  });

  it("vendeur mixte (physique + numérique) : frais une seule fois", () => {
    const items = [
      item({ seller_id: "a", product_type: "physical" }),
      item({ seller_id: "a", product_type: "digital" }),
    ];
    const groups = groupBySeller(items, "regions");
    expect(groups).toHaveLength(1);
    expect(groups[0].deliveryFee).toBe(2500);
    expect(groups[0].hasPhysical).toBe(true);
  });

  it("total général = sous-total articles + frais de livraison", () => {
    const items = [
      item({ seller_id: "a", product_type: "physical", price: 5000, quantity: 2 }), // 10 000
      item({ seller_id: "b", product_type: "digital", price: 3000, quantity: 1 }), // 3 000
    ];
    expect(cartSubtotal(items)).toBe(13000);
    expect(cartDeliveryTotal(items, "niamey")).toBe(1000); // vendeur a seulement
    expect(cartTotal(items, "niamey")).toBe(14000);
    expect(cartTotal(items, "regions")).toBe(15500);
  });

  it("regroupe par vendeur en conservant la boutique", () => {
    const items = [
      item({ seller_id: "a", shop_id: "shop-a", shop_name: "Boutique A" }),
      item({ seller_id: "a", shop_id: "shop-a", shop_name: "Boutique A" }),
      item({ seller_id: "b", shop_id: null, shop_name: null }),
    ];
    const groups = groupBySeller(items, "niamey");
    expect(groups).toHaveLength(2);
    expect(groups[0].items).toHaveLength(2);
    expect(groups[0].shopName).toBe("Boutique A");
    expect(groups[1].shopName).toBeNull();
  });
});
