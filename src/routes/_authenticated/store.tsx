import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Store as StoreIcon, ShoppingCart, Download } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { celebrate } from "@/components/motion";

export const Route = createFileRoute("/_authenticated/store")({
  component: StorePage,
});

interface Product {
  id: string;
  title: string;
  description: string | null;
  price: number;
  image_url: string | null;
  file_url: string | null;
  sales_count: number | null;
  category: string | null;
}

function StorePage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Product[] | null>(null);
  const [owned, setOwned] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("products")
      .select("id,title,description,price,image_url,file_url,sales_count,category")
      .eq("status", "active")
      .order("created_at", { ascending: false });
    setRows((data ?? []) as Product[]);
    if (user) {
      const { data: orders } = await supabase
        .from("orders")
        .select("product_id")
        .eq("buyer_id", user.id)
        .eq("status", "paid");
      setOwned(new Set((orders ?? []).map((o: { product_id: string }) => o.product_id)));
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  async function buy(p: Product) {
    if (!confirm(`Confirmer l'achat de "${p.title}" pour ${Number(p.price).toLocaleString("fr-FR")} FCFA ?`)) return;
    setBusy(p.id);
    const { data, error } = await supabase.rpc("record_sale", { _product_id: p.id, _reseller_id: undefined });
    setBusy(null);
    if (error) return toast.error(error.message);
    const res = data as { ok?: boolean };
    if (res?.ok) {
      celebrate();
      toast.success("Achat confirmé 🎉 Votre fichier est prêt !");
      load();
    }
  }

  function download(p: Product) {
    if (!p.file_url) {
      toast.info("Fichier bientôt disponible. Contactez le vendeur.");
      return;
    }
    window.open(p.file_url, "_blank", "noopener");
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white pb-24">
      <div className="px-4 pt-6 pb-8" style={{ background: "linear-gradient(135deg,#1E1B4B,#4C1D95)" }}>
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-orange-500"><StoreIcon className="h-5 w-5" /></div>
          <div>
            <h1 className="font-display text-xl font-black">ADS Store</h1>
            <p className="text-xs opacity-70">Produits digitaux · téléchargement immédiat après paiement</p>
          </div>
        </div>
      </div>

      <div className="px-4 -mt-4 grid grid-cols-2 gap-3">
        {rows === null ? (
          <div className="col-span-2 text-center py-10 text-slate-400 text-sm">Chargement…</div>
        ) : rows.length === 0 ? (
          <div className="col-span-2 rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center">
            <div className="font-bold">Aucun produit disponible</div>
            <p className="text-xs text-slate-400 mt-1">Les créateurs publient bientôt leurs premiers produits. À très vite !</p>
          </div>
        ) : (
          rows.map((p) => {
            const isOwned = owned.has(p.id);
            return (
              <div key={p.id} className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
                <div className="aspect-square bg-slate-800 grid place-items-center overflow-hidden relative">
                  {p.image_url ? <img src={p.image_url} alt="" className="w-full h-full object-cover" /> : <span className="text-3xl">📦</span>}
                  {isOwned && (
                    <span className="absolute top-2 right-2 rounded-full bg-emerald-500 text-white text-[9px] font-bold px-2 py-0.5">
                      ACHETÉ
                    </span>
                  )}
                </div>
                <div className="p-3">
                  <div className="text-sm font-bold truncate">{p.title}</div>
                  {p.category && <div className="text-[10px] text-slate-500 uppercase">{p.category}</div>}
                  <div className="text-orange-400 font-black text-sm mt-0.5">{Number(p.price).toLocaleString("fr-FR")} F</div>
                  {isOwned ? (
                    <button
                      onClick={() => download(p)}
                      className="mt-2 w-full inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 py-2 text-xs font-bold"
                    >
                      <Download className="h-3 w-3" /> Télécharger
                    </button>
                  ) : (
                    <button
                      disabled={busy === p.id}
                      onClick={() => buy(p)}
                      className="mt-2 w-full inline-flex items-center justify-center gap-1 rounded-lg bg-orange-500 hover:bg-orange-600 disabled:opacity-50 py-2 text-xs font-bold"
                    >
                      <ShoppingCart className="h-3 w-3" /> Acheter
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
