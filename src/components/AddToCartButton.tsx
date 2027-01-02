import { useState } from "react";
import { Loader2, Minus, Plus, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { useCart, maxQtyFor } from "@/lib/cart";
import type { CartItem, CartProductType } from "@/lib/cart";

/**
 * Contrôle panier intelligent pour chaque surface produit (carte du catalogue,
 * fiche produit, boutique) :
 * - absent du panier → bouton « Ajouter au panier » avec spinner rapide ;
 * - déjà au panier → sélecteur compact − / quantité / + et badge « N au panier » ;
 * - numérique → limité à 1 (« Déjà au panier ») ;
 * - stock 0 → bouton désactivé « Rupture ».
 */

export interface AddToCartProduct {
  id: string;
  title: string;
  price: number;
  image_url?: string | null;
  product_type?: string | null;
  stock_qty?: number | null;
  seller_id: string;
  shop_id?: string | null;
  shop_name?: string | null;
}

export function AddToCartButton({
  product,
  className = "",
  full = false,
}: {
  product: AddToCartProduct;
  className?: string;
  /** true : version large pour la fiche produit (h-11). */
  full?: boolean;
}) {
  const cart = useCart();
  const [busy, setBusy] = useState(false);
  const qty = cart.getItemQty(product.id);
  const digital = product.product_type !== "physical";
  const soldOut = product.stock_qty != null && product.stock_qty <= 0;
  const cap = maxQtyFor({
    product_type: (digital ? "digital" : "physical") as CartProductType,
    stock_qty: product.stock_qty ?? null,
  });

  function toCartItem(): CartItem {
    return {
      id: product.id,
      title: product.title,
      price: Number(product.price),
      image_url: product.image_url ?? null,
      quantity: 1,
      stock_qty: product.stock_qty ?? null,
      product_type: digital ? "digital" : "physical",
      shop_id: product.shop_id ?? null,
      seller_id: product.seller_id,
      shop_name: product.shop_name ?? null,
    };
  }

  function add() {
    if (busy) return;
    setBusy(true);
    const ok = cart.add(toCartItem());
    if (ok) toast.success("Ajouté au panier", { duration: 1600 });
    else if (digital) toast.info("Ce produit numérique est déjà dans votre panier", { duration: 1600 });
    else toast.info("Stock maximum atteint pour ce produit", { duration: 1600 });
    // Spinner rapide : retour visuel de l'ajout, même si l'écriture est locale.
    window.setTimeout(() => setBusy(false), 350);
  }

  const base = full ? "h-11 text-sm" : "h-9 text-xs";

  if (soldOut) {
    return (
      <button
        type="button"
        disabled
        aria-label={`${product.title} : rupture de stock`}
        className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-muted/40 px-3 font-bold text-muted-foreground ${base} ${className}`}
      >
        <ShoppingCart className="h-4 w-4 opacity-60" />
        Rupture
      </button>
    );
  }

  if (qty === 0) {
    return (
      <button
        type="button"
        onClick={add}
        disabled={busy}
        aria-label={`Ajouter ${product.title} au panier`}
        className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-3 font-bold text-primary-foreground transition hover:bg-primary/90 active:scale-95 disabled:opacity-60 ${base} ${className}`}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingCart className="h-4 w-4" />}
        Ajouter au panier
      </button>
    );
  }

  // Déjà dans le panier : sélecteur compact − / quantité / + et badge discret.
  return (
    <div className={`flex w-full items-center justify-between gap-2 ${className}`}>
      <div className="inline-flex items-center overflow-hidden rounded-lg border border-border">
        <button
          type="button"
          onClick={() => cart.decrement(product.id)}
          aria-label="Retirer un exemplaire du panier"
          className={`grid w-9 place-items-center text-muted-foreground transition hover:bg-accent hover:text-foreground ${full ? "h-11" : "h-9"}`}
        >
          <Minus className="h-4 w-4" />
        </button>
        <span
          aria-live="polite"
          className={`grid min-w-9 place-items-center border-x border-border bg-background px-1 font-bold tabular-nums text-foreground ${full ? "h-11" : "h-9"}`}
        >
          {qty}
        </span>
        <button
          type="button"
          onClick={() => cart.increment(product.id)}
          disabled={qty >= cap}
          aria-label="Ajouter un exemplaire au panier"
          className={`grid w-9 place-items-center text-muted-foreground transition hover:bg-accent hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent ${full ? "h-11" : "h-9"}`}
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
      <span className="inline-flex shrink-0 items-center rounded-full bg-success/15 px-2.5 py-1 text-[11px] font-bold text-success">
        {digital && qty >= 1 ? "Déjà au panier" : `${qty} au panier`}
      </span>
    </div>
  );
}
