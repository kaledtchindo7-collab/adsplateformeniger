import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { ChevronLeft, PlayCircle, FileText, Music } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/cours/$id")({
  component: CoursPage,
});

interface Formation { id: string; titre: string; description: string | null; cover_url: string | null; }
interface Cours { id: string; titre: string; description: string | null; url_media: string | null; type_fichier: string | null; ordre: number; duree_minutes: number | null; }

function CoursPage() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const [formation, setFormation] = useState<Formation | null>(null);
  const [cours, setCours] = useState<Cours[]>([]);
  const [active, setActive] = useState<Cours | null>(null);

  useEffect(() => {
    Promise.all([
      supabase.from("formations_publiques").select("id,titre,description,cover_url").eq("id", id).maybeSingle(),
      supabase.from("cours").select("*").eq("formation_id", id).order("ordre"),
    ]).then(([f, c]) => {
      setFormation(f.data as Formation | null);
      const list = (c.data ?? []) as Cours[];
      setCours(list);
      if (list[0]) setActive(list[0]);
    });
  }, [id]);

  async function markProgress(coursId: string, pct: number) {
    if (!user) return;
    await supabase.from("progressions_formations").upsert({
      user_id: user.id, formation_id: id, cours_id: coursId,
      progression_pct: pct, termine: pct >= 100,
    }, { onConflict: "user_id,formation_id,cours_id" });
    toast.success(pct >= 100 ? "Cours terminé ✓" : "Progression enregistrée");
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white pb-24">
      <div className="px-4 pt-4 pb-6" style={{ background: "linear-gradient(135deg,#1E1B4B,#4C1D95)" }}>
        <Link to="/formations" className="inline-flex items-center gap-1 text-xs opacity-70 mb-3">
          <ChevronLeft className="h-3 w-3" /> Retour aux formations
        </Link>
        <h1 className="font-display text-xl font-black">{formation?.titre ?? "Formation"}</h1>
        {formation?.description && <p className="text-xs opacity-80 mt-1">{formation.description}</p>}
      </div>

      <div className="px-4 -mt-2 space-y-4">
        {active && (
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="font-bold mb-2">{active.titre}</div>
            {active.url_media ? (
              active.type_fichier?.startsWith("video") || active.url_media.match(/\.(mp4|webm|mov)$/i) ? (
                <video controls src={active.url_media} className="w-full rounded-lg" onEnded={() => markProgress(active.id, 100)} />
              ) : active.type_fichier?.startsWith("audio") || active.url_media.match(/\.(mp3|wav|m4a)$/i) ? (
                <audio controls src={active.url_media} className="w-full" onEnded={() => markProgress(active.id, 100)} />
              ) : active.url_media.match(/\.pdf$/i) ? (
                <iframe src={active.url_media} className="w-full h-96 rounded-lg bg-white" />
              ) : (
                <a href={active.url_media} target="_blank" rel="noreferrer" className="inline-block rounded-lg bg-orange-500 px-4 py-2 text-sm font-bold">
                  Télécharger le support
                </a>
              )
            ) : (
              <p className="text-sm text-slate-400">Contenu en préparation.</p>
            )}
            <button onClick={() => markProgress(active.id, 100)} className="mt-3 text-xs rounded-lg bg-emerald-600 px-3 py-1.5 font-bold">
              ✓ Marquer terminé
            </button>
          </div>
        )}

        <div className="rounded-2xl bg-slate-900 border border-slate-800 divide-y divide-slate-800">
          {cours.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-400">Aucun cours publié pour cette formation.</div>
          ) : (
            cours.map((c) => {
              const Icon = c.type_fichier?.startsWith("video") ? PlayCircle : c.type_fichier?.startsWith("audio") ? Music : FileText;
              return (
                <button key={c.id} onClick={() => setActive(c)}
                  className={`w-full flex items-center gap-3 p-3 text-left hover:bg-slate-800/50 ${active?.id === c.id ? "bg-slate-800/70" : ""}`}>
                  <Icon className="h-5 w-5 text-orange-400 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">{c.titre}</div>
                    {c.duree_minutes ? <div className="text-[10px] text-slate-500">{c.duree_minutes} min</div> : null}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
