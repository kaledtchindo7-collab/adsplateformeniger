import { createFileRoute, Link, useRouter } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { ArrowLeft, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { catalogQuery } from '@/lib/shops.queries';
import { ProductTile, ShopTile } from '@/components/ShopCatalog';
import { AppErrorState, AppNotFound } from '@/components/AppErrorState';
const searchSchema = z.object({ q: z.string().optional().catch(''), category: z.string().optional().catch('') });
export const Route = createFileRoute('/store')({
  validateSearch: searchSchema,
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogQuery()),
  head: () => ({ meta: [{ title: 'ADS Store — Boutiques et produits au Niger' }, { name: 'description', content: 'Découvrez les produits physiques et numériques des vendeurs ADS Niger et leurs boutiques publiques.' }, { property: 'og:title', content: 'ADS Store — Boutiques et produits au Niger' }, { property: 'og:description', content: 'Catalogue des boutiques et produits ADS Niger.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
  component: StorePage,
  errorComponent: ({ error, reset }) => <AppErrorState error={error instanceof Error ? error : new Error('Catalogue indisponible')} reset={reset} />,
  notFoundComponent: AppNotFound,
});
function StorePage() {
  const router = useRouter();
  const navigate = Route.useNavigate();
  const { q = '', category = '' } = Route.useSearch();
  const { data } = useSuspenseQuery(catalogQuery());
  const categories = [...new Set(data.products.map(p => p.category).filter((c): c is string => !!c))];
  const products = data.products.filter(p => (!category || p.category === category) && (p.title ?? '').toLowerCase().includes(q.toLowerCase()));
  const shops = data.shops.filter(s => data.products.some(p => p.boutique_id === s.id));
  return <div className="ads-surface bg-background text-foreground min-h-screen pb-20"><div className="mx-auto max-w-7xl px-4 py-6 sm:px-6"><div className="flex flex-wrap items-center gap-3"><Button size="icon" variant="outline" aria-label="Retour" onClick={() => window.history.length > 1 ? router.history.back() : router.navigate({ to: '/' })}><ArrowLeft /></Button><h1 className="text-3xl font-bold">Boutiques & produits</h1><Button asChild className="sm:ml-auto" variant="outline"><Link to="/ma-boutique"><Plus />Ma Boutique</Link></Button></div><p className="mt-4 text-muted-foreground">Retrouvez les commerces des membres et explorez leurs catalogues.</p>
    <div className="mt-8 flex flex-col gap-3 sm:flex-row"><div className="relative flex-1"><Search className="absolute left-3 top-4 h-4 w-4 text-muted-foreground" /><Input aria-label="Rechercher un produit" placeholder="Rechercher un produit…" className="h-12 bg-card pl-10 text-base" value={q} onChange={e => navigate({ search: prev => ({ ...prev, q: e.target.value }), replace: true })} /></div><select aria-label="Catégorie" value={category} onChange={e => navigate({ search: prev => ({ ...prev, category: e.target.value }) })} className="rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="">Toutes les catégories</option>{categories.map(c => <option key={c}>{c}</option>)}</select></div>
    {shops.length > 0 && <section className="mt-10"><div className="mb-5 flex items-center justify-between gap-3"><h2 className="text-2xl font-bold">Découvrez les boutiques</h2><span className="text-sm text-muted-foreground">{shops.length} boutique{shops.length > 1 ? 's' : ''}</span></div><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shops.map(s => <ShopTile key={s.id} shop={s} count={data.products.filter(p => p.boutique_id === s.id).length} products={data.products.filter(p => p.boutique_id === s.id)} />)}</div></section>}
    <section className="mt-10"><h2 className="mb-5 text-xl font-bold">{category || 'Tous les produits'}</h2>{products.length ? <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{products.map(p => <ProductTile key={p.id} product={p} shop={data.shops.find(s => s.id === p.boutique_id)} />)}</div> : <p className="py-12 text-center text-muted-foreground">Aucun produit ne correspond à votre recherche.</p>}</section>
  </div></div>;
}
