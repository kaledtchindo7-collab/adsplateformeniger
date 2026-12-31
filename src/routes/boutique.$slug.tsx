import { useMemo, useState } from "react";
import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  Store,
  MapPin,
  Share2,
  Search,
  BadgeCheck,
  Package,
  SearchX,
  Loader2,
  Truck,
  CreditCard,
  Clock,
  RotateCcw,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { catalogQuery } from "@/lib/shops.queries";
import { belongsToShop } from "@/lib/shop-policy";
import { ChatButton } from "@/components/ChatButton";
import { BackArrow } from "@/components/BackArrow";
import { ProductTile } from "@/components/ShopCatalog";
import { AppErrorState, AppNotFound } from "@/components/AppErrorState";

export const Route = createFileRoute("/boutique/$slug")({
  loader: async ({ context, params }) => {
    const data = await context.queryClient.ensureQueryData(catalogQuery());
    const shop = data.shops.find((s) => s.slug === params.slug);
    if (!shop) throw notFound();
    return shop;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.name ?? "Boutique"} — ADS Niger` },
      {
        name: "description",
        content:
          loaderData?.description || "Découvrez les produits de cette boutique sur ADS Niger.",
      },
      { property: "og:title", content: `${loaderData?.name ?? "Boutique"} — ADS Niger` },
      {
        property: "og:description",
        content: loaderData?.description || "Produits et contact du vendeur sur ADS Niger.",
      },
      { property: "og:type", content: "website" },
      ...(loaderData?.logo_url?.startsWith("https://")
        ? [
            { property: "og:image", content: loaderData.logo_url },
            { name: "twitter:image", content: loaderData.logo_url },
          ]
        : []),
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  errorComponent: ({ error, reset }) => (
    <AppErrorState
      error={error instanceof Error ? error : new Error("Boutique indisponible")}
      reset={reset}
    />
  ),
  notFoundComponent: AppNotFound,
  component: ShopPage,
});

type TypeFilter = "all" | "physical" | "digital";

function ShopPage() {
  const { slug } = Route.useParams();
  const { data } = useSuspenseQuery(catalogQuery());
  const [query, setQuery] = useState("");
  const [sharing, setSharing] = useState(false);
  const [type, setType] = useState<TypeFilter>("all");
  const [category, setCategory] = useState<string | null>(null);

  const shop = data.shops.find((s) => s.slug === slug);
  const products = useMemo(
    () => (shop ? data.products.filter((p) => belongsToShop(p, shop)) : []),
    [data.products, shop],
  );

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products)
      if (p.category) counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
    return [...counts.entries()]
      .sort(
        ([a], [b]) =>
          (a === "Autre" ? 1 : 0) - (b === "Autre" ? 1 : 0) ||
          (counts.get(b) ?? 0) - (counts.get(a) ?? 0) ||
          a.localeCompare(b, "fr"),
      )
      .map(([name]) => name);
  }, [products]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (category && p.category !== category) return false;
      if (type === "physical" && p.product_type !== "physical") return false;
      if (type === "digital" && p.product_type === "physical") return false;
      if (q && !(p.title ?? "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, query, type, category]);

  if (!shop) return <AppNotFound />;

  const verified = shop.status === "approved";
  const payments = shop.payment_methods ?? [];
  const hasPhysical = products.some((p) => p.product_type === "physical");
  const hasDigital = products.some((p) => p.product_type !== "physical");
  const filtering = query.trim() !== "" || type !== "all" || category !== null;

  async function share() {
    if (!shop || sharing) return;
    setSharing(true);
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${shop.name} — ADS Niger`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success("Lien de la boutique copié");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast.error("Partage indisponible sur ce navigateur");
    } finally {
      setSharing(false);
    }
  }

  const filters: { key: TypeFilter; label: string }[] = [{ key: "all", label: "Tous" }];
  if (hasPhysical) filters.push({ key: "physical", label: "Produits physiques" });
  if (hasDigital) filters.push({ key: "digital", label: "Produits numériques" });

  return (
    <div className="ads-surface min-h-screen bg-background pb-20 text-foreground">
      {/* Photo de couverture (masquée si vide) */}
      <div className="relative h-28 overflow-hidden bg-muted sm:h-44">
        {shop.banner_url && (
          <img src={shop.banner_url} alt="" className="h-full w-full object-cover" />
        )}
        {!shop.banner_url && (
          <div className="absolute inset-0 grid grid-cols-3 gap-1 opacity-50" aria-hidden="true">
            {products
              .filter((p) => p.image_url)
              .slice(0, 3)
              .map((p) => (
                <img
                  key={p.id}
                  src={p.image_url ?? ""}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ))}
          </div>
        )}
        <div className="absolute left-4 top-4 sm:left-6">
          <BackArrow fallback="/store" />
        </div>
      </div>

      {/* En-tête de la boutique */}
      <section className="border-b border-border bg-card">
        <div className="mx-auto max-w-7xl px-4 pb-8 sm:px-6">
          <div className="relative -mt-12 flex flex-wrap items-end gap-5 sm:-mt-14">
            {shop.logo_url ? (
              <img
                src={shop.logo_url}
                alt={shop.name}
                className="h-24 w-24 rounded-full border-4 border-card bg-card object-cover shadow-lg sm:h-28 sm:w-28"
              />
            ) : (
              <div className="grid h-24 w-24 place-items-center rounded-full border-4 border-card bg-secondary shadow-lg sm:h-28 sm:w-28">
                <Store className="h-10 w-10 text-success" />
              </div>
            )}
          </div>

          <div className="mt-4 min-w-0">
            <p className="text-sm font-semibold text-success">Boutique sur ADS Niger</p>
            <h1 className="mt-1 break-words text-3xl font-extrabold sm:text-4xl">{shop.name}</h1>

            <div className="mt-3 flex flex-wrap gap-2">
              {verified && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-3 py-1 text-xs font-semibold text-success">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  Boutique vérifiée
                </span>
              )}
              {(shop.city || shop.district) && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium">
                  <MapPin className="h-3.5 w-3.5" />
                  {[shop.city, shop.district].filter(Boolean).join(" · ")}
                </span>
              )}
              {shop.category && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium">
                  {shop.category}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium">
                <Package className="h-3.5 w-3.5" />
                {products.length} produit{products.length > 1 ? "s" : ""}
              </span>
            </div>

            {shop.description && (
              <p className="mt-4 max-w-2xl whitespace-pre-line leading-relaxed text-muted-foreground">
                {shop.description}
              </p>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              {shop.owner_id && (
                <ChatButton
                  otherUserId={shop.owner_id}
                  shopId={shop.id}
                  label="Discuter avec le vendeur"
                />
              )}
              <Button variant="outline" disabled={sharing} onClick={share}>
                {sharing ? <Loader2 className="animate-spin" /> : <Share2 />}Partager la boutique
              </Button>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        {/* Bloc Informations : uniquement les champs renseignés */}
        {(shop.delivery_info || payments.length > 0 || shop.hours || shop.return_policy) && (
          <section className="mb-12">
            <h2 className="mb-4 text-xl font-bold">Informations</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {shop.delivery_info && (
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                    <Truck className="h-4 w-4 text-success" />
                    Livraison
                  </p>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">
                    {shop.delivery_info}
                  </p>
                </div>
              )}
              {payments.length > 0 && (
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                    <Wallet className="h-4 w-4 text-success" />
                    Paiement
                  </p>
                  <ul className="mt-2 space-y-1 text-sm">
                    {payments.map((m) => (
                      <li key={m} className="flex items-center gap-2">
                        <CreditCard className="h-3.5 w-3.5 text-muted-foreground" />
                        {m}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {shop.hours && (
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                    <Clock className="h-4 w-4 text-success" />
                    Horaires
                  </p>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{shop.hours}</p>
                </div>
              )}
              {shop.return_policy && (
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                    <RotateCcw className="h-4 w-4 text-success" />
                    Retours
                  </p>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">
                    {shop.return_policy}
                  </p>
                </div>
              )}
            </div>
          </section>
        )}

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-bold">Les produits</h2>
          <span className="text-sm text-muted-foreground">
            {filtering ? `${visible.length} sur ${products.length}` : products.length} article
            {visible.length > 1 ? "s" : ""}
          </span>
        </div>

        {products.length > 0 && (
          <div className="mb-6 space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher dans cette boutique"
                aria-label="Rechercher dans cette boutique"
                className="h-11 w-full rounded-lg border border-border bg-card pl-10 pr-3 text-base outline-none transition-colors placeholder:text-muted-foreground focus:border-primary sm:text-sm"
              />
            </div>
            {categories.length > 0 && (
              <nav
                aria-label="Catégories de la boutique"
                className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5"
                style={{ scrollbarWidth: "none" }}
              >
                <button
                  type="button"
                  onClick={() => setCategory(null)}
                  aria-pressed={category === null}
                  className={`shrink-0 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors ${category === null ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:border-primary/60 hover:text-foreground"}`}
                >
                  Tous
                </button>
                {categories.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(category === c ? null : c)}
                    aria-pressed={category === c}
                    className={`shrink-0 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors ${category === c ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:border-primary/60 hover:text-foreground"}`}
                  >
                    {c}
                  </button>
                ))}
              </nav>
            )}
            {filters.length > 1 && (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer par type">
                {filters.map((f) => (
                  <Button
                    variant={type === f.key ? "default" : "outline"}
                    key={f.key}
                    type="button"
                    onClick={() => setType(f.key)}
                    aria-pressed={type === f.key}
                    className="h-10"
                  >
                    {f.label}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}

        {visible.length ? (
          <div className="grid grid-cols-2 gap-2 sm:gap-4 md:grid-cols-4">
            {visible.map((p) => (
              <ProductTile key={p.id} product={p} shop={shop} />
            ))}
          </div>
        ) : products.length ? (
          <div className="py-16 text-center text-muted-foreground">
            <SearchX className="mx-auto mb-4 h-10 w-10" />
            <p>Aucun produit ne correspond à votre recherche.</p>
            <Button
              variant="outline"
              className="mt-5"
              onClick={() => {
                setQuery("");
                setType("all");
                setCategory(null);
              }}
            >
              Réinitialiser
            </Button>
          </div>
        ) : (
          <div className="py-16 text-center text-muted-foreground">
            <Store className="mx-auto mb-4 h-10 w-10" />
            <p>Cette boutique n'a pas encore de produit publié.</p>
            <Button asChild variant="outline" className="mt-5">
              <Link to="/store">Découvrir le catalogue</Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
