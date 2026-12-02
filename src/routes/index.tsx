import { createFileRoute, Link } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { ArrowRight, Store, Smartphone, BookOpen, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InstallAppButton } from '@/components/InstallAppButton';
import { ProductTile, ShopTile } from '@/components/ShopCatalog';
import { catalogQuery } from '@/lib/shops.queries';
import { AppErrorState, AppNotFound } from '@/components/AppErrorState';
import adsLogo from '@/assets/ads-logo.jpg.asset.json';
export const Route = createFileRoute('/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogQuery()),
  head: () => ({ meta: [{ title: 'ADS Niger — Boutiques, commerce et créations numériques' }, { name: 'description', content: 'Découvrez ADS Niger : les boutiques des commerçants, leurs produits physiques et numériques, et une ambition portée par Khaled Tchindo.' }, { property: 'og:title', content: 'ADS Niger — Le commerce et les talents du Niger' }, { property: 'og:description', content: 'Découvrez les boutiques et les créations des membres ADS Niger.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
  component: Index,
  errorComponent: ({ error, reset }) => <AppErrorState error={error instanceof Error ? error : new Error('Accueil indisponible')} reset={reset} />,
  notFoundComponent: AppNotFound,
});
function Index() {
  const { data } = useSuspenseQuery(catalogQuery());
  const featured = data.products.filter(p => p.featured);
  const offers = (featured.length ? featured : data.products).slice(0, 4);
  const shops = data.shops.filter(s => data.products.some(p => p.boutique_id === s.id)).slice(0, 3);
  return <div className="ads-surface bg-background text-foreground">
    <section className="ads-home-hero relative isolate overflow-hidden border-b border-border">
      <img src={adsLogo.url} alt="" aria-hidden="true" className="ads-hero-brand absolute right-0 top-0 -z-10 h-full w-full object-contain object-right" />
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16"><div className="max-w-2xl"><p className="flex items-center gap-2 text-sm font-semibold text-success"><MapPin className="h-4 w-4" />Le commerce et les talents du Niger</p><h1 className="mt-6 font-display text-5xl font-extrabold leading-tight sm:text-6xl">ADS <span className="text-primary">Niger.</span></h1><p className="mt-5 max-w-xl text-2xl font-semibold leading-snug">Un espace pour vos commerces.<br />Une place pour vos ambitions.</p><p className="mt-5 max-w-lg text-base leading-relaxed text-muted-foreground">Découvrez les boutiques des membres, leurs produits physiques et leurs créations numériques. Donnons ensemble de la visibilité aux talents du Niger.</p><div className="mt-8 flex flex-wrap gap-3"><Button size="lg" asChild><Link to="/store">Découvrir les boutiques<ArrowRight /></Link></Button><Button size="lg" variant="outline" asChild><Link to="/ma-boutique"><Store />Ouvrir ma boutique</Link></Button></div><div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-xs text-muted-foreground"><span className="flex items-center gap-2"><Store className="h-4 w-4 text-primary" />Commerçants & entrepreneurs</span><span className="flex items-center gap-2"><BookOpen className="h-4 w-4 text-success" />Créations numériques</span></div></div></div>
    </section>
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14"><div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase text-success">Le catalogue ADS</p><h2 className="mt-2 text-3xl font-extrabold">{featured.length ? 'Les offres à la une' : 'À découvrir maintenant'}</h2></div><Button variant="ghost" asChild><Link to="/store">Tout le catalogue<ArrowRight className="h-4 w-4" /></Link></Button></div>{offers.length ? <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{offers.map(p => <ProductTile key={p.id} product={p} shop={data.shops.find(s => s.id === p.boutique_id)} />)}</div> : <p className="py-8 text-muted-foreground">Les premières créations des vendeurs apparaîtront ici.</p>}</section>
    {shops.length > 0 && <section className="border-y border-border bg-card/40"><div className="mx-auto max-w-7xl px-4 py-12 sm:px-6"><div className="mb-7"><p className="text-xs font-bold uppercase text-primary">Derrière chaque produit, un commerce</p><h2 className="mt-2 text-3xl font-extrabold">Les boutiques des membres</h2></div><div className="grid gap-3 md:grid-cols-3">{shops.map(s => <ShopTile key={s.id} shop={s} count={data.products.filter(p => p.boutique_id === s.id).length} />)}</div></div></section>}
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6"><div className="grid gap-10 md:grid-cols-2"><div><p className="text-xs font-bold uppercase text-success">Notre ambition</p><h2 className="mt-3 text-3xl font-extrabold">Entreprendre ici.<br />Faire grandir nos idées.</h2><p className="mt-5 max-w-xl leading-relaxed text-muted-foreground">ADS est un projet porté par Khaled Tchindo, fondateur et PDG, avec une ambition : faciliter l’activité des commerçants et entrepreneurs, et donner le sourire aux Nigériens et aux Nigériennes.</p><Button variant="outline" className="mt-6" asChild><a href="https://wa.me/22787379715" target="_blank" rel="noreferrer">Échanger avec ADS<ArrowRight className="h-4 w-4" /></a></Button></div><div className="border-t border-border pt-8 md:border-t-0 md:border-l md:pl-10"><Smartphone className="h-9 w-9 text-primary" /><h2 className="mt-4 text-2xl font-bold">ADS à portée de main</h2><p className="mt-4 mb-6 leading-relaxed text-muted-foreground">Retrouvez votre boutique et les produits des membres depuis votre téléphone.</p><InstallAppButton /></div></div></section>
  </div>;
}
