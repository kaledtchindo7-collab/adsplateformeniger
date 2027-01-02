import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Truck, MapPin, Package, ShoppingCart, Loader2, BadgeCheck } from "lucide-react";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/_authenticated/livraison")({
  component: LivraisonPage,
});

interface Order {
  id: string;
  product_id: string;
  amount: number;
  status: string;
  created_at: string;
}

const REGIONS = ["Niamey", "Zinder", "Maradi", "Tahoua", "Agadez", "Dosso", "Tillabéri", "Diffa"];

function LivraisonPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Order[] | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("orders")
      .select("id,product_id,amount,status,created_at")
      .eq("buyer_id", user.id)
      .order("created_at", { ascending: false })
      .then(({ data }) => setRows((data ?? []) as Order[]));
  }, [user]);

  return (
    <div className="min-h-screen bg-background pb-24 text-foreground">
      <div className="px-4 pt-6 pb-8" style={{ background: "linear-gradient(135deg,#0A0F1E,#111827)" }}>
        <div className="flex items-center gap-3">
          <BackArrow />
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-success/15 text-success">
            <Truck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-black">Livraison Niger</h1>
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <MapPin className="h-3 w-3" /> Exclusif Niger · toutes régions
            </p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-3xl px-4 -mt-2 space-y-3">
        {/* Parcours de commande ADS : tout passe par le panier et la messagerie interne */}
        <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <div className="text-sm font-bold">Commander une livraison</div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Ajoutez vos produits au panier depuis le catalogue ADS : la livraison est calculée
            automatiquement et facturée <b className="text-foreground">une seule fois par
            vendeur</b> pour les produits physiques.
          </p>
          <ul className="space-y-1.5 text-sm text-muted-foreground">
            {REGIONS.map((r) => (
              <li key={r} className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-success" />
                  {r}
                </span>
                <span className="font-bold tabular-nums text-foreground">
                  {r === "Niamey" ? "1 000" : "2 500"} FCFA
                </span>
              </li>
            ))}
          </ul>
          <div className="grid gap-2 sm:grid-cols-2">
            <Link
              to="/panier"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3 text-sm font-bold text-primary-foreground transition hover:bg-primary/90 active:scale-95"
            >
              <ShoppingCart className="h-4 w-4" /> Commander via mon panier
            </Link>
            <Link
              to="/store"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border py-3 text-sm font-bold text-foreground transition hover:bg-accent active:scale-95"
            >
              <Package className="h-4 w-4" /> Parcourir les produits
            </Link>
          </div>
          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
            <BadgeCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
            Les produits numériques sont téléchargeables immédiatement après paiement — sans frais
            de livraison. Pour toute question, discutez avec le vendeur depuis la fiche produit ou
            la boutique.
          </p>
        </section>

        <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mt-4">
          Mes commandes
        </div>
        {rows === null ? (
          <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Chargement…
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
            Aucune commande pour le moment.
          </div>
        ) : (
          rows.map((o) => (
            <div
              key={o.id}
              className="flex items-center justify-between rounded-2xl border border-border bg-card p-3"
            >
              <div>
                <div className="text-xs font-mono text-muted-foreground">#{o.id.slice(0, 8)}</div>
                <div className="text-sm font-bold tabular-nums text-primary">
                  {Number(o.amount).toLocaleString("fr-FR")} FCFA
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {new Date(o.created_at).toLocaleString("fr-FR")}
                </div>
              </div>
              <span className="rounded-full border border-success/30 bg-success/15 px-2 py-0.5 text-[10px] font-bold uppercase text-success">
                {o.status}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
