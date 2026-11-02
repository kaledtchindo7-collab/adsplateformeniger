import { createFileRoute, Link, useParams, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/produits/$id")({
  component: ProductPage,
});

interface Product {
  id: string;
  title: string;
  description: string | null;
  price: number;
  image_url: string | null;
  seller_id: string;
  delegated_commission_pct: number;
  sales_count: number;
  boutique_id: string;
}

function ProductPage() {
  const { id } = useParams({ from: "/produits/$id" });
  const navigate = useNavigate();
  const { user } = useAuth();
  const [p, setP] = useState<Product | null>(null);
  const [buying, setBuying] = useState(false);

  useEffect(() => {
    supabase.from("products").select("id,title,description,price,image_url,seller_id,delegated_commission_pct,sales_count,boutique_id").eq("id", id).maybeSingle()
      .then(({ data }) => setP(data as Product | null));
  }, [id]);

  async function buy() {
    if (!user) { navigate({ to: "/auth" }); return; }
    setBuying(true);
    const { data, error } = await supabase.rpc("record_sale", { _product_id: id });
    setBuying(false);
    if (error) return toast.error(error.message);
    if ((data as { ok?: boolean })?.ok) {
      toast.success("Achat confirmé 🎉");
      navigate({ to: "/wallet" });
    }
  }

  if (!p) return <div className="min-h-screen grid place-items-center text-muted-foreground">Chargement...</div>;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Link to="/store" className="text-sm text-muted-foreground hover:underline">← Boutiques</Link>
        <div className="mt-4 grid gap-8 md:grid-cols-2">
          <div className="aspect-square rounded-2xl bg-muted/40 grid place-items-center overflow-hidden border border-border">
            {p.image_url ? (
              <img src={p.image_url} alt={p.title} className="h-full w-full object-cover" />
            ) : (
              <span className="text-6xl">📦</span>
            )}
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold">{p.title}</h1>
            <div className="mt-3 text-3xl font-extrabold text-gold">
              {Number(p.price).toLocaleString("fr-FR")} FCFA
            </div>
            <p className="mt-4 text-sm text-muted-foreground whitespace-pre-line">{p.description}</p>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                onClick={buy}
                disabled={buying || user?.id === p.seller_id}
                className="rounded-lg bg-hero px-6 py-3 text-sm font-bold text-primary-foreground shadow-elegant disabled:opacity-50"
              >
                {buying ? "..." : user?.id === p.seller_id ? "Votre produit" : "🛒 Acheter maintenant"}
              </button>
            </div>

            <div className="mt-6 rounded-xl border border-gold/40 bg-gold/5 p-4">
              <div className="text-xs uppercase tracking-widest text-gold font-bold">Vente déléguée</div>
              <div className="mt-1 text-sm">
                Vendez ce produit et gagnez <strong>{p.delegated_commission_pct}%</strong> de commission ({Number(p.price * p.delegated_commission_pct / 100).toLocaleString("fr-FR")} FCFA / vente).
              </div>
            </div>

            <div className="mt-4 text-xs text-muted-foreground">
              {p.sales_count} ventes réalisées
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
