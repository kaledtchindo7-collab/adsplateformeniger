import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, MapPin, Phone, MessageCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_authenticated/commandes-vendeur")({
  head: () => ({ meta: [
    { title: "Commandes à livrer — ADS Niger" },
    { name: "description", content: "Suivez les commandes de vos produits physiques et les adresses de livraison." },
    { property: "og:title", content: "Commandes à livrer — ADS Niger" },
    { property: "og:description", content: "Commandes vendeur et détails de livraison." },
  ] }),
  component: SellerOrders,
});

type Delivery = { city?: string; address?: string; phone?: string; notes?: string; guest_name?: string };
interface Row { id: string; order_number: string; amount: number; seller_share: number; delivery_fee: number; delivery: Delivery | null; created_at: string; product_id: string }

function SellerOrders() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase.from("orders").select("id,order_number,amount,seller_share,delivery_fee,delivery,created_at,product_id")
        .eq("seller_id", user.id).not("delivery", "is", null).order("created_at", { ascending: false }).limit(100);
      const list = ((data ?? []) as unknown as Row[]).filter((r) => r.delivery?.city);
      setRows(list);
      const ids = [...new Set(list.map((r) => r.product_id))];
      if (ids.length) {
        const { data: p } = await supabase.from("products").select("id,title").in("id", ids);
        setTitles(Object.fromEntries((p ?? []).map((x) => [x.id, x.title])));
      }
    })();
  }, [user]);

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <div className="flex items-center gap-2 mb-6">
        <button onClick={() => window.history.back()} aria-label="Retour" className="grid h-10 w-10 place-items-center rounded-full border border-border bg-card"><ArrowLeft className="h-5 w-5" /></button>
        <h1 className="font-display text-2xl font-extrabold">Commandes à livrer</h1>
      </div>
      {rows === null ? <p className="text-sm text-muted-foreground">Chargement…</p> : rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">Aucune commande à livrer pour le moment.</div>
      ) : (
        <div className="grid gap-3">
          {rows.map((r) => {
            const d = r.delivery!;
            const tel = (d.phone ?? "").replace(/\D/g, "");
            const wa = tel.length === 8 ? `227${tel}` : tel;
            return (
              <div key={r.id} className="rounded-xl border border-border bg-card/60 p-4 space-y-2 text-sm">
                <div className="flex justify-between gap-2"><span className="font-bold">{titles[r.product_id] ?? "Produit"}</span><span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString("fr-FR")}</span></div>
                {d.guest_name && <div>👤 {d.guest_name}</div>}
                <div className="flex gap-2"><MapPin className="h-4 w-4 shrink-0" /> {d.city} — {d.address}</div>
                <div className="flex gap-2"><Phone className="h-4 w-4 shrink-0" /> {d.phone}</div>
                {d.notes && <div className="text-muted-foreground">📝 {d.notes}</div>}
                <div className="text-xs text-muted-foreground">Total payé {Number(r.amount).toLocaleString("fr-FR")} FCFA · dont livraison {Number(r.delivery_fee).toLocaleString("fr-FR")} · votre gain {Number(r.seller_share).toLocaleString("fr-FR")} FCFA</div>
                <div className="flex gap-2 pt-1">
                  <a href={`tel:${d.phone}`} className="flex-1 rounded-lg border border-border py-2 text-center font-semibold">Appeler</a>
                  <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 py-2 font-semibold text-primary-foreground"><MessageCircle className="h-4 w-4" /> WhatsApp</a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
