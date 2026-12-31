import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Store,
  Smartphone,
  Search,
  MapPin,
  SearchX,
  ShieldCheck,
  Download,
  LifeBuoy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InstallAppButton } from "@/components/InstallAppButton";
import { ProductTile, ShopTile } from "@/components/ShopCatalog";
import { catalogQuery } from "@/lib/shops.queries";
import { AppErrorState, AppNotFound } from "@/components/AppErrorState";
import commercePhotoImg from "@/assets/banner-business-ads.jpg";

const PAGE_SIZE = 12;

export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogQuery()),
  head: () => ({
    meta: [
      { title: "ADS Niger — Découvrez les boutiques et leurs produits" },
      {
        name: "description",
        content:
          "Explorez les boutiques des membres ADS Niger, leurs produits et leurs créations numériques. Retrouvez les vendeurs et leurs catalogues.",
      },
      { property: "og:title", content: "ADS Niger — Les boutiques à découvrir" },
      {
        property: "og:description",
        content:
          "Les commerces, les produits et les créations des membres ADS Niger, réunis au même endroit.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
  errorComponent: ({ error, reset }) => (
    <AppErrorState
      error={error instanceof Error ? error : new Error("Accueil indisponible")}
      reset={reset}
    />
  ),
  notFoundComponent: AppNotFound,
});

const steps = [
  {
    title: "Trouvez un produit",
    text: "Parcourez les boutiques, ou recherchez un produit par son nom ou sa catégorie.",
  },
  {
    title: "Discutez avec le vendeur",
    text: "Commandez via la messagerie interne ADS : indiquez votre ville de livraison et convenez des détails en toute sécurité.",
  },
  {
    title: "Recevez votre commande",
    text: "La livraison se règle avec le vendeur. Les produits numériques se téléchargent après le paiement.",
  },
];

type SortTab = "new" | "cheap";

function Index() {
  const { data } = useSuspenseQuery(catalogQuery());

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [tab, setTab] = useState<SortTab>("new");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const shopById = useMemo(() => new Map(data.shops.map((s) => [s.id, s])), [data.shops]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of data.products)
      if (p.category) counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
    return [...counts.entries()]
      .sort(
        ([a], [b]) =>
          (a === "Autre" ? 1 : 0) - (b === "Autre" ? 1 : 0) ||
          (counts.get(b) ?? 0) - (counts.get(a) ?? 0) ||
          a.localeCompare(b, "fr"),
      )
      .map(([name]) => name);
  }, [data.products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = data.products;
    if (category) list = list.filter((p) => p.category === category);
    if (q) list = list.filter((p) => (p.title ?? "").toLowerCase().includes(q));
    if (tab === "cheap") list = [...list].sort((a, b) => Number(a.price) - Number(b.price));
    return list;
  }, [data.products, query, category, tab]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, category, tab]);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleCount((count) => (count < filtered.length ? count + PAGE_SIZE : count));
        }
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [filtered.length]);

  const visible = filtered.slice(0, visibleCount);
  const filtering = query.trim() !== "" || category !== null;

  const byShop = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of data.products)
      if (p.boutique_id) map.set(p.boutique_id, (map.get(p.boutique_id) ?? 0) + 1);
    return map;
  }, [data.products]);
  const shops = data.shops.filter((s) => byShop.has(s.id)).slice(0, 6);

  return (
    <div className="ads-surface bg-background text-foreground">
      <section className="commerce-hero relative isolate overflow-hidden border-b border-border">
        <img
          src={commercePhotoImg}
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          className="absolute inset-0 -z-20 h-full w-full object-cover object-right"
        />
        <div className="commerce-hero-shade absolute inset-0 -z-10" />
        <div className="mx-auto flex min-h-[280px] max-w-7xl items-center px-3 py-8 sm:min-h-[440px] sm:px-6 sm:py-16">
          <div className="max-w-lg">
            <p className="mb-3 flex items-center gap-2 text-sm font-medium text-success sm:mb-5">
              <MapPin className="h-4 w-4" />
              Le commerce au Niger
            </p>
            <p className="mb-2 font-display text-sm font-bold uppercase tracking-[0.25em] text-[#FF6B35]">
              Apprendre · Entreprendre · Gagner
            </p>
            <h1 className="font-display text-3xl font-bold leading-tight sm:text-5xl">
              ADS Niger
              <span className="mt-2 block text-2xl font-medium sm:mt-3 sm:text-4xl">
                Les boutiques.
                <br />
                Les produits.
                <br />
                Vos découvertes.
              </span>
            </h1>
            <p className="mt-4 hidden max-w-sm text-base leading-relaxed text-muted-foreground sm:block">
              Explorez les commerces des membres et retrouvez leurs produits, dans un seul
              catalogue.
            </p>
            <div className="mt-5 flex flex-wrap gap-3 sm:mt-7">
              <Button size="lg" asChild className="h-11 sm:h-12">
                <Link to="/store">
                  Explorer le catalogue
                  <ArrowRight />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild className="h-11 sm:h-12">
                <Link to="/ma-boutique">Ouvrir ma boutique</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <div className="sticky top-16 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-3 py-3 sm:px-6 sm:py-4">
          <form role="search" onSubmit={(e) => e.preventDefault()} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground sm:left-4 sm:h-5 sm:w-5" />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Rechercher un produit"
                placeholder="Que recherchez-vous ?"
                className="h-11 bg-card pl-10 text-base sm:h-12 sm:pl-12"
              />
            </div>
          </form>
          {categories.length > 0 && (
            <nav
              aria-label="Catégories de produits"
              className="-mx-3 mt-3 flex gap-2 overflow-x-auto px-3 pb-0.5 sm:-mx-6 sm:px-6"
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
        </div>
      </div>

      <section className="mx-auto max-w-7xl px-3 py-8 sm:px-6 sm:py-10">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-bold sm:text-3xl">Les dernières découvertes</h2>
          <div
            className="flex overflow-hidden rounded-full border border-border bg-card"
            role="tablist"
            aria-label="Trier les articles"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "new"}
              onClick={() => setTab("new")}
              className={`min-h-11 px-4 text-sm font-medium transition-colors ${tab === "new" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              Nouveautés
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "cheap"}
              onClick={() => setTab("cheap")}
              className={`min-h-11 px-4 text-sm font-medium transition-colors ${tab === "cheap" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              Petits prix
            </button>
          </div>
        </div>

        {visible.length ? (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5 lg:gap-4">
              {visible.map((p) => (
                <ProductTile
                  key={p.id}
                  product={p}
                  shop={p.boutique_id ? shopById.get(p.boutique_id) : undefined}
                />
              ))}
            </div>
            <div ref={sentinelRef} aria-hidden="true" className="h-1" />
            {visibleCount < filtered.length && (
              <div className="mt-6 flex justify-center">
                <Button
                  variant="outline"
                  className="min-h-11"
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                >
                  Charger plus d'articles
                </Button>
              </div>
            )}
          </>
        ) : (
          <div className="border-y border-border py-12 text-center">
            <SearchX className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
            <p className="text-muted-foreground">
              {filtering
                ? "Aucun article ne correspond à votre recherche."
                : "Aucun article publié pour le moment."}
            </p>
            {filtering && (
              <Button
                variant="outline"
                className="mt-4 min-h-11"
                onClick={() => {
                  setQuery("");
                  setCategory(null);
                }}
              >
                Réinitialiser les filtres
              </Button>
            )}
          </div>
        )}
      </section>

      <section className="border-y border-border bg-card/30">
        <div className="mx-auto max-w-7xl px-3 py-10 sm:px-6 sm:py-12">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase text-success">
                Commerces des membres
              </p>
              <h2 className="text-2xl font-bold sm:text-3xl">Découvrez les boutiques</h2>
            </div>
            <Button variant="ghost" asChild>
              <Link to="/store">
                Toutes les boutiques
                <ArrowRight />
              </Link>
            </Button>
          </div>
          {shops.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {shops.map((s) => (
                <ShopTile
                  key={s.id}
                  shop={s}
                  count={byShop.get(s.id) ?? 0}
                  products={data.products.filter((p) => p.boutique_id === s.id)}
                />
              ))}
            </div>
          ) : (
            <div className="border-y border-border py-10">
              <Store className="mb-3 h-7 w-7 text-muted-foreground" />
              <p className="text-muted-foreground">
                Les boutiques et leurs premiers articles apparaîtront ici.
              </p>
              <Button variant="link" asChild className="mt-3 px-0">
                <Link to="/ma-boutique">
                  Ouvrir ma boutique
                  <ArrowRight />
                </Link>
              </Button>
            </div>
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

      {/* Produits numériques : paiement, livraison, réclamations */}
      <section className="border-y border-border bg-card/30">
        <div className="mx-auto max-w-7xl px-3 py-10 sm:px-6 sm:py-12">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-success">
            Produits numériques
          </p>
          <h2 className="text-2xl font-bold sm:text-3xl">Paiement, livraison et réclamations</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-card p-5">
              <ShieldCheck className="h-7 w-7 text-primary" />
              <h3 className="mt-3 font-bold">Paiement sécurisé</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Les produits numériques se règlent en toute sécurité via SasPay, le module de
                paiement intégré à la plateforme.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-5">
              <Download className="h-7 w-7 text-success" />
              <h3 className="mt-3 font-bold">Livraison immédiate</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Dès la confirmation du paiement, le fichier se télécharge directement depuis votre
                compte, sans attente.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-5">
              <LifeBuoy className="h-7 w-7 text-primary" />
              <h3 className="mt-3 font-bold">Réclamations sous 7 jours</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Produit non livré ou défectueux ? Contactez le support ADS dans les 7 jours suivant
                l'achat : nous arbitrons entre acheteur et vendeur.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-10 border-t border-border px-4 py-12 sm:px-6 md:grid-cols-2">
        <div>
          <Store className="h-7 w-7 text-primary" />
          <h2 className="mt-4 text-2xl font-bold">Votre commerce a sa place ici.</h2>
          <p className="mt-3 max-w-md leading-relaxed text-muted-foreground">
            Présentez vos produits, partagez le lien de votre boutique et recevez les commandes de
            vos clients via la messagerie interne ADS.
          </p>
          <Button variant="outline" asChild className="mt-5">
            <Link to="/ma-boutique">
              Mon espace vendeur
              <ArrowRight />
            </Link>
          </Button>
        </div>
        <div className="border-t border-border pt-8 md:border-l md:border-t-0 md:pl-10 md:pt-0">
          <Smartphone className="h-7 w-7 text-success" />
          <h2 className="mt-4 text-2xl font-bold">Retrouvez ADS sur votre téléphone.</h2>
          <p className="mb-5 mt-3 leading-relaxed text-muted-foreground">
            Vos boutiques et vos découvertes, à portée de main.
          </p>
          <InstallAppButton />
        </div>
      </section>
    </div>
  );
}
