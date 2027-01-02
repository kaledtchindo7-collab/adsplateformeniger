import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  ShoppingCart,
  Package,
  Trash,
  Minus,
  Plus,
  Loader2,
  RefreshCw,
  Store,
  Truck,
  ShieldCheck,
  AlertTriangle,
  BadgeCheck,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { ChatButton } from "@/components/ChatButton";
import { useCart, groupBySeller, cartSubtotal, deliveryZoneForCity } from "@/lib/cart";
import { fmtFcfa } from "@/lib/format";
import { catalogQuery } from "@/lib/shops.queries";
import { useAuth } from "@/hooks/use-auth";
import { sendSaleEmails } from "@/lib/member-emails.functions";

export const Route = createFileRoute("/_authenticated/panier")({
  head: () => ({
    meta: [{ title: "Mon panier — ADS Niger" }],
  }),
  component: PanierPage,
});

const REGIONS = [
  { name: "Niamey", fee: 1000 },
  { name: "Zinder", fee: 2500 },
  { name: "Maradi", fee: 2500 },
  { name: "Tahoua", fee: 2500 },
  { name: "Agadez", fee: 2500 },
  { name: "Dosso", fee: 2500 },
  { name: "Tillabéri", fee: 2500 },
  { name: "Diffa", fee: 2500 },
];

