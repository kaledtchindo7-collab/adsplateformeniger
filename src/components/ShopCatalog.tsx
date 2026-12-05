import { Link } from '@tanstack/react-router';
import { Package, MessageCircle, ArrowUpRight, MapPin, Store, Download, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { getPublicCatalog } from '@/lib/shops.functions';
import { productWhatsApp } from '@/lib/shop-policy';
type Catalog = Awaited<ReturnType<typeof getPublicCatalog>>;
export type CatalogProduct = Catalog['products'][number];
export type CatalogShop = Catalog['shops'][number];
export function ProductTile({ product: p, shop }: { product: CatalogProduct; shop?: CatalogShop }) {
  if (!p.id) return null;
  const isPhysical = p.product_type === 'physical';
  return <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary/60 hover:shadow-lg">
    <Link to="/produits/$id" params={{ id: p.id }} className="relative block aspect-square overflow-hidden bg-muted">
      {p.image_url ? <img src={p.image_url} alt={p.title ?? 'Produit'} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" /> : <div className="grid h-full place-items-center"><Package className="h-12 w-12 text-muted-foreground" /></div>}
      <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-background/90 px-2.5 py-1 text-[11px] font-semibold text-success shadow-sm backdrop-blur">
        {isPhysical ? <Truck className="h-3 w-3" /> : <Download className="h-3 w-3" />}
        {isPhysical ? 'Physique' : 'Numérique'}
      </span>
    </Link>
    <div className="flex flex-1 flex-col gap-3 p-3 sm:p-4">
      <div className="flex-1 space-y-1.5">
        <Link to="/produits/$id" params={{ id: p.id }} className="line-clamp-2 min-h-10 font-semibold leading-5 break-words transition-colors hover:text-primary">{p.title}</Link>
        {shop && <Link to="/boutique/$slug" params={{ slug: shop.slug }} className="flex items-center gap-1 truncate text-xs text-muted-foreground transition-colors hover:text-primary"><Store className="h-3 w-3 shrink-0" /><span className="truncate">{shop.name}</span></Link>}
      </div>
      <div className="font-display text-xl font-extrabold text-primary">{Number(p.price).toLocaleString('fr-FR')} <span className="text-sm font-bold">FCFA</span></div>
      <div className="space-y-2">
        <Button size="sm" className="w-full" asChild><Link to="/produits/$id" params={{ id: p.id }}>Voir le produit<ArrowUpRight className="h-4 w-4" /></Link></Button>
        {shop?.whatsapp && <Button size="sm" variant="secondary" className="h-auto min-h-9 w-full whitespace-normal" asChild><a href={productWhatsApp(shop.whatsapp, p.title ?? '', Number(p.price), `${typeof window === 'undefined' ? '' : window.location.origin}/produits/${p.id}`, shop.city ?? '') ?? undefined} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4 shrink-0" />Commander sur WhatsApp</a></Button>}
      </div>
    </div>
  </article>;
}
export function ShopTile({ shop, count }: { shop: CatalogShop; count: number }) {
  return <Link to="/boutique/$slug" params={{ slug: shop.slug }} className="group block overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary/60 hover:shadow-lg">
    <div className="h-16 bg-primary/10" />
    <div className="-mt-8 px-5 pb-5">
      {shop.logo_url ? <img src={shop.logo_url} alt="" className="h-16 w-16 rounded-xl border-4 border-card object-cover shadow" /> : <div className="grid h-16 w-16 shrink-0 place-items-center rounded-xl border-4 border-card bg-secondary shadow"><Store className="h-7 w-7 text-success" /></div>}
      <div className="mt-3 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold break-words transition-colors group-hover:text-primary">{shop.name}</h3>
          {shop.city && <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3 shrink-0" />{shop.city}</p>}
        </div>
        <ArrowUpRight className="h-5 w-5 shrink-0 text-primary transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </div>
      <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium"><Package className="h-3 w-3" />{count} produit{count > 1 ? 's' : ''}</p>
    </div>
  </Link>;
    }
