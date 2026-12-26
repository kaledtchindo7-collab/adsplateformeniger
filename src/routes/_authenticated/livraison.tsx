import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Truck, MapPin, MessageCircle } from "lucide-react";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/_authenticated/livraison")({
  component: LivraisonPage,
});

interface Order { id: string; product_id: string; amount: number; status: string; created_at: string; }

const REGIONS = ["Niamey", "Zinder", "Maradi", "Tahoua", "Agadez", "Dosso", "Tillabéri", "Diffa"];
const WA_NUMBER = "22787379715";

function LivraisonPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Order[] | null>(null);
  const [region, setRegion] = useState(REGIONS[0]);
  const [product, setProduct] = useState("");
  const [details, setDetails] = useState("");
  const [address, setAddress] = useState("");

  useEffect(() => {
    if (!user) return;
    supabase.from("orders").select("id,product_id,amount,status,created_at")
      .eq("buyer_id", user.id).order("created_at", { ascending: false })
      .then(({ data }) => setRows((data ?? []) as Order[]));
  }, [user]);

  const waMessage = [
    "🛒 *Nouvelle commande ADS*",
    "",
    `👤 Client : ${user?.email ?? "-"}`,
    `📍 Région : ${region} (Niger, +227)`,
    address ? `🏠 Adresse : ${address}` : "",
    product ? `📦 Produit : ${product}` : "",
    details ? `📝 Détails : ${details}` : "",
  ].filter(Boolean).join("\n");

  const waLink = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(waMessage)}`;

  return (
    <div className="min-h-screen bg-[#0A0F1E] text-white pb-24">
      <div className="px-4 pt-6 pb-8" style={{ background: "linear-gradient(135deg,#0A0F1E,#111827)" }}>
        <div className="flex items-center gap-3">
          <BackArrow />
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-600"><Truck className="h-5 w-5" /></div>
          <div>
            <h1 className="font-display text-xl font-black">Livraison Niger</h1>
            <p className="text-xs opacity-70 flex items-center gap-1"><MapPin className="h-3 w-3" /> Exclusif Niger · toutes régions</p>
          </div>
        </div>
      </div>

      <div className="px-4 -mt-2 space-y-3">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
          <div className="text-sm font-bold">Nouvelle commande</div>

          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Pays</label>
            <div className="mt-1 rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm font-semibold flex items-center gap-2">
              Niger <span className="text-xs text-slate-500">(+227)</span>
              <span className="ml-auto text-[10px] rounded-full bg-emerald-500/20 text-emerald-400 px-2 py-0.5">Verrouillé</span>
            </div>
          </div>

          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Région</label>
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
            >
              {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>

          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Adresse (quartier / rue)</label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Ex : Quartier Yantala, Rue YN-123"
              className="mt-1 w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Produit</label>
            <input
              value={product}
              onChange={(e) => setProduct(e.target.value)}
              placeholder="Nom du produit / service"
              className="mt-1 w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Détails</label>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Quantité, précisions…"
              rows={3}
              className="mt-1 w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm"
            />
          </div>

          <a
            href={waLink}
            target="_blank" rel="noreferrer"
            className="mt-1 flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 py-3 text-sm font-bold"
          >
            <MessageCircle className="h-4 w-4" /> Commander sur WhatsApp
          </a>
          <p className="text-[10px] text-center text-slate-500">
            Les produits digitaux sont téléchargeables immédiatement depuis « ADS Store ».
          </p>
        </div>

        <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mt-4">Mes commandes</div>
        {rows === null ? (
          <div className="text-center py-6 text-slate-500 text-sm">Chargement…</div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
            Aucune commande pour le moment.
          </div>
        ) : (
          rows.map((o) => (
            <div key={o.id} className="rounded-2xl bg-slate-900 border border-slate-800 p-3 flex items-center justify-between">
              <div>
                <div className="text-xs font-mono text-slate-400">#{o.id.slice(0, 8)}</div>
                <div className="text-sm font-bold text-orange-400">{Number(o.amount).toLocaleString("fr-FR")} F</div>
                <div className="text-[10px] text-slate-500">{new Date(o.created_at).toLocaleString("fr-FR")}</div>
              </div>
              <span className="text-[10px] font-bold uppercase rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2 py-0.5">
                {o.status}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
