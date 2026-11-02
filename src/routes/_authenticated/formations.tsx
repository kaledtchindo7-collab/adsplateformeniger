import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { GraduationCap, Clock, Sparkles } from "lucide-react";

export const Route = createFileRoute("/_authenticated/formations")({
  component: FormationsPage,
});

interface Formation {
  id: string;
  titre: string;
  description: string | null;
  cover_url: string | null;
  prix: number;
  prix_promo: number | null;
  countdown_end: string | null;
  niveau: string | null;
}

function Countdown({ end }: { end: string }) {
  const [t, setT] = useState(() => Math.max(0, +new Date(end) - Date.now()));
  useEffect(() => {
    const i = setInterval(() => setT(Math.max(0, +new Date(end) - Date.now())), 1000);
    return () => clearInterval(i);
  }, [end]);
  if (t <= 0) return null;
  const s = Math.floor(t / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return (
    <div className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 border border-red-500/40 px-2 py-0.5 text-[10px] font-bold text-red-400">
      <Clock className="h-3 w-3" /> {d}j {h}h {m}m {sec}s
    </div>
  );
}

function FormationsPage() {
  const [rows, setRows] = useState<Formation[] | null>(null);
  useEffect(() => {
    supabase
      .from("formations_publiques")
      .select("id,titre,description,cover_url,prix,prix_promo,countdown_end,niveau")
      .eq("statut", "active")
      .order("created_at", { ascending: false })
      .then(({ data }) => setRows((data ?? []) as Formation[]));
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-white pb-24">
      <div className="px-4 pt-6 pb-8" style={{ background: "linear-gradient(135deg,#1E1B4B,#4C1D95)" }}>
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-500"><GraduationCap className="h-5 w-5" /></div>
          <div>
            <h1 className="font-display text-xl font-black">Formations</h1>
            <p className="text-xs opacity-70">Accès validé automatiquement · progression suivie</p>
          </div>
        </div>
      </div>

      <div className="px-4 -mt-4 space-y-3">
        {rows === null ? (
          <div className="text-center py-10 text-slate-400 text-sm">Chargement…</div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center">
            <Sparkles className="h-8 w-8 mx-auto text-yellow-400 mb-2" />
            <div className="font-bold">Bientôt disponible</div>
            <p className="text-xs text-slate-400 mt-1">Les premières formations arrivent très prochainement. Restez connecté !</p>
            <Link to="/createurs" className="mt-4 inline-block rounded-lg bg-orange-500 px-4 py-2 text-xs font-bold">
              Je suis créateur — publier une formation
            </Link>
          </div>
        ) : (
          rows.map((f) => {
            const promo = f.prix_promo && f.prix_promo < f.prix;
            return (
              <Link
                key={f.id}
                to="/cours/$id"
                params={{ id: f.id }}
                className="block rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden hover:border-orange-500/50 transition"
              >
                {f.cover_url && (
                  <img src={f.cover_url} alt="" className="w-full h-32 object-cover" />
                )}
                <div className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-bold">{f.titre}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5 uppercase tracking-wider">{f.niveau ?? "Tous niveaux"}</div>
                    </div>
                    <div className="text-right">
                      {promo ? (
                        <>
                          <div className="text-xs text-slate-500 line-through">{Number(f.prix).toLocaleString("fr-FR")}</div>
                          <div className="font-black text-orange-400">{Number(f.prix_promo).toLocaleString("fr-FR")} F</div>
                        </>
                      ) : (
                        <div className="font-black text-orange-400">{Number(f.prix).toLocaleString("fr-FR")} F</div>
                      )}
                    </div>
                  </div>
                  {f.description && <p className="text-xs text-slate-400 mt-2 line-clamp-2">{f.description}</p>}
                  {f.countdown_end && (
                    <div className="mt-3"><Countdown end={f.countdown_end} /></div>
                  )}
                </div>
              </Link>
            );
          })
        )}
      </div>
    </div>
  );
}
