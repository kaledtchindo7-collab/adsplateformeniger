import { createFileRoute, notFound, Link, useRouter } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { ArrowLeft, Store, MapPin, MessageCircle, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { catalogQuery } from '@/lib/shops.queries';
import { belongsToShop, whatsappNumber } from '@/lib/shop-policy';
import { ProductTile } from '@/components/ShopCatalog';
import { AppErrorState, AppNotFound } from '@/components/AppErrorState';
export const Route = createFileRoute('/boutique/$slug')({
  loader: async ({ context, params }) => {
    const data = await context.queryClient.ensureQueryData(catalogQuery());
    const shop = data.shops.find(s => s.slug === params.slug);
    if (!shop) throw notFound();
    return shop;
  },
  head: ({ loaderData }) => ({ meta: [
    { title: `${loaderData?.name ?? 'Boutique'} — ADS Niger` },
    { name: 'description', content: loaderData?.description || 'Découvrez les produits de cette boutique sur ADS Niger.' },
    { property: 'og:title', content: `${loaderData?.name ?? 'Boutique'} — ADS Niger` },
    { property: 'og:description', content: loaderData?.description || 'Produits et contact du vendeur sur ADS Niger.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  errorComponent: ({ error, reset }) => <AppErrorState error={error instanceof Error ? error : new Error('Boutique indisponible')} reset={reset} />,
  notFoundComponent: AppNotFound,
  component: ShopPage,
});
function ShopPage() {
  const { slug } = Route.useParams();
  const router = useRouter();
  const { data } = useSuspenseQuery(catalogQuery());
  const shop = data.shops.find(s => s.slug === slug);
  if (!shop) return <AppNotFound />;
  const products = data.products.filter(p => belongsToShop(p, shop));
  const featured = products.filter(p => p.featured);
  async function share() {
    try { await navigator.clipboard.writeText(window.location.href); toast.success('Lien de la boutique copié'); } catch { toast.error('Copie indisponible sur ce navigateur'); }
  }
  return <div className="ads-surface min-h-screen bg-background text-foreground pb-20">
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6"><Button variant="outline" size="icon" aria-label="Retour" onClick={() => window.history.length > 1 ? router.history.back() : router.navigate({ to: '/store' })}><ArrowLeft /></Button></div>
    <section className="border-b border-border bg-card"><div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12"><div className="flex flex-wrap items-start gap-6">
      {shop.logo_url ? <img src={shop.logo_url} alt={shop.name} className="h-24 w-24 rounded-lg object-cover" /> : <div className="grid h-24 w-24 place-items-center rounded-lg bg-secondary"><Store className="h-10 w-10 text-success" /></div>}
      <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-success">Boutique sur ADS Niger</p><h1 className="mt-2 break-words text-3xl sm:text-4xl font-extrabold">{shop.name}</h1>{shop.city && <p className="mt-3 flex items-center gap-2 text-muted-foreground"><MapPin className="h-4 w-4" />{shop.city}</p>}<p className="mt-4 max-w-2xl whitespace-pre-line text-muted-foreground">{shop.description}</p></div>
    </div><div className="mt-6 flex flex-wrap gap-3"><Button variant="outline" onClick={share}><Share2 />Partager la boutique</Button>{whatsappNumber(shop.whatsapp) && <Button variant="secondary" asChild><a target="_blank" rel="noreferrer" href={`https://wa.me/${whatsappNumber(shop.whatsapp)}?text=${encodeURIComponent(`Bonjour, je vous contacte au sujet de votre boutique ${shop.name}.`)}`}><MessageCircle />Contacter le vendeur</a></Button>}</div></div></section>
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">{featured.length > 0 && <section className="mb-10"><h2 className="mb-5 text-2xl font-bold">À la une</h2><div className="grid grid-cols-2 gap-3 md:grid-cols-4">{featured.map(p => <ProductTile key={p.id} product={p} shop={shop} />)}</div></section>}
      <div className="mb-6 flex items-center justify-between gap-3"><h2 className="text-2xl font-bold">Les produits</h2><span className="text-sm text-muted-foreground">{products.length} article{products.length > 1 ? 's' : ''}</span></div>
      {products.length ? <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{products.map(p => <ProductTile key={p.id} product={p} shop={shop} />)}</div> : <div className="py-16 text-center text-muted-foreground"><Store className="mx-auto mb-4 h-10 w-10" /><p>Cette boutique n’a pas encore de produit publié.</p><Button asChild variant="outline" className="mt-5"><Link to="/store">Découvrir le catalogue</Link></Button></div>}
    </div></div>;
}
