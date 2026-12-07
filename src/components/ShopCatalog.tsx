import { Link } from '@tanstack/react-router';
import { Package, MessageCircle, ArrowUpRight, MapPin, Store, Download, Truck, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { getPublicCatalog } from '@/lib/shops.functions';
import { productWhatsApp } from '@/lib/shop-policy';
type Catalog = Awaited<ReturnType<typeof getPublicCatalog>>;
export type CatalogProduct = Catalog['products'][number];
export type CatalogShop = Catalog['shops'][number];
export function ProductTile({ product: p, shop }: { product: CatalogProduct; shop?: CatalogShop }) {
  if (!p.id) return null;
  const isPhysical = p.product_type === 'physical';
  return <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-muted-foreground">
    <Link to="/produits/$id" params={{ id: p.id }} className="relative block aspect-square overflow-hidden bg-muted">
      {p.image_url ? <img src={p.image_url} alt={p.title ?? 'Produit'} loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" /> : <div className="grid h-full place-items-center"><Package className="h-12 w-12 text-muted-foreground" /></div>}
      <span className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-sm bg-background/95 px-2 py-1 text-[11px] font-medium text-foreground">{isPhysical ? <Truck className="h-3 w-3" /> : <Download className="h-3 w-3" />}{isPhysical ? 'Physique' : 'Numérique'}</span>
    </Link>
    <div className="flex flex-1 flex-col gap-3 p-3 sm:p-4"><div className="flex-1 space-y-2">{shop && <Link to="/boutique/$slug" params={{ slug: shop.slug }} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-success"><Store className="h-3 w-3 shrink-0" /><span className="truncate">{shop.name}</span></Link>}<Link to="/produits/$id" params={{ id: p.id }} className="line-clamp-2 block min-h-10 break-words text-sm font-medium leading-5 hover:text-primary">{p.title}</Link></div><p className="flex flex-wrap items-baseline gap-x-1 font-display text-lg font-bold sm:text-xl">{Number(p.price).toLocaleString('fr-FR')} <span className="text-xs font-medium text-muted-foreground">FCFA</span></p><div className="flex items-center gap-2 border-t border-border pt-3"><Button variant="ghost" size="sm" asChild className="min-w-0 flex-1 justify-between px-0"><Link to="/produits/$id" params={{ id: p.id }}>Découvrir<ArrowUpRight /></Link></Button>{shop?.whatsapp && <Button size="icon" variant="outline" asChild className="h-8 w-8 shrink-0"><a aria-label={`Commander ${p.title} sur WhatsApp`} title="Commander sur WhatsApp" href={productWhatsApp(shop.whatsapp, p.title ?? '', Number(p.price), `/produits/${p.id}`, shop.city ?? '') ?? undefined} onClick={e => { const url = productWhatsApp(shop.whatsapp, p.title ?? '', Number(p.price), `${window.location.origin}/produits/${p.id}`, shop.city ?? ''); if (url) e.currentTarget.href = url; }} target="_blank" rel="noreferrer"><MessageCircle className="text-success" /></a></Button>}</div></div>
  </article>;
}
export function ShopTile({ shop, count, products = [] }: { shop: CatalogShop; count: number; products?: CatalogProduct[] }) {
  const previews = products.filter(p => p.image_url).slice(0, 3);
  return <Link to="/boutique/$slug" params={{ slug: shop.slug }} className="group block min-w-0 overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-muted-foreground">
    <div className="grid aspect-[2.6/1] grid-cols-3 gap-1 overflow-hidden bg-muted" aria-hidden="true">{[0, 1, 2].map(i => { const p = previews[i]; return p?.image_url ? <img key={i} src={p.image_url} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" /> : <div key={i} className="grid h-full place-items-center bg-accent"><Package className="h-6 w-6 text-muted-foreground/50" /></div>; })}</div>
    <div className="p-4 sm:p-5"><div className="flex items-start gap-3">{shop.logo_url ? <img src={shop.logo_url} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-md border border-border object-cover" /> : <div className="grid h-12 w-12 shrink-0 place-items-center rounded-md bg-secondary"><Store className="h-6 w-6 text-success" /></div>}<div className="min-w-0 flex-1"><h3 className="break-words text-base font-semibold group-hover:text-primary">{shop.name}</h3>{shop.city && <p className="mt-1 flex items-start gap-1 text-xs text-muted-foreground"><MapPin className="mt-0.5 h-3 w-3 shrink-0" />{shop.city}</p>}</div></div>{shop.description && <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{shop.description}</p>}<div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3"><span className="text-xs text-muted-foreground">{count} produit{count > 1 ? 's' : ''}</span><span className="flex items-center gap-2 text-sm font-medium">Voir la boutique<ArrowRight className="h-4 w-4 text-primary" /></span></div></div>
  </Link>;
}
