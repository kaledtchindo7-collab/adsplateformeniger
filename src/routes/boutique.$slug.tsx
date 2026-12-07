import { useMemo, useState } from 'react';
import { createFileRoute, notFound, Link, useRouter } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { ArrowLeft, Store, MapPin, MessageCircle, Share2, Search, BadgeCheck, CalendarDays, Package, SearchX, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
    { property: 'og:type', content: 'website' },
    ...(loaderData?.logo_url?.startsWith('https://') ? [{ property: 'og:image', content: loaderData.logo_url }, { name: 'twitter:image', content: loaderData.logo_url }] : []),
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  errorComponent: ({ error, reset }) => <AppErrorState error={error instanceof Error ? error : new Error('Boutique indisponible')} reset={reset} />,
  notFoundComponent: AppNotFound,
  component: ShopPage,
});

type TypeFilter = 'all' | 'physical' | 'digital';

function ShopPage() {
  const { slug } = Route.useParams();
  const router = useRouter();
  const { data } = useSuspenseQuery(catalogQuery());
  const [query, setQuery] = useState('');
  const [sharing, setSharing] = useState(false);
  const [type, setType] = useState<TypeFilter>('all');

  const shop = data.shops.find(s => s.slug === slug);
  const products = useMemo(() => (shop ? data.products.filter(p => belongsToShop(p, shop)) : []), [data.products, shop]);

  const hasPhysical = products.some(p => p.product_type === 'physical');
  const hasDigital = products.some(p => p.product_type !== 'physical');

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter(p => {
      if (type === 'physical' && p.product_type !== 'physical') return false;
      if (type === 'digital' && p.product_type === 'physical') return false;
      if (q && !(p.title ?? '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, query, type]);

  if (!shop) return <AppNotFound />;

  // Champs facultatifs : s'affichent seulement s'ils existent dans la base
  const extra = shop as unknown as { banner_url?: string | null; created_at?: string | null; verified?: boolean | null };
  const wa = whatsappNumber(shop.whatsapp);
  const featured = products.filter(p => p.featured);
  const filtering = query.trim() !== '' || type !== 'all';
  const since = extra.created_at ? new Date(extra.created_at).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : null;

  async function share() {
    if (!shop || sharing) return;
    setSharing(true);
    const url = window.location.href;
    try {
      if (navigator.share) { await navigator.share({ title: `${shop.name} — ADS Niger`, url }); return; }
      await navigator.clipboard.writeText(url);
      toast.success('Lien de la boutique copié');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      toast.error('Partage indisponible sur ce navigateur');
    } finally { setSharing(false); }
  }

  const filters: { key: TypeFilter; label: string }[] = [{ key: 'all', label: 'Tous' }];
  if (hasPhysical) filters.push({ key: 'physical', label: 'Produits physiques' });
  if (hasDigital) filters.push({ key: 'digital', label: 'Produits numériques' });

  return <div className="ads-surface min-h-screen bg-background pb-20 text-foreground">
    {/* Bannière */}
    <div className="relative h-28 overflow-hidden bg-muted sm:h-44">
      {extra.banner_url && <img src={extra.banner_url} alt="" className="h-full w-full object-cover" />}
      {!extra.banner_url && <div className="absolute inset-0 grid grid-cols-3 gap-1 opacity-50" aria-hidden="true">{products.filter(p => p.image_url).slice(0, 3).map(p => <img key={p.id} src={p.image_url ?? ''} alt="" className="h-full w-full object-cover" />)}</div>}
      <div className="absolute left-4 top-4 sm:left-6">
        <Button variant="secondary" size="icon" aria-label="Retour" className="shadow" onClick={() => window.history.length > 1 ? router.history.back() : router.navigate({ to: '/store' })}><ArrowLeft /></Button>
      </div>
    </div>

    {/* En-tête de la boutique */}
    <section className="border-b border-border bg-card">
      <div className="mx-auto max-w-7xl px-4 pb-8 sm:px-6">
        <div className="relative -mt-12 flex flex-wrap items-end gap-5 sm:-mt-14">
          {shop.logo_url
            ? <img src={shop.logo_url} alt={shop.name} className="h-24 w-24 rounded-lg border-4 border-card bg-card object-cover shadow-lg sm:h-28 sm:w-28" />
            : <div className="grid h-24 w-24 place-items-center rounded-lg border-4 border-card bg-secondary shadow-lg sm:h-28 sm:w-28"><Store className="h-10 w-10 text-success" /></div>}
        </div>

        <div className="mt-4 min-w-0">
          <p className="text-sm font-semibold text-success">Boutique sur ADS Niger</p>
          <h1 className="mt-1 break-words text-3xl font-extrabold sm:text-4xl">{shop.name}</h1>

          <div className="mt-3 flex flex-wrap gap-2">
            {extra.verified && <span className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-3 py-1 text-xs font-semibold text-success"><BadgeCheck className="h-3.5 w-3.5" />Vendeur vérifié</span>}
            {shop.city && <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium"><MapPin className="h-3.5 w-3.5" />{shop.city}</span>}
            {since && <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium"><CalendarDays className="h-3.5 w-3.5" />Membre depuis {since}</span>}
            <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium"><Package className="h-3.5 w-3.5" />{products.length} produit{products.length > 1 ? 's' : ''}</span>
          </div>

          {shop.description && <p className="mt-4 max-w-2xl whitespace-pre-line leading-relaxed text-muted-foreground">{shop.description}</p>}

          <div className="mt-6 flex flex-wrap gap-3">
            {wa && <Button asChild><a target="_blank" rel="noreferrer" href={`https://wa.me/${wa}?text=${encodeURIComponent(`Bonjour, je vous contacte au sujet de votre boutique ${shop.name}.`)}`}><MessageCircle />Contacter sur WhatsApp</a></Button>}
            <Button variant="outline" disabled={sharing} onClick={share}>{sharing ? <Loader2 className="animate-spin" /> : <Share2 />}Partager la boutique</Button>
          </div>
        </div>
      </div>
    </section>

    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      {featured.length > 0 && !filtering && <section className="mb-12">
        <h2 className="mb-5 text-2xl font-bold">À la une</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">{featured.map(p => <ProductTile key={p.id} product={p} shop={shop} />)}</div>
      </section>}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Les produits</h2>
        <span className="text-sm text-muted-foreground">{filtering ? `${visible.length} sur ${products.length}` : products.length} article{visible.length > 1 ? 's' : ''}</span>
      </div>

      {products.length > 0 && <div className="mb-6 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Rechercher dans cette boutique"
            aria-label="Rechercher dans cette boutique"
            className="h-11 w-full rounded-lg border border-border bg-card pl-10 pr-3 text-base outline-none transition-colors placeholder:text-muted-foreground focus:border-primary sm:text-sm"
          />
        </div>
        {filters.length > 1 && <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer par type">
          {filters.map(f => <Button variant={type === f.key ? 'default' : 'outline'} key={f.key} type="button" onClick={() => setType(f.key)} aria-pressed={type === f.key}
            className="h-10">{f.label}</Button>)}
        </div>}
      </div>}

      {visible.length
        ? <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">{visible.map(p => <ProductTile key={p.id} product={p} shop={shop} />)}</div>
        : products.length
          ? <div className="py-16 text-center text-muted-foreground"><SearchX className="mx-auto mb-4 h-10 w-10" /><p>Aucun produit ne correspond à votre recherche.</p><Button variant="outline" className="mt-5" onClick={() => { setQuery(''); setType('all'); }}>Réinitialiser</Button></div>
          : <div className="py-16 text-center text-muted-foreground"><Store className="mx-auto mb-4 h-10 w-10" /><p>Cette boutique n’a pas encore de produit publié.</p><Button asChild variant="outline" className="mt-5"><Link to="/store">Découvrir le catalogue</Link></Button></div>}
    </div>
  </div>;
    }
