import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { Users, Plus } from "lucide-react";

export const Route = createFileRoute("/_authenticated/createurs")({
  component: CreatorsPage,
});

interface Formation { id: string; titre: string; prix: number; statut: string; }

function CreatorsPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Formation[]>([]);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ titre: "", description: "", prix: "", prix_promo: "", niveau: "debutant", cover_url: "", url_stockage: "", countdown_end: "" });

  const load = () => user && supabase
    .from("formations").select("id,titre,prix,statut")
    .eq("creator_id", user.id).order("created_at", { ascending: false })
    .then(({ data }) => setRows((data ?? []) as Formation[]));

  useEffect(() => { load(); }, [user]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!form.titre || !form.prix) return toast.error("Titre et prix requis");
    setBusy(true);
    const { error } = await supabase.from("formations").insert({
      creator_id: user.id,
      titre: form.titre,
      description: form.description || null,
      cover_url: form.cover_url || null,
      url_stockage: form.url_stockage || null,
      prix: Number(form.prix),
      prix_promo: form.prix_promo ? Number(form.prix_promo) : null,
      niveau: form.niveau,
      countdown_end: form.countdown_end ? new Date(form.countdown_end).toISOString() : null,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Formation publiée ✓ (validation automatique)");
    setForm({ titre: "", description: "", prix: "", prix_promo: "", niveau: "debutant", cover_url: "", url_stockage: "", countdown_end: "" });
    setShow(false);
    load();
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white pb-24">
      <div className="px-4 pt-6 pb-8" style={{ background: "linear-gradient(135deg,#1E1B4B,#4C1D95)" }}>
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-purple-600"><Users className="h-5 w-5" /></div>
          <div>
            <h1 className="font-display text-xl font-black">Espace créateurs</h1>
            <p className="text-xs opacity-70">Publiez et monétisez vos formations</p>
          </div>
        </div>
      </div>

      <div className="px-4 -mt-2 space-y-3">
        <button onClick={() => setShow(v => !v)} className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-orange-500 py-3 font-bold text-sm">
          <Plus className="h-4 w-4" /> {show ? "Fermer" : "Publier une formation"}
        </button>

        {show && (
          <form onSubmit={submit} className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2">
            <input required placeholder="Titre" value={form.titre} onChange={(e) => setForm({ ...form, titre: e.target.value })} className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm" />
            <textarea placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm min-h-20" />
            <div className="grid grid-cols-2 gap-2">
              <input required type="number" placeholder="Prix FCFA" value={form.prix} onChange={(e) => setForm({ ...form, prix: e.target.value })} className="rounded-lg bg-slate-800 px-3 py-2 text-sm" />
              <input type="number" placeholder="Prix promo (opt.)" value={form.prix_promo} onChange={(e) => setForm({ ...form, prix_promo: e.target.value })} className="rounded-lg bg-slate-800 px-3 py-2 text-sm" />
            </div>
            <select value={form.niveau} onChange={(e) => setForm({ ...form, niveau: e.target.value })} className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm">
              <option value="debutant">Débutant</option>
              <option value="intermediaire">Intermédiaire</option>
              <option value="avance">Avancé</option>
            </select>
            <input placeholder="URL image de couverture" value={form.cover_url} onChange={(e) => setForm({ ...form, cover_url: e.target.value })} className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm" />
            <input placeholder="URL fichier principal (PDF/MP4/MP3/ZIP)" value={form.url_stockage} onChange={(e) => setForm({ ...form, url_stockage: e.target.value })} className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm" />
            <label className="block text-xs text-slate-400">Fin promo (optionnel)</label>
            <input type="datetime-local" value={form.countdown_end} onChange={(e) => setForm({ ...form, countdown_end: e.target.value })} className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm" />
            <button disabled={busy} className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-bold disabled:opacity-50">
              {busy ? "Publication…" : "Publier maintenant"}
            </button>
          </form>
        )}

        <div className="text-xs font-bold uppercase tracking-wider text-slate-400 pt-2">Mes publications</div>
        {rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
            Aucune formation publiée.
          </div>
        ) : rows.map((r) => (
          <div key={r.id} className="rounded-2xl bg-slate-900 border border-slate-800 p-3 flex items-center justify-between">
            <div>
              <div className="text-sm font-bold">{r.titre}</div>
              <div className="text-xs text-orange-400 font-black">{Number(r.prix).toLocaleString("fr-FR")} F</div>
            </div>
            <span className="text-[10px] font-bold uppercase rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2 py-0.5">{r.statut}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
