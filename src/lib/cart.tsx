import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

export type CartProductType = "physical" | "digital";

/** Ligne du panier : prix/titre/fournis par la base, jamais modifiables par le client. */
export interface CartItem {
  id: string;
  title: string;
  price: number;
  image_url?: string | null;
  /** Quantité choisie (minimum 1, plafonnée au stock). */
  quantity: number;
  /** Stock du vendeur. NULL = illimité (ex. produit numérique sans limite). 0 = rupture. */
  stock_qty?: number | null;
  product_type: CartProductType;
  shop_id?: string | null;
  seller_id: string;
  shop_name?: string | null;
}

/* ---------------------------------------------------------------------------
 * Frais de livraison (produits physiques uniquement, 1 fois par vendeur).
 * ------------------------------------------------------------------------- */
export const DELIVERY_FEE_NIAMEY = 1000;
export const DELIVERY_FEE_REGIONS = 2500;

export type DeliveryZone = "niamey" | "regions";

export function deliveryFeeForZone(zone: DeliveryZone): number {
  return zone === "niamey" ? DELIVERY_FEE_NIAMEY : DELIVERY_FEE_REGIONS;
}

/** Zone de livraison déduite de la ville choisie. */
export function deliveryZoneForCity(city: string): DeliveryZone {
  return city.trim().toLowerCase() === "niamey" ? "niamey" : "regions";
}

/* ---------------------------------------------------------------------------
 * Règles de quantité : min 1, plafond stock, numérique limité à 1.
 * ------------------------------------------------------------------------- */
export function maxQtyFor(item: Pick<CartItem, "product_type" | "stock_qty">): number {
  if (item.product_type === "digital") return 1;
  return item.stock_qty == null ? 99 : Math.max(0, item.stock_qty);
}

/** Nettoie et borne une quantité (entier, min 1, plafond stock / 1 pour du numérique). */
export function clampQuantity(item: Pick<CartItem, "product_type" | "stock_qty">, qty: number): number {
  if (!Number.isFinite(qty)) return 1;
  return Math.min(maxQtyFor(item), Math.max(1, Math.floor(qty)));
}

/** Rupture : stock renseigné à 0. */
export function isSoldOut(item: Pick<CartItem, "stock_qty">): boolean {
  return item.stock_qty != null && item.stock_qty <= 0;
}

/* ---------------------------------------------------------------------------
 * Totaux (calculs purs, partagés avec les tests unitaires).
 * ------------------------------------------------------------------------- */
/** Nombre total d'articles = SOMME des quantités (pas le nombre de lignes). */
export function cartCount(items: CartItem[]): number {
  return items.reduce((sum, i) => sum + (i.quantity || 0), 0);
}

/** Sous-total des articles (hors frais de livraison). */
export function cartSubtotal(items: CartItem[]): number {
  return items.reduce((sum, i) => sum + Number(i.price || 0) * (i.quantity || 0), 0);
}

export interface CartSellerGroup {
  sellerId: string;
  shopId: string | null;
  shopName: string | null;
  items: CartItem[];
  subtotal: number;
  hasPhysical: boolean;
  /** Frais de livraison facturés à CE vendeur : 1 fois si produits physiques, 0 si numérique uniquement. */
  deliveryFee: number;
}

/**
 * Regroupe les lignes par vendeur/boutique pour les frais de livraison :
 * 1 000 FCFA à Niamey, 2 500 FCFA autres régions — facturés UNE seule fois
 * par vendeur qui vend au moins un produit physique. 0 FCFA pour le digital.
 */
export function groupBySeller(items: CartItem[], zone: DeliveryZone): CartSellerGroup[] {
  const zoneFee = deliveryFeeForZone(zone);
  const map = new Map<string, CartSellerGroup>();
  for (const item of items) {
    let group = map.get(item.seller_id);
    if (!group) {
      group = {
        sellerId: item.seller_id,
        shopId: item.shop_id ?? null,
        shopName: item.shop_name ?? null,
        items: [],
        subtotal: 0,
        hasPhysical: false,
        deliveryFee: 0,
      };
      map.set(item.seller_id, group);
    }
    group.items.push(item);
    group.subtotal += Number(item.price || 0) * (item.quantity || 0);
    group.hasPhysical = group.hasPhysical || item.product_type === "physical";
    group.shopId = group.shopId ?? item.shop_id ?? null;
    group.shopName = group.shopName ?? item.shop_name ?? null;
  }
  const groups = [...map.values()];
  for (const group of groups) group.deliveryFee = group.hasPhysical ? zoneFee : 0;
  return groups;
}

/** Frais de livraison totaux du panier (1 fois par vendeur physique). */
export function cartDeliveryTotal(items: CartItem[], zone: DeliveryZone): number {
  return groupBySeller(items, zone).reduce((sum, g) => sum + g.deliveryFee, 0);
}

/** Total général : sous-total articles + frais de livraison. */
export function cartTotal(items: CartItem[], zone: DeliveryZone): number {
  return cartSubtotal(items) + cartDeliveryTotal(items, zone);
}

