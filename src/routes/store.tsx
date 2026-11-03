import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ArrowLeft, Eye, Link2, Star, Store as StoreIcon } from "lucide-react";

export const Route = createFileRoute("/store")({
  head: () => ({
    meta: [
      { title: "ADS Store — Produits digitaux au Niger" },
      { name: "description", content: "Achetez e-books, formations et produits digitaux des membres ADS, par Airtel Money ou solde ADS, sans créer de compte." },
      { property: "og:title", content: "ADS Store — Produits digitaux au Niger" },
      { property: "og:description", content: "Catalogue public des produits ADS, avis clients et paiement Mobile Money." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: StorePage,
});

interface Product { id: string; title: string; price: number; image_url: string | null; sales_count: number; views_count: number; category: string | null }

function StorePage() {
  const router = useRouter();
  const [rows, setRows] = useState<Product[] | null>(null);
  const [ratings, setRatings] = useState<Record<string, { sum: number; n: number }>>({});
  const [cat, setCat] = useState<string | null>(null);

  useEffect(() => {
    supabase.from("products_publics").select("id,title,price,image_url,sales_count,views_count,category")
      .order("created_at", { ascending: false })
      .then(({ data }) => setRows((data ?? []) as Product[]));
    supabase.from("product_reviews").select("product_id,rating").then(({ data }) => {
      const m: Record<string, { sum: number; n: number }> = {};
      (data ?? []).forEach((r) => { const x = (m[r.product_id] ??= { sum: 0, n: 0 }); x.sum += r.rating; x.n++; });
      setRatings(m);
    });
  }, []);

  const cats = Array.from(new Set((rows ?? []).map((p) => p.category).filter(Boolean))) as string[];
  const shown = (rows ?? []).filter((p) => !cat || p.category === cat);

  function share() {
    const url = `${window.location.origin}/store`;
    navigator.clipboard?.writeText(url).then(() => toast.success("Lien copié"), () => toast.info(url));
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-24">
      <div className="px-4 pt-4 pb-6 bg-card border-b border-border">
        <div className="flex items-center gap-3">
          <button onClick={() => (window.history.length > 1 ? router.history.back() : router.navigate({ to: "/" }))} aria-label="Retour" className="rounded-lg bg-muted p-2"><ArrowLeft className="h-5 w-5" /></button>
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground"><StoreIcon className="h-5 w-5" /></div>
          <div>
            <h1 className="font-display text-xl font-black">ADS Store</h1>
            <p className="text-xs text-muted-foreground">Achat sans compte · Airtel Money ou solde ADS</p>
          </div>
          <button onClick={share} aria-label="Copier le lien" className="ml-auto rounded-lg bg-muted p-2"><Link2 className="h-4 w-4" /></button>
        </div>
        {cats.length > 0 && (
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            <button onClick={() => setCat(null)} className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${!cat ? "bg-primary text-primary-foreground" : "bg-muted"}`}>Tous</button>
            {cats.map((c) => (
              <button key={c} onClick={() => setCat(c)} className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${cat === c ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{c}</button>
            ))}
          </div>
        )}
      </div>

      <div className="px-4 mt-4 grid grid-cols-2 md:grid-cols-4 gap-3 max-w-6xl mx-auto">
        {rows === null ? (
          <div className="col-span-full text-center py-10 text-muted-foreground text-sm">Chargement…</div>
        ) : shown.length === 0 ? (
          <div className="col-span-full rounded-2xl bg-card border border-border p-8 text-center">
            <div className="font-bold">Aucun produit pour le moment</div>
            <p className="text-xs text-muted-foreground mt-1">Les vendeurs publient bientôt leurs produits.</p>
            <Link to="/produits" className="mt-4 inline-block rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground">Vendre un produit</Link>
          </div>
        ) : shown.map((p) => {
          const r = ratings[p.id];
          return (
            <Link key={p.id} to="/produits/$id" params={{ id: p.id }} className="rounded-2xl bg-card border border-border overflow-hidden">
              <div className="aspect-square bg-muted grid place-items-center overflow-hidden">
                {p.image_url ? <img src={p.image_url} alt={p.title} loading="lazy" className="w-full h-full object-cover" /> : <span className="text-3xl">📦</span>}
              </div>
              <div className="p-3">
                <div className="text-sm font-bold truncate">{p.title}</div>
                <div className="text-primary font-black text-sm mt-0.5">{Number(p.price).toLocaleString("fr-FR")} FCFA</div>
                <div className="mt-1 flex items-center gap-2 text-[10px] text-muted-foreground">
                  <span className="inline-flex items-center gap-0.5"><Star className="h-3 w-3 fill-current text-primary" />{r ? (r.sum / r.n).toFixed(1) : "—"} ({r?.n ?? 0})</span>
                  <span className="inline-flex items-center gap-0.5"><Eye className="h-3 w-3" />{p.views_count}</span>
                  <span>{p.sales_count} ventes</span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
