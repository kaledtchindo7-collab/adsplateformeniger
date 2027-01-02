import { Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  Package,
  MapPin,
  Store,
  ArrowRight,
  Shirt,
  Smartphone,
  UtensilsCrossed,
  Home as HomeIcon,
  BookOpen,
  Briefcase,
  Hammer,
  type LucideIcon,
} from "lucide-react";
import type { getPublicCatalog } from "@/lib/shops.functions";
import { ChatButton } from "@/components/ChatButton";
import { AddToCartButton } from "@/components/AddToCartButton";

type Catalog = Awaited<ReturnType<typeof getPublicCatalog>>;
export type CatalogProduct = Catalog["products"][number];
export type CatalogShop = Catalog["shops"][number];

/** Icône neutre par catégorie, affichée quand l'image manque ou échoue. */
const CATEGORY_ICONS: Record<string, LucideIcon> = {
  "Mode & Beauté": Shirt,
  "Téléphones & Électronique": Smartphone,
  Alimentation: UtensilsCrossed,
  Maison: HomeIcon,
  "Formations & E-books": BookOpen,
  Services: Briefcase,
  Artisanat: Hammer,
  Autre: Package,
};

export function categoryIcon(category?: string | null): LucideIcon {
  return (category && CATEGORY_ICONS[category]) || Package;
}

export function ProductTile({ product: p, shop }: { product: CatalogProduct; shop?: CatalogShop }) {
  const [imageState, setImageState] = useState<"loading" | "ok" | "error">(
    p.image_url ? "loading" : "error",
  );
  if (!p.id) return null;
  const isDigital = p.product_type !== "physical";
  const Icon = categoryIcon(p.category);

  return (
    <article className="group relative flex h-full min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-muted-foreground/60">
      <Link
        to="/produits/$id"
        params={{ id: p.id }}
        className="flex h-full min-w-0 flex-col"
        aria-label={p.title ?? "Voir le produit"}
      >
        <div className="relative aspect-square overflow-hidden bg-muted">
          {imageState === "loading" && (
            <div
              className="absolute inset-0 animate-pulse bg-muted-foreground/10"
              aria-hidden="true"
            />
          )}
          {imageState === "error" && (
            <div className="grid h-full w-full place-items-center bg-accent" aria-hidden="true">
              <Icon className="h-12 w-12 text-muted-foreground/50" />
            </div>
          )}
          {p.image_url && imageState !== "error" && (
            <img
              src={p.image_url}
              alt={p.title ?? "Produit"}
              loading="lazy"
              decoding="async"
              onLoad={() => setImageState("ok")}
              onError={() => setImageState("error")}
              className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${imageState === "loading" ? "opacity-0" : "opacity-100"}`}
            />
          )}
          {isDigital && (
            <span className="absolute left-2 top-2 rounded bg-background/90 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              Numérique
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1.5 p-2.5 sm:p-3">
          <h3 className="line-clamp-2 min-h-10 break-words text-sm font-medium leading-5 text-foreground">
            {p.title}
          </h3>
          <p className="font-display text-base font-bold leading-6 text-primary sm:text-lg">
            {Number(p.price).toLocaleString("fr-FR")}{" "}
            <span className="text-xs font-semibold">FCFA</span>
          </p>
          {shop && (
            <p className="flex min-w-0 items-center gap-1 pb-0.5 text-[11px] leading-4 text-muted-foreground">
              <Store className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {shop.name}
                {shop.city ? ` · ${shop.city}` : ""}
              </span>
            </p>
          )}
        </div>
      </Link>
      {/* Panier intelligent + chat interne ADS sur chaque carte produit */}
      <div className="flex items-center gap-1.5 p-2.5 pt-0 sm:p-3 sm:pt-0">
        <AddToCartButton
          className="min-w-0 flex-1"
          product={{
            id: p.id,
            title: p.title ?? "",
            price: Number(p.price ?? 0),
            image_url: p.image_url,
            product_type: p.product_type,
            stock_qty: p.stock_qty ?? null,
            seller_id: p.seller_id ?? "",
            shop_id: shop?.id ?? p.boutique_id ?? null,
            shop_name: shop?.name ?? null,
          }}
        />
        {shop?.owner_id && (
          <ChatButton
            variant="icon"
            otherUserId={shop.owner_id}
            productId={p.id}
            shopId={shop.id}
            label="Discuter avec le vendeur"
          />
        )}
      </div>
    </article>
  );
}

export function ShopTile({
  shop,
  count,
  products = [],
}: {
  shop: CatalogShop;
  count: number;
  products?: CatalogProduct[];
}) {
  const previews = products.filter((p) => p.image_url).slice(0, 3);
  return (
    <Link
      to="/boutique/$slug"
      params={{ slug: shop.slug }}
      className="group block min-w-0 overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-muted-foreground"
    >
      <div
        className="grid aspect-[2.6/1] grid-cols-3 gap-1 overflow-hidden bg-muted"
        aria-hidden="true"
      >
        {[0, 1, 2].map((i) => {
          const p = previews[i];
          return p?.image_url ? (
            <img
              key={i}
              src={p.image_url}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div key={i} className="grid h-full place-items-center bg-accent">
              <Package className="h-6 w-6 text-muted-foreground/50" />
            </div>
          );
        })}
      </div>
      <div className="p-4 sm:p-5">
        <div className="flex items-start gap-3">
          {shop.logo_url ? (
            <img
              src={shop.logo_url}
              alt=""
              loading="lazy"
              className="h-12 w-12 shrink-0 rounded-md border border-border object-cover"
            />
          ) : (
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-md bg-secondary">
              <Store className="h-6 w-6 text-success" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-base font-semibold group-hover:text-primary">
              {shop.name}
            </h3>
            {shop.city && (
              <p className="mt-1 flex items-start gap-1 text-xs text-muted-foreground">
                <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                {shop.city}
              </p>
            )}
          </div>
        </div>
        {shop.description && (
          <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
            {shop.description}
          </p>
        )}
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
          <span className="text-xs text-muted-foreground">
            {count} produit{count > 1 ? "s" : ""}
          </span>
          <span className="flex items-center gap-2 text-sm font-medium">
            Voir la boutique
            <ArrowRight className="h-4 w-4 text-primary" />
          </span>
        </div>
      </div>
    </Link>
  );
}