/* ---------------------------------------------------------------------------
 * Panier léger côté client (localStorage). Aucune donnée de paiement n'y est
 * stockée : les prix, stocks et vendeurs sont TOUJOURS revérifiés côté serveur
 * (products_publics à l'ouverture du panier, RPC checkout_cart à la commande).
 * ------------------------------------------------------------------------- */
interface CartContextValue {
  items: CartItem[];
  /** SOMME des quantités (badge du panier). */
  count: number;
  /** Sous-total des articles, hors frais de livraison. */
  total: number;
  add: (item: CartItem) => boolean;
  remove: (id: string) => void;
  clear: () => void;
  updateQty: (id: string, qty: number) => void;
  getItemQty: (id: string) => number;
  increment: (id: string) => void;
  decrement: (id: string) => void;
  /** Remplace une ligne par sa version fraîche (prix/stock revérifiés en base). */
  updateItem: (item: CartItem) => void;
}

const CartContext = createContext<CartContextValue | null>(null);
const STORAGE_KEY = "ads_cart_v2";
const CART_MAX_LINES = 50;

function normalize(raw: CartItem): CartItem | null {
  if (!raw || typeof raw.id !== "string" || !raw.id) return null;
  const item: CartItem = {
    id: raw.id,
    title: typeof raw.title === "string" ? raw.title : "Produit",
    price: Number.isFinite(Number(raw.price)) ? Number(raw.price) : 0,
    image_url: raw.image_url ?? null,
    quantity: 1,
    stock_qty: raw.stock_qty == null ? null : Number(raw.stock_qty),
    product_type: raw.product_type === "physical" ? "physical" : "digital",
    shop_id: raw.shop_id ?? null,
    seller_id: typeof raw.seller_id === "string" ? raw.seller_id : "",
    shop_name: raw.shop_name ?? null,
  };
  if (!item.seller_id) return null;
  if (isSoldOut(item)) return null;
  item.quantity = clampQuantity(item, Number(raw.quantity) || 1);
  return item;
}

function readStored(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as CartItem[]) : [];
    if (!Array.isArray(parsed)) return [];
    const items: CartItem[] = [];
    for (const entry of parsed) {
      const item = normalize(entry);
      if (item && !items.some((i) => i.id === item.id)) items.push(item);
    }
    return items.slice(0, CART_MAX_LINES);
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  // Lecture différée au montage : pas d'écart d'hydratation entre le rendu
  // serveur (panier vide) et le premier rendu client.
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setItems(readStored());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // stockage plein ou navigation privée : le panier reste en mémoire
    }
  }, [items, hydrated]);

  const value = useMemo<CartContextValue>(() => {
    function patch(id: string, updater: (item: CartItem) => CartItem | null) {
      setItems((prev) => {
        const next: CartItem[] = [];
        for (const item of prev) {
          if (item.id !== id) {
            next.push(item);
            continue;
          }
          const updated = updater(item);
          if (updated) next.push(updated);
        }
        return next;
      });
    }

    return {
      items,
      count: cartCount(items),
      total: cartSubtotal(items),
      add: (item) => {
        const clean = normalize({ ...item, quantity: item.quantity || 1 });
        if (!clean || isSoldOut(clean)) return false;
        let changed = false;
        setItems((prev) => {
          const existing = prev.find((i) => i.id === clean.id);
          if (!existing) {
            if (prev.length >= CART_MAX_LINES) return prev;
            changed = true;
            return [...prev, clean];
          }
          const cap = maxQtyFor(existing);
          if (existing.quantity >= cap) return prev;
          changed = true;
          return prev.map((i) =>
            i.id === clean.id
              ? { ...existing, quantity: Math.min(cap, existing.quantity + 1) }
              : i,
          );
        });
        return changed;
      },
      remove: (id) => setItems((prev) => prev.filter((i) => i.id !== id)),
      clear: () => setItems([]),
      updateQty: (id, qty) =>
        patch(id, (item) => {
          const clean = clampQuantity(item, qty);
          return isSoldOut(item) ? null : { ...item, quantity: clean };
        }),
      getItemQty: (id) => items.find((i) => i.id === id)?.quantity ?? 0,
      increment: (id) =>
        patch(id, (item) => {
          const cap = maxQtyFor(item);
          return { ...item, quantity: Math.min(cap, item.quantity + 1) };
        }),
      decrement: (id) =>
        patch(id, (item) =>
          item.quantity <= 1 ? null : { ...item, quantity: item.quantity - 1 },
        ),
      updateItem: (fresh) => {
        const clean = normalize(fresh);
        if (!clean) return;
        setItems((prev) =>
          prev.map((i) =>
            i.id === clean.id
              ? { ...clean, quantity: clampQuantity(clean, i.quantity) }
              : i,
          ),
        );
      },
    };
  }, [items]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart doit être utilisé dans un CartProvider");
  return ctx;
}
