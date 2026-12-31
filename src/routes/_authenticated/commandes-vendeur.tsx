import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Copy,
  FileText,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  ShieldAlert,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BackArrow } from "@/components/BackArrow";
import { ChatButton } from "@/components/ChatButton";

export const Route = createFileRoute("/_authenticated/commandes-vendeur")({
  head: () => ({
    meta: [
      { title: "Commandes à livrer — ADS Niger" },
      {
        name: "description",
        content: "Suivez les commandes de vos produits physiques et les adresses de livraison.",
      },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Commandes à livrer — ADS Niger" },
      { property: "og:description", content: "Commandes vendeur et détails de livraison." },
    ],
  }),
  component: SellerOrders,
});

type Delivery = {
  city?: string;
  address?: string;
  phone?: string;
  notes?: string;
  guest_name?: string;
};
type Status = "paid" | "delivered";
interface Row {
  id: string;
  order_number: string;
  buyer_id: string | null;
  status: Status;
  amount: number;
  seller_share: number;
  delivery_fee: number;
  delivery: Delivery | null;
  created_at: string;
  product_id: string;
}

const fcfa = (n: number) => `${Number(n).toLocaleString("fr-FR")} FCFA`;

/** Numéro au format international sans « + » (227 ajouté aux numéros locaux à 8 chiffres), ou null s'il est invalide. */
function intlPhone(raw?: string | null) {
  let v = (raw ?? "").replace(/\D/g, "");
  if (v.startsWith("00")) v = v.slice(2);
  if (/^\d{8}$/.test(v)) v = `227${v}`;
  return /^[1-9]\d{7,14}$/.test(v) ? v : null;
}

async function copyAddress(d: Delivery) {
  const text = [d.guest_name, [d.city, d.address].filter(Boolean).join(" — "), d.phone]
    .filter(Boolean)
    .join("\n");
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Adresse copiée");
  } catch {
    toast.error("Copie impossible sur ce navigateur");
  }
}

function SellerOrders() {
  const { user } = useAuth();
  const userId = user?.id;
  const [rows, setRows] = useState<Row[] | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Status>("paid");

  const load = useCallback(async () => {
    if (!userId) return;
    setFailed(false);
    const { data, error } = await supabase
      .from("orders")
      .select(
        "id,order_number,buyer_id,status,amount,seller_share,delivery_fee,delivery,created_at,product_id",
      )
      .eq("seller_id", userId)
      .in("status", ["paid", "delivered"])
      .not("delivery", "is", null)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) {
      console.error(error);
      setFailed(true);
      setRows([]);
      return;
    }
    const list = ((data ?? []) as unknown as Row[]).filter((r) => r.delivery?.city);
    setRows(list);
    const ids = [...new Set(list.map((r) => r.product_id))];
    if (ids.length) {
      const { data: p } = await supabase.from("products").select("id,title").in("id", ids);
      setTitles(Object.fromEntries((p ?? []).map((x) => [x.id, x.title])));
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(
    () => ({
      paid: rows?.filter((r) => r.status === "paid").length ?? 0,
      delivered: rows?.filter((r) => r.status === "delivered").length ?? 0,
    }),
    [rows],
  );
  const visible = useMemo(() => (rows ?? []).filter((r) => r.status === tab), [rows, tab]);

  const tabs: { key: Status; label: string; count: number }[] = [
    { key: "paid", label: "À livrer", count: counts.paid },
    { key: "delivered", label: "Livrées", count: counts.delivered },
  ];

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 flex items-center gap-3">
        <BackArrow fallback="/dashboard" />
        <h1 className="font-display text-2xl font-extrabold">Commandes</h1>
      </div>

      <p className="mb-5 flex items-start gap-2 rounded-lg border border-border bg-secondary/50 p-3 text-xs leading-relaxed text-muted-foreground">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        Les coordonnées de vos clients sont confidentielles. Utilisez-les uniquement pour livrer la
        commande et ne les partagez qu'avec votre livreur.
      </p>

      <div className="mb-5 flex gap-2" role="tablist" aria-label="Statut des commandes">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${tab === t.key ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/60"}`}
          >
            {t.label}
            {rows ? ` (${t.count})` : ""}
          </button>
        ))}
      </div>

      {rows === null ? (
        <div className="grid gap-3" role="status" aria-label="Chargement des commandes">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-3 rounded-xl border border-border bg-card p-4">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/3" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        </div>
      ) : failed ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 p-6 text-center text-sm"
        >
          <p>Impossible de charger les commandes.</p>
          <Button
            type="button"
            variant="outline"
            className="mt-4"
            onClick={() => {
              setRows(null);
              void load();
            }}
          >
            <RefreshCw className="h-4 w-4" />
            Réessayer
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center">
          <Package className="mx-auto mb-3 h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">
            {tab === "paid"
              ? "Aucune commande à livrer pour le moment."
              : "Aucune commande livrée pour le moment."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {visible.map((r) => {
            const d = r.delivery!;
            const num = intlPhone(d.phone);
            return (
              <article
                key={r.id}
                className="space-y-4 rounded-xl border border-border bg-card p-4 text-sm shadow-sm"
              >
                <header className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="break-words font-semibold">
                      {titles[r.product_id] ?? "Produit"}
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Commande n° {r.order_number}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <time dateTime={r.created_at} className="block text-xs text-muted-foreground">
                      {new Date(r.created_at).toLocaleString("fr-FR", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </time>
                    {r.status === "delivered" && (
                      <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Livrée
                      </span>
                    )}
                  </div>
                </header>

                <dl className="space-y-2">
                  {d.guest_name && (
                    <div className="flex gap-2">
                      <dt className="sr-only">Client</dt>
                      <User
                        className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <dd className="break-words">{d.guest_name}</dd>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <dt className="sr-only">Adresse</dt>
                    <MapPin
                      className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <dd className="break-words">
                      {d.city}
                      {d.address ? ` — ${d.address}` : ""}
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="sr-only">Téléphone</dt>
                    <Phone
                      className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <dd className="break-words">{d.phone || "Non renseigné"}</dd>
                  </div>
                  {d.notes && (
                    <div className="flex gap-2">
                      <dt className="sr-only">Remarques</dt>
                      <FileText
                        className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <dd className="whitespace-pre-wrap break-words text-muted-foreground">
                        {d.notes}
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="grid grid-cols-3 gap-2 rounded-lg bg-secondary/50 p-3 text-center">
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Montant
                    </div>
                    <div className="mt-0.5 text-xs font-semibold tabular-nums sm:text-sm">
                      {fcfa(r.amount)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Livraison
                    </div>
                    <div className="mt-0.5 text-xs font-semibold tabular-nums sm:text-sm">
                      {fcfa(r.delivery_fee)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Votre gain
                    </div>
                    <div className="mt-0.5 text-xs font-semibold tabular-nums text-success sm:text-sm">
                      {fcfa(r.seller_share)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {r.buyer_id ? (
                    <ChatButton
                      otherUserId={r.buyer_id}
                      productId={r.product_id}
                      label="Discuter"
                      className="flex-1"
                    />
                  ) : null}
                  {num && (
                    <Button
                      asChild
                      variant={r.buyer_id ? "outline" : "default"}
                      className={r.buyer_id ? undefined : "flex-1"}
                    >
                      <a href={`tel:+${num}`}>
                        <Phone className="h-4 w-4" />
                        Appeler
                      </a>
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Copier l'adresse de livraison"
                    title="Copier l'adresse"
                    onClick={() => copyAddress(d)}
                  >
                    <Copy />
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