function PanierPage() {
  const cart = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const sendSaleMail = useServerFn(sendSaleEmails);
  const { data: catalog, refetch } = useQuery({ ...catalogQuery(), staleTime: 0 });
  const [region, setRegion] = useState("Niamey");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const zone = deliveryZoneForCity(region);
  const groups = useMemo(() => groupBySeller(cart.items, zone), [cart.items, zone]);
  const subtotal = cartSubtotal(cart.items);
  const deliveryTotal = groups.reduce((sum, g) => sum + g.deliveryFee, 0);
  const total = subtotal + deliveryTotal;
  const hasPhysical = groups.some((g) => g.hasPhysical);

  /**
   * À l'ouverture du panier : prix et disponibilités TOUJOURS revérifiés depuis
   * products_publics — un prix stocké en localStorage n'est jamais une source
   * de confiance. Les articles disparus ou en rupture sont retirés du panier.
   */
  useEffect(() => {
    if (!catalog || cart.items.length === 0) return;
    let removed = 0;
    let priceChanged = 0;
    for (const item of cart.items) {
      const fresh = catalog.products.find((p) => p.id === item.id);
      if (!fresh || (fresh.stock_qty != null && fresh.stock_qty <= 0)) {
        cart.remove(item.id);
        removed++;
        continue;
      }
      const next = {
        ...item,
        title: fresh.title ?? item.title,
        price: Number(fresh.price ?? 0),
        image_url: fresh.image_url,
        stock_qty: fresh.stock_qty ?? null,
        product_type: fresh.product_type === "physical" ? ("physical" as const) : ("digital" as const),
        seller_id: fresh.seller_id ?? item.seller_id,
        shop_id: fresh.boutique_id ?? item.shop_id ?? null,
        shop_name:
          catalog.shops.find((s) => s.id === fresh.boutique_id)?.name ?? item.shop_name ?? null,
      };
      if (next.price !== item.price) priceChanged++;
      cart.updateItem(next);
    }
    if (removed > 0)
      toast.info(
        `${removed} article${removed > 1 ? "s" : ""} indisponible${removed > 1 ? "s" : ""} retiré${removed > 1 ? "s" : ""} du panier`,
      );
    else if (priceChanged > 0) toast.info("Prix actualisés selon les boutiques");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog]);

  /** Actualisation manuelle des prix et disponibilités depuis la base. */
  async function refreshPrices() {
    if (syncing) return;
    setSyncing(true);
    try {
      await refetch();
      toast.success("Prix et disponibilités actualisés");
    } catch {
      toast.error("Actualisation impossible. Vérifiez votre connexion.");
    } finally {
      setSyncing(false);
    }
  }

  async function checkout() {
    if (busy || cart.items.length === 0) return;
    if (!user) {
      toast.info("Connectez-vous pour finaliser votre commande.");
      navigate({ to: "/auth" });
      return;
    }
    if (hasPhysical) {
      if (address.trim().length < 3) return toast.error("Indiquez votre quartier / point de repère");
      if (phone.replace(/\D/g, "").length < 8)
        return toast.error("Téléphone de livraison invalide (8 chiffres minimum)");
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("checkout_cart", {
        _items: cart.items.map((i) => ({ product_id: i.id, quantity: i.quantity })),
        _delivery: hasPhysical
          ? {
              city: region,
              address: address.trim(),
              phone: phone.trim(),
              ...(notes.trim() ? { notes: notes.trim() } : {}),
            }
          : null,
      });
      if (error) throw new Error(error.message);
      const result = data as { ok?: boolean; orders?: string[] } | null;
      if (!result?.ok) throw new Error("Commande impossible. Réessayez.");
      cart.clear();
      toast.success(`Commande confirmée — ${fmtFcfa(total)}`);
      // Emails vendeur + acheteur — meilleure effort, jamais bloquant.
      for (const orderId of result.orders ?? []) {
        void sendSaleMail({ data: { orderId } }).catch(() => {});
      }
      navigate({ to: "/suivi" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Commande impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        title="Mon panier"
        action={
          cart.items.length > 0 ? (
            <button
              type="button"
              onClick={() => void refreshPrices()}
              disabled={syncing}
              aria-label="Actualiser les prix et disponibilités"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold text-muted-foreground transition hover:bg-accent hover:text-foreground disabled:opacity-50"
            >
              {syncing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Actualiser
            </button>
          ) : undefined
        }
      />

      <div className="mx-auto max-w-5xl px-4 py-4 pb-28">
        {cart.items.length === 0 ? (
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
            {/* Articles groupés par boutique / vendeur */}
            <div className="space-y-3">
              {groups.map((group) => (
                <section
                  key={group.sellerId}
                  aria-label={`Articles de ${group.shopName ?? "ce vendeur"}`}
                  className="overflow-hidden rounded-2xl border border-border bg-card"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                        <Store className="h-3.5 w-3.5 shrink-0 text-success" />
                        <span className="truncate">{group.shopName ?? "Vendeur ADS"}</span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {group.items.length} article{group.items.length > 1 ? "s" : ""}
                        {group.hasPhysical ? " · livraison à convenir" : " · numérique"}
                      </p>
                    </div>
                    <ChatButton
                      compact
                      otherUserId={group.sellerId}
                      shopId={group.shopId}
                      label="Discuter"
                      className="shrink-0"
                    />
                  </div>

                  <ul>
                    {group.items.map((item) => {
                      const stockLeft = item.stock_qty ?? null;
                      const capped =
                        item.product_type === "physical" && stockLeft != null && item.quantity >= stockLeft;
                      const lowStock =
                        item.product_type === "physical" && stockLeft != null && stockLeft > 0 && stockLeft <= 3;
                      return (
                        <li
                          key={item.id}
                          className="flex gap-3 border-b border-border/60 p-3.5 last:border-b-0"
                        >
                          <Link
                            to="/produits/$id"
                            params={{ id: item.id }}
                            className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted"
                            aria-hidden="true"
                          >
                            {item.image_url ? (
                              <img
                                src={item.image_url}
                                alt=""
                                className="h-full w-full object-cover"
                                loading="lazy"
                              />
                            ) : (
                              <Package className="h-6 w-6 text-muted-foreground" />
                            )}
                          </Link>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <Link
                                to="/produits/$id"
                                params={{ id: item.id }}
                                className="min-w-0 break-words text-sm font-semibold text-foreground hover:text-primary"
                              >
                                {item.title}
                              </Link>
                              <button
                                type="button"
                                onClick={() => cart.remove(item.id)}
                                aria-label={`Retirer ${item.title} du panier`}
                                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                              >
                                <Trash className="h-4 w-4" />
                              </button>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {fmtFcfa(item.price)} l'unité
                              {item.product_type === "digital" ? " · numérique" : ""}
                            </p>
                            {(lowStock || capped) && (
                              <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-amber-500">
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                {capped
                                  ? "Stock maximum atteint pour ce vendeur"
                                  : `Stock bientôt épuisé : ${stockLeft} restant${stockLeft > 1 ? "s" : ""}`}
                              </p>
                            )}
                            <div className="mt-2 flex items-center justify-between gap-2">
                              <div className="inline-flex items-center overflow-hidden rounded-lg border border-border">
                                <button
                                  type="button"
                                  onClick={() => cart.decrement(item.id)}
                                  aria-label="Retirer un exemplaire"
                                  className="grid h-9 w-9 place-items-center text-muted-foreground transition hover:bg-accent hover:text-foreground"
                                >
                                  <Minus className="h-4 w-4" />
                                </button>
                                <span
                                  aria-live="polite"
                                  className="grid h-9 min-w-9 place-items-center border-x border-border bg-background px-1 text-sm font-bold tabular-nums text-foreground"
                                >
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => cart.increment(item.id)}
                                  disabled={
                                    item.product_type === "digital" ||
                                    (stockLeft != null && item.quantity >= stockLeft)
                                  }
                                  aria-label="Ajouter un exemplaire"
                                  className="grid h-9 w-9 place-items-center text-muted-foreground transition hover:bg-accent hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent"
                                >
                                  <Plus className="h-4 w-4" />
                                </button>
                              </div>
                              <span className="text-sm font-bold tabular-nums text-primary">
                                {fmtFcfa(item.price * item.quantity)}
                              </span>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="flex items-center justify-between gap-2 border-t border-border bg-muted/30 px-3.5 py-2 text-[11px] font-medium text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Truck className="h-3.5 w-3.5 text-success" />
                      Livraison de ce vendeur
                    </span>
                    <span className="tabular-nums">
                      {group.deliveryFee > 0
                        ? fmtFcfa(group.deliveryFee)
                        : "Offerte (produits numériques)"}
                    </span>
                  </div>
                </section>
              ))}
            </div>

            {/* Récapitulatif */}
            <section
              aria-label="Récapitulatif de la commande"
              className="mt-4 rounded-2xl border border-border bg-card p-4"
            >
              <h2 className="font-display text-base font-bold text-foreground">Récapitulatif</h2>

              {hasPhysical && (
                <div className="mt-3 space-y-2 rounded-xl border border-border bg-muted/20 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                    <Truck className="h-4 w-4 text-success" /> Livraison
                  </p>
                  <label htmlFor="cart-region" className="block text-[11px] font-semibold text-muted-foreground">
                    Zone de livraison
                  </label>
                  <select
                    id="cart-region"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground"
                  >
                    {REGIONS.map((r) => (
                      <option key={r.name} value={r.name}>
                        {r.name} — {r.fee.toLocaleString("fr-FR")} FCFA
                      </option>
                    ))}
                  </select>
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    maxLength={200}
                    placeholder="Quartier et point de repère"
                    aria-label="Adresse de livraison"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    inputMode="tel"
                    maxLength={20}
                    placeholder="Téléphone pour le livreur"
                    aria-label="Téléphone de livraison"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    maxLength={300}
                    placeholder="Instructions (facultatif)"
                    aria-label="Instructions de livraison"
                    rows={2}
                    className="min-h-14 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                  <p className="text-[10px] leading-relaxed text-muted-foreground">
                    Frais facturés une seule fois par vendeur (produits physiques uniquement).
                    Les produits numériques sont toujours à 0 FCFA de livraison.
                  </p>
                </div>
              )}

              <div className="mt-3 space-y-1.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Sous-total articles</span>
                  <span className="font-semibold tabular-nums text-foreground">{fmtFcfa(subtotal)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    Livraison{hasPhysical ? ` (${region === "Niamey" ? "Niamey" : "régions"})` : ""}
                  </span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {fmtFcfa(deliveryTotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-border pt-2">
                  <span className="font-bold text-foreground">Total</span>
                  <span className="font-display text-xl font-black tabular-nums text-foreground">
                    {fmtFcfa(total)}
                  </span>
                </div>
              </div>

              {user ? (
                <button
                  type="button"
                  onClick={() => void checkout()}
                  disabled={busy || cart.items.length === 0}
                  className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-bold text-primary-foreground transition hover:bg-primary/90 active:scale-95 disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <BadgeCheck className="h-5 w-5" />}
                  {busy ? "Validation de la commande…" : "Commander et payer avec mon solde"}
                </button>
              ) : (
                <Link
                  to="/auth"
                  className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-bold text-primary-foreground"
                >
                  Se connecter pour commander
                </Link>
              )}

              <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                Prix, stocks et frais de livraison systématiquement revérifiés côté serveur au
                moment de la commande : le panier mémorisé ne sert qu'à choisir vos articles.
              </p>

              <button
                type="button"
                onClick={() => cart.clear()}
                disabled={busy}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-border px-4 py-2.5 text-xs font-semibold text-muted-foreground transition hover:border-destructive/60 hover:text-destructive disabled:opacity-50"
              >
                <Trash className="h-4 w-4" />
                Vider le panier
              </button>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
