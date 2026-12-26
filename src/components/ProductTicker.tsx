import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Package } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface TickerProduct {
  id: string;
  title: string | null;
  price: number | null;
  image_url: string | null;
}

/**
 * Bandeau défilant des produits réels du catalogue public.
 * - Uniquement les boutiques actives et approuvées (vue `public_catalog`),
 *   avec repli sur `products_publics` si la vue n'existe pas encore.
 * - Pause au toucher / survol, masqué proprement si le catalogue est vide.
 */
export function ProductTicker() {
  const [products, setProducts] = useState<TickerProduct[] | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const pick = (d: unknown) =>
        ((d as TickerProduct[] | null) ?? []).filter((p) => p && p.id && p.title).slice(0, 12);
      // Vue sécurisée (produits des boutiques actives ET approuvées)
      const { data: view, error: e1 } = await supabase
        .from("public_catalog")
        .select("id,title,price,image_url")
        .limit(12);
      if (!cancelled && !e1 && view && view.length > 0) {
        setProducts(pick(view));
        return;
      }
      // Repli : lecture publique classique
      const { data: fallback, error: e2 } = await supabase
        .from("products_publics")
        .select("id,title,price,image_url")
        .order("created_at", { ascending: false })
        .limit(12);
      if (!cancelled && !e2) setProducts(pick(fallback));
      if (!cancelled && e1 && e2) setProducts([]);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!products || products.length === 0) return null;

  const track = [...products, ...products];

  return (
    <section
      aria-label="Produits du catalogue"
      data-paused={paused}
      className="ads-marquee-ticker relative overflow-hidden border-b border-border bg-card"
    >
      <style>{`
        @keyframes ads-ticker-scroll {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }
        .ads-ticker-track { animation: ads-ticker-scroll 55s linear infinite; }
        .ads-marquee-ticker:hover .ads-ticker-track,
        .ads-marquee-ticker:active .ads-ticker-track,
        .ads-marquee-ticker[data-paused="true"] .ads-ticker-track { animation-play-state: paused; }
        @media (prefers-reduced-motion: reduce) {
          .ads-ticker-track { animation: none; }
        }
      `}</style>

      <div
        className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r from-card to-transparent"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-card to-transparent"
        aria-hidden="true"
      />

      <div
        className="ads-ticker-track flex w-max items-stretch will-change-transform"
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
        onTouchCancel={() => setPaused(false)}
      >
        {track.map((p, i) => (
          <Link
            key={`${p.id}-${i}`}
            to="/produits/$id"
            params={{ id: p.id }}
            aria-hidden={i >= products.length}
            tabIndex={i >= products.length ? -1 : undefined}
            className="flex min-h-14 shrink-0 items-center gap-2.5 border-r border-border/60 px-4 py-2 transition-colors hover:bg-accent"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-md bg-muted">
              {p.image_url ? (
                <img
                  src={p.image_url}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
              ) : null}
              <Package className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block max-w-28 truncate text-xs font-medium text-foreground">
                {p.title}
              </span>
              <span className="block text-[11px] font-bold tabular-nums text-primary">
                {Number(p.price ?? 0).toLocaleString("fr-FR")} FCFA
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
