import { createFileRoute, Link } from "@tanstack/react-router";
import { ShoppingCart, Package, ArrowRight, Trash } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { useCart } from "@/lib/cart";
import { fmtFcfa } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/panier")({
  component: PanierPage,
});

function PanierPage() {
  const { items, total, remove, clear } = useCart();

  return (
    <div className="min-h-screen bg-background">
      <PageHeader title="Mon panier" />

      <div className="mx-auto max-w-5xl px-4 py-4">
        {items.length === 0 ? (
          <div className="mt-10 flex flex-col items-center gap-4 text-center">
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-card text-muted-foreground">
              <ShoppingCart className="h-8 w-8" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-foreground">Votre panier est vide</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Parcourez le catalogue et ajoutez des produits à votre panier.
              </p>
            </div>
            <Link
              to="/store"
              className="mt-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90"
            >
              Voir les produits
            </Link>
          </div>
        ) : (
          <>
            <ul className="space-y-2.5">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3"
                >
                  <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted">
                    {item.image_url ? (
                      <img src={item.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <Package className="h-6 w-6 text-muted-foreground" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-foreground">{item.title}</div>
                    <div className="text-sm font-bold tabular-nums text-primary">{fmtFcfa(item.price)}</div>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1.5">
                    <Link
                      to="/produits/$id"
                      params={{ id: item.id }}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:bg-primary/90"
                    >
                      Payer <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => remove(item.id)}
                      aria-label={`Retirer ${item.title} du panier`}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-muted-foreground transition hover:border-destructive/60 hover:text-destructive"
                    >
                      <Trash className="h-3.5 w-3.5" />Retirer
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-4 flex items-center justify-between rounded-2xl border border-border bg-card p-4">
              <span className="text-sm font-semibold text-muted-foreground">Total du panier</span>
              <span className="font-display text-xl font-black tabular-nums text-foreground">{fmtFcfa(total)}</span>
            </div>

            <button
              type="button"
              onClick={clear}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-border px-4 py-2.5 text-xs font-semibold text-muted-foreground transition hover:border-destructive/60 hover:text-destructive"
            >
              <Trash className="h-4 w-4" />Vider le panier
            </button>

            <p className="mt-3 text-center text-[11px] text-muted-foreground">
              Le paiement de chaque produit se fait en toute sécurité depuis sa fiche produit.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
