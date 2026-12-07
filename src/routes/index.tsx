import { createFileRoute, Link } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { ArrowRight, Store, Smartphone, Search, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InstallAppButton } from '@/components/InstallAppButton';
import { ProductTile, ShopTile } from '@/components/ShopCatalog';
import { catalogQuery } from '@/lib/shops.queries';
import { AppErrorState, AppNotFound } from '@/components/AppErrorState';
import commercePhoto from '@/assets/commerce-editorial.jpg.asset.json';
export const Route = createFileRoute('/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogQuery()),
  head: () => ({ meta: [{ title: 'ADS Niger — Découvrez les boutiques et leurs produits' }, { name: 'description', content: 'Explorez les boutiques des membres ADS Niger, leurs produits et leurs créations numériques. Retrouvez les vendeurs et leurs catalogues.' }, { property: 'og:title', content: 'ADS Niger — Les boutiques à découvrir' }, { property: 'og:description', content: 'Les commerces, les produits et les créations des membres ADS Niger, réunis au même endroit.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }, ...(commercePhoto.url.startsWith('https://') ? [{ property: 'og:image', content: commercePhoto.url }, { name: 'twitter:image', content: commercePhoto.url }] : [])] }),
  component: Index,
  errorComponent: ({ error, reset }) => <AppErrorState error={error instanceof Error ? error : new Error('Accueil indisponible')} reset={reset} />,
  notFoundComponent: AppNotFound,
});
function Index() {
  const { data } = useSuspenseQuery(catalogQuery());
  const featured = data.products.filter(p => p.featured);
  const offers = (featured.length ? featured : data.products).slice(0, 8);
  const shops = data.shops.filter(s => data.products.some(p => p.boutique_id === s.id)).slice(0, 6);
  const categories = [...new Set(data.products.map(p => p.category).filter((c): c is string => !!c))].slice(0, 6);
  return <div className="ads-surface bg-background text-foreground">
    <section className="commerce-hero relative isolate overflow-hidden border-b border-border">
      <img src={commercePhoto.url} alt="" aria-hidden="true" fetchPriority="high" className="absolute inset-0 -z-20 h-full w-full object-cover object-right" />
      <div className="commerce-hero-shade absolute inset-0 -z-10" />
      <div className="mx-auto flex min-h-[440px] max-w-7xl items-center px-4 py-12 sm:px-6 sm:py-16">
        <div className="max-w-lg"><p className="mb-5 flex items-center gap-2 text-sm font-medium text-success"><MapPin className="h-4 w-4" />Le commerce au Niger</p><h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">ADS Niger<span className="mt-3 block text-3xl font-medium sm:text-4xl">Les boutiques.<br />Les produits.<br />Vos découvertes.</span></h1><p className="mt-5 max-w-sm text-base leading-relaxed text-muted-foreground">Explorez les commerces des membres et retrouvez leurs produits, dans un seul catalogue.</p><Button size="lg" asChild className="mt-7 h-12"><Link to="/store">Explorer le catalogue<ArrowRight /></Link></Button></div>
      </div>
    </section>
    <div className="border-b border-border bg-card"><div className="mx-auto max-w-7xl px-4 py-5 sm:px-6"><form action="/store" className="flex gap-2" role="search"><div className="relative flex-1"><Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" /><Input type="search" name="q" aria-label="Rechercher un produit" placeholder="Que recherchez-vous ?" className="h-12 bg-background pl-12 text-base" /></div><Button type="submit" className="h-12 px-4 sm:px-7"><Search className="sm:hidden" /><span className="hidden sm:inline">Rechercher</span><span className="sr-only sm:hidden">Rechercher</span></Button></form>{categories.length > 0 && <nav aria-label="Catégories de produits" className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">{categories.map(category => <Link key={category} to="/store" search={{ category }} className="underline-offset-4 hover:text-foreground hover:underline">{category}</Link>)}</nav>}</div></div>
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12"><div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="mb-2 text-xs font-semibold uppercase text-success">Commerces des membres</p><h2 className="text-2xl font-bold sm:text-3xl">Découvrez les boutiques</h2></div><Button variant="ghost" asChild><Link to="/store">Toutes les boutiques<ArrowRight /></Link></Button></div>{shops.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shops.map(s => <ShopTile key={s.id} shop={s} count={data.products.filter(p => p.boutique_id === s.id).length} products={data.products.filter(p => p.boutique_id === s.id)} />)}</div> : <div className="border-y border-border py-10"><Store className="mb-3 h-7 w-7 text-muted-foreground" /><p className="text-muted-foreground">Les boutiques et leurs premiers produits apparaîtront ici.</p><Button variant="link" asChild className="mt-3 px-0"><Link to="/ma-boutique">Ouvrir ma boutique<ArrowRight /></Link></Button></div>}</section>
    <section className="border-y border-border bg-card/30"><div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12"><div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="mb-2 text-xs font-semibold uppercase text-primary">Le catalogue</p><h2 className="text-2xl font-bold sm:text-3xl">{featured.length ? 'Les produits à la une' : 'Les dernières découvertes'}</h2></div><Button variant="ghost" asChild><Link to="/store">Tous les produits<ArrowRight /></Link></Button></div>{offers.length ? <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{offers.map(p => <ProductTile key={p.id} product={p} shop={data.shops.find(s => s.id === p.boutique_id)} />)}</div> : <p className="py-8 text-muted-foreground">Aucun produit publié pour le moment.</p>}</div></section>
    <section className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-2"><div><Store className="h-7 w-7 text-primary" /><h2 className="mt-4 text-2xl font-bold">Votre commerce a sa place ici.</h2><p className="mt-3 max-w-md leading-relaxed text-muted-foreground">Présentez vos produits et partagez le lien de votre boutique avec vos clients.</p><Button variant="outline" asChild className="mt-5"><Link to="/ma-boutique">Mon espace vendeur<ArrowRight /></Link></Button></div><div className="border-t border-border pt-8 md:border-l md:border-t-0 md:pl-10 md:pt-0"><Smartphone className="h-7 w-7 text-success" /><h2 className="mt-4 text-2xl font-bold">Retrouvez ADS sur votre téléphone.</h2><p className="mb-5 mt-3 leading-relaxed text-muted-foreground">Vos boutiques et vos découvertes, à portée de main.</p><InstallAppButton /></div></section>
  </div>;
}
