import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { PauseCircle, PlayCircle, Archive, RefreshCw } from "lucide-react";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/_authenticated/admin/formations")({
  component: AdminFormations,
});

interface Row {
  id: string;
  reference: string | null;
  titre: string;
  creator_id: string;
  prix: number;
  gratuite: boolean;
  statut: string;
  vues: number;
  ventes: number;
  cover_url: string | null;
  created_at: string;
  creator_name?: string;
}

function AdminFormations() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [filter, setFilter] = useState<string>("toutes");

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("formations")
      .select("id, reference, titre, creator_id, prix, gratuite, statut, vues, ventes, cover_url, created_at")
      .order("created_at", { ascending: false });
    if (error) { toast.error(error.message); setRows([]); return; }
    const ids = [...new Set((data ?? []).map((f) => f.creator_id))];
    let names: Record<string, string> = {};
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, full_name").in("id", ids);
      names = Object.fromEntries((profs ?? []).map((p) => [p.id, p.full_name ?? "—"]));
    }
    setRows((data ?? []).map((f) => ({ ...f, creator_name: names[f.creator_id] })) as Row[]);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function setStatut(f: Row, statut: string) {
    const { error } = await supabase.from("formations").update({ statut }).eq("id", f.id);
    if (error) return toast.error(error.message);
    await supabase.from("admin_audit_log").insert({
      admin_id: (await supabase.auth.getUser()).data.user!.id,
      action: `formation_${statut}`,
      target_id: f.id,
    });
    toast.success(statut === "archive" ? "Formation archivée" : statut === "active" ? "Formation réactivée" : "Formation suspendue");
    load();
  }

  const filtered = (rows ?? []).filter((r) => filter === "toutes" || r.statut === filter);
  const stats = {
    total: rows?.length ?? 0,
    active: rows?.filter((r) => r.statut === "active").length ?? 0,
    draft: rows?.filter((r) => r.statut === "draft").length ?? 0,
    ventes: rows?.reduce((s, r) => s + r.ventes, 0) ?? 0,
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-1"><BackArrow fallback="/admin" /><h1 className="font-display text-2xl font-extrabold">Formations</h1></div>
          <p className="text-sm text-muted-foreground">Supervision des contenus créateurs.</p>
        </div>
        <button onClick={load} className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-accent inline-flex items-center gap-1">
          <RefreshCw className="h-3 w-3" /> Rafraîchir
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Total" value={stats.total} />
        <Stat label="Publiées" value={stats.active} />
        <Stat label="Brouillons" value={stats.draft} />
        <Stat label="Ventes" value={stats.ventes} />
      </div>

      <div className="flex gap-2 overflow-x-auto">
        {([ ["toutes", "Toutes"], ["active", "Publiées"], ["draft", "Brouillons"], ["suspendu", "Suspendues"], ["archive", "Archivées"] ] as const).map(([v, l]) => (
          <button key={v} onClick={() => setFilter(v)}
            className={`rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap ${filter === v ? "bg-orange-500 text-white" : "bg-muted text-muted-foreground"}`}>
            {l}
          </button>
        ))}
      </div>

      {rows === null ? (
        <div className="text-sm text-muted-foreground">Chargement...</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">Aucune formation.</div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card/60">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Formation</th>
                <th className="px-4 py-3">Créateur</th>
                <th className="px-4 py-3">Prix</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-4 py-3">Ventes</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((f) => (
                <tr key={f.id} className="border-t border-border/60">
                  <td className="px-4 py-3">
                    <div className="font-medium">{f.titre}</div>
                    <div className="text-[10px] text-muted-foreground">{f.reference ?? ""}</div>
                  </td>
                  <td className="px-4 py-3">{f.creator_name}</td>
                  <td className="px-4 py-3">{f.gratuite ? "Gratuit" : `${Number(f.prix).toLocaleString("fr-FR")} F`}</td>
                  <td className="px-4 py-3"><Badge statut={f.statut} /></td>
                  <td className="px-4 py-3">{f.ventes}</td>
                  <td className="px-4 py-3 text-right space-x-1">
                    {f.statut === "active" ? (
                      <button onClick={() => setStatut(f, "suspendu")} title="Suspendre"
                        className="rounded-md bg-amber-600 px-2 py-1.5 text-xs text-white hover:bg-amber-700"><PauseCircle className="h-3 w-3" /></button>
                    ) : f.statut !== "archive" ? (
                      <button onClick={() => setStatut(f, "active")} title="Réactiver"
                        className="rounded-md bg-emerald-600 px-2 py-1.5 text-xs text-white hover:bg-emerald-700"><PlayCircle className="h-3 w-3" /></button>
                    ) : null}
                    {f.statut !== "archive" && (
                      <button onClick={() => setStatut(f, "archive")} title="Archiver"
                        className="rounded-md bg-red-600 px-2 py-1.5 text-xs text-white hover:bg-red-700"><Archive className="h-3 w-3" /></button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border bg-card/60 p-4">
      <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className="mt-1 font-display text-xl font-black">{value}</div>
    </div>
  );
}

function Badge({ statut }: { statut: string }) {
  const map: Record<string, string> = {
    active: "bg-emerald-500/15 text-emerald-500",
    draft: "bg-muted text-muted-foreground",
    suspendu: "bg-amber-500/15 text-amber-500",
    archive: "bg-red-500/15 text-red-500",
  };
  const labels: Record<string, string> = { active: "Publiée", draft: "Brouillon", suspendu: "Suspendue", archive: "Archivée" };
  return <span className={`text-[10px] font-bold uppercase rounded-full px-2 py-0.5 ${map[statut] ?? map.draft}`}>{labels[statut] ?? statut}</span>;
}
