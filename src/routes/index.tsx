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
  head: () => ({
    meta: [
      { title: 'ADS Niger — Découvrez les boutiques et leurs produits' },
      { name: 'description', content: 'Explorez les boutiques des membres ADS Niger, leurs produits et leurs créations numériques. Retrouvez les vendeurs et leurs catalogues.' },
      { property: 'og:title', content: 'ADS Niger — Les boutiques à découvrir' },
      { property: 'og:description', content: 'Les commerces, les produits et les créations des membres ADS Niger, réunis au même endroit.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
      ...(commercePhoto.url.startsWith('https://')
        ? [{ property: 'og:image', content: commercePhoto.url }, { name: 'twitter:image', content: commercePhoto.url }]
        : []),
    ],
  }),
  component: Index,
  errorComponent: ({ error, reset }) => <AppErrorState error={error instanceof Error ? error : new Error('Accueil indisponible')} reset={reset} />,
  notFoundComponent: AppNotFound,
});

const steps = [
  { title: 'Trouvez un produit', text: 'Parcourez les boutiques, ou recherchez un produit par son nom ou sa catégorie.' },
  { title: 'Contactez le vendeur', text: 'Commandez par WhatsApp : indiquez votre ville de livraison et convenez des détails avec le vendeur.' },
  { title: 'Recevez votre commande', text: 'La livraison se règle avec le vendeur. Les produits numériques se téléchargent après le paiement.' },
];

