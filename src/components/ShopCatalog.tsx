import { Link } from '@tanstack/react-router';
import { Package, MessageCircle, ArrowUpRight, MapPin, Store } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { getPublicCatalog } from '@/lib/shops.functions';
import { productWhatsApp } from '@/lib/shop-policy';
type Catalog = Awaited<ReturnType<typeof getPublicCatalog>>;
export type CatalogProduct = Catalog['products'][number];
export type CatalogShop = Catalog['shops'][number];
export function ProductTile({ product: p, shop }: { product: CatalogProduct; shop?: CatalogShop }) {
  if (!p.id) return null;
  return <article className="overflow-hidden rounded-lg border border-border bg-card">
    <Link to="/produits/$id" params={{ id: p.id }} className="block aspect-square overflow-hidden bg-muted">
      {p.image_url ? <img src={p.image_url} alt={p.title ?? 'Produit'} loading="lazy" className="h-full w-full object-cover transition-transform duration-300 hover:scale-105" /> : <div className="grid h-full place-items-center"><Package className="h-12 w-12 text-muted-foreground" /></div>}
    </Link>
    <div className="space-y-3 p-3 sm:p-4">
      <div className="text-xs text-success">{p.product_type === 'physical' ? 'Produit physique' : 'Produit numérique'}</div>
      <Link to="/produits/$id" params={{ id: p.id }} className="block min-h-10 font-semibold leading-5 break-words">{p.title}</Link>
      <div className="font-display text-lg font-extrabold text-primary">{Number(p.price).toLocaleString('fr-FR')} FCFA</div>
      {shop && <Link to="/boutique/$slug" params={{ slug: shop.slug }} className="block truncate text-xs text-muted-foreground">{shop.name}</Link>}
      <Button variant="outline" size="sm" className="w-full" asChild><Link to="/produits/$id" params={{ id: p.id }}>Voir le produit<ArrowUpRight className="h-4 w-4" /></Link></Button>
      {shop?.whatsapp && <Button size="sm" variant="secondary" className="w-full whitespace-normal h-auto min-h-9" asChild><a href={productWhatsApp(shop.whatsapp, p.title ?? '', Number(p.price), `${typeof window === 'undefined' ? '' : window.location.origin}/produits/${p.id}`, shop.city ?? '') ?? undefined} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4 shrink-0" />Commander sur WhatsApp</a></Button>}
    </div>
  </article>;
}
export function ShopTile({ shop, count }: { shop: CatalogShop; count: number }) {
  return <Link to="/boutique/$slug" params={{ slug: shop.slug }} className="flex items-center gap-4 rounded-lg border border-border bg-card p-5 hover:border-primary transition-colors">
    {shop.logo_url ? <img src={shop.logo_url} alt="" className="h-14 w-14 rounded-lg object-cover" /> : <div className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-secondary"><Store className="h-6 w-6 text-success" /></div>}
    <div className="min-w-0 flex-1"><h3 className="font-semibold break-words">{shop.name}</h3><p className="mt-1 text-xs text-muted-foreground">{count} produit{count > 1 ? 's' : ''}</p>{shop.city && <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{shop.city}</p>}</div><ArrowUpRight className="h-5 w-5 shrink-0 text-primary" />
  </Link>;
}