function Index() {
  const { data } = useSuspenseQuery(catalogQuery());

  // Calculs faits une seule fois (au lieu de refiltrer la liste pour chaque boutique)
  const byShop = new Map<string, typeof data.products>();
  for (const p of data.products) {
    if (!p.boutique_id) continue;
    const list = byShop.get(p.boutique_id);
    if (list) list.push(p);
    else byShop.set(p.boutique_id, [p]);
  }
  const shopById = new Map(data.shops.map(s => [s.id, s]));

  const featured = data.products.filter(p => p.featured);
  const offers = (featured.length ? featured : data.products).slice(0, 8);
  const shops = data.shops.filter(s => byShop.has(s.id)).slice(0, 6);

  // Catégories les plus remplies d'abord, « Autre » toujours en dernier
  const counts = new Map<string, number>();
  for (const p of data.products) if (p.category) counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
  const categories = [...counts.entries()]
    .sort(([a, na], [b, nb]) => (a === 'Autre' ? 1 : 0) - (b === 'Autre' ? 1 : 0) || nb - na || a.localeCompare(b, 'fr'))
    .map(([category]) => category)
    .slice(0, 6);

  return (
    <div className="ads-surface bg-background text-foreground">
      <section className="commerce-hero relative isolate overflow-hidden border-b border-border">
        <img src={commercePhoto.url} alt="" aria-hidden="true" fetchPriority="high" className="absolute inset-0 -z-20 h-full w-full object-cover object-right" />
        <div className="commerce-hero-shade absolute inset-0 -z-10" />
        <div className="mx-auto flex min-h-[440px] max-w-7xl items-center px-4 py-12 sm:px-6 sm:py-16">
          <div className="max-w-lg">
            <p className="mb-5 flex items-center gap-2 text-sm font-medium text-success"><MapPin className="h-4 w-4" />Le commerce au Niger</p>
            <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">
              ADS Niger
              <span className="mt-3 block text-3xl font-medium sm:text-4xl">Les boutiques.<br />Les produits.<br />Vos découvertes.</span>
            </h1>
            <p className="mt-5 max-w-sm text-base leading-relaxed text-muted-foreground">Explorez les commerces des membres et retrouvez leurs produits, dans un seul catalogue.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button size="lg" asChild className="h-12"><Link to="/store">Explorer le catalogue<ArrowRight /></Link></Button>
              <Button size="lg" variant="outline" asChild className="h-12"><Link to="/ma-boutique">Ouvrir ma boutique</Link></Button>
            </div>
          </div>
        </div>
      </section>

      <div className="border-b border-border bg-card">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
          <form action="/store" className="flex gap-2" role="search">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
              <Input type="search" name="q" aria-label="Rechercher un produit" placeholder="Que recherchez-vous ?" className="h-12 bg-background pl-12 text-base" />
            </div>
            <Button type="submit" className="h-12 px-4 sm:px-7">
              <Search className="sm:hidden" />
              <span className="hidden sm:inline">Rechercher</span>
              <span className="sr-only sm:hidden">Rechercher</span>
            </Button>
          </form>
          {categories.length > 0 && (
            <nav aria-label="Catégories de produits" className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
              {categories.map(category => (
                <Link key={category} to="/store" search={{ category }} className="shrink-0 rounded-full border border-border bg-background px-4 py-1.5 text-sm text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground">
                  {category}
                </Link>
              ))}
            </nav>
          )}
        </div>
      </div>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase text-success">Commerces des membres</p>
            <h2 className="text-2xl font-bold sm:text-3xl">Découvrez les boutiques</h2>
          </div>
          <Button variant="ghost" asChild><Link to="/store">Toutes les boutiques<ArrowRight /></Link></Button>
        </div>
        {shops.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shops.map(s => {
              const list = byShop.get(s.id) ?? [];
              return <ShopTile key={s.id} shop={s} count={list.length} products={list} />;
            })}
          </div>
        ) : (
          <div className="border-y border-border py-10">
            <Store className="mb-3 h-7 w-7 text-muted-foreground" />
            <p className="text-muted-foreground">Les boutiques et leurs premiers produits apparaîtront ici.</p>
            <Button variant="link" asChild className="mt-3 px-0"><Link to="/ma-boutique">Ouvrir ma boutique<ArrowRight /></Link></Button>
          </div>
        )}
      </section>

      <section className="border-y border-border bg-card/30">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase text-primary">Le catalogue</p>
              <h2 className="text-2xl font-bold sm:text-3xl">{featured.length ? 'Les produits à la une' : 'Les dernières découvertes'}</h2>
            </div>
            <Button variant="ghost" asChild><Link to="/store">Tous les produits<ArrowRight /></Link></Button>
          </div>
          {offers.length ? (
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
              {offers.map(p => <ProductTile key={p.id} product={p} shop={p.boutique_id ? shopById.get(p.boutique_id) : undefined} />)}
            </div>
          ) : (
            <p className="py-8 text-muted-foreground">Aucun produit publié pour le moment.</p>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <h2 className="text-2xl font-bold sm:text-3xl">Comment commander</h2>
        <ol className="mt-8 grid gap-6 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="border-t-2 border-primary pt-4">
              <span className="font-display text-sm font-bold text-primary">Étape {i + 1}</span>
              <h3 className="mt-1 font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto grid max-w-7xl gap-10 border-t border-border px-4 py-12 sm:px-6 md:grid-cols-2">
        <div>
          <Store className="h-7 w-7 text-primary" />
          <h2 className="mt-4 text-2xl font-bold">Votre commerce a sa place ici.</h2>
          <p className="mt-3 max-w-md leading-relaxed text-muted-foreground">Présentez vos produits, partagez le lien de votre boutique et recevez les commandes de vos clients par WhatsApp.</p>
          <Button variant="outline" asChild className="mt-5"><Link to="/ma-boutique">Mon espace vendeur<ArrowRight /></Link></Button>
        </div>
        <div className="border-t border-border pt-8 md:border-l md:border-t-0 md:pl-10 md:pt-0">
          <Smartphone className="h-7 w-7 text-success" />
          <h2 className="mt-4 text-2xl font-bold">Retrouvez ADS sur votre téléphone.</h2>
          <p className="mb-5 mt-3 leading-relaxed text-muted-foreground">Vos boutiques et vos découvertes, à portée de main.</p>
          <InstallAppButton />
        </div>
      </section>
    </div>
  );
                                    }
