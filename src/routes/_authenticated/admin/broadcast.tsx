import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Megaphone, Info, CheckCircle2, AlertTriangle, OctagonAlert, Loader2, Archive, ArchiveRestore, Trash2, Send, type LucideIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/_authenticated/admin/broadcast")({
  component: BroadcastPage,
});

type Level = "info" | "success" | "warning" | "error";
type Broadcast = { id: string; title: string; body: string; level: string; active: boolean; created_at: string };

const LEVELS: Record<Level, { label: string; icon: LucideIcon; badge: string }> = {
  info: { label: "Information", icon: Info, badge: "bg-primary/10 text-primary" },
  success: { label: "Bonne nouvelle", icon: CheckCircle2, badge: "bg-success/15 text-success" },
  warning: { label: "Attention", icon: AlertTriangle, badge: "bg-amber-500/15 text-amber-500" },
  error: { label: "Alerte", icon: OctagonAlert, badge: "bg-destructive/15 text-destructive" },
};
const levelOf = (value: string) => LEVELS[value as Level] ?? LEVELS.info;

const TITLE_MAX = 80;
const BODY_MAX = 600;

function LevelBadge({ value }: { value: string }) {
  const { label, icon: Icon, badge } = levelOf(value);
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${badge}`}>
      <Icon className="h-3 w-3" aria-hidden="true" />{label}
    </span>
  );
}

function BroadcastPage() {
  const [rows, setRows] = useState<Broadcast[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [level, setLevel] = useState<Level>("info");
  const [busy, setBusy] = useState(false);
  const [confirmSend, setConfirmSend] = useState(false);
  const [toDelete, setToDelete] = useState<Broadcast | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "active" | "archived">("all");

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("admin_broadcasts").select("*").order("created_at", { ascending: false });
    if (error) {
      console.error(error);
      setLoadError(true);
    } else {
      setLoadError(false);
      setRows((data ?? []) as Broadcast[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const valid = title.trim().length >= 3 && body.trim().length >= 5;
  const activeCount = rows.filter((r) => r.active).length;
  const visible = useMemo(
    () => rows.filter((r) => (filter === "all" ? true : filter === "active" ? r.active : !r.active)),
    [rows, filter],
  );

  async function send() {
    if (!valid || busy) return;
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("admin_broadcasts").insert({
      title: title.trim(),
      body: body.trim(),
      level,
      created_by: u.user?.id,
    });
    setBusy(false);
    setConfirmSend(false);
    if (error) return toast.error(error.message);
    toast.success("Annonce publiée");
    setTitle("");
    setBody("");
    setLevel("info");
    void load();
  }

  async function toggle(row: Broadcast) {
    setActingId(row.id);
    const { error } = await supabase.from("admin_broadcasts").update({ active: !row.active }).eq("id", row.id);
    setActingId(null);
    if (error) return toast.error(error.message);
    toast.success(row.active ? "Annonce archivée" : "Annonce réactivée");
    void load();
  }

  async function remove() {
    if (!toDelete) return;
    setActingId(toDelete.id);
    const { error } = await supabase.from("admin_broadcasts").delete().eq("id", toDelete.id);
    setActingId(null);
    setToDelete(null);
    if (error) return toast.error(error.message);
    toast.success("Annonce supprimée");
    void load();
  }

  const filters: { key: typeof filter; label: string }[] = [
    { key: "all", label: `Toutes (${rows.length})` },
    { key: "active", label: `Actives (${activeCount})` },
    { key: "archived", label: `Archivées (${rows.length - activeCount})` },
  ];

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary"><Megaphone className="h-5 w-5" /></div>
        <div>
          <div className="flex items-center gap-1"><BackArrow fallback="/admin" /><h1 className="text-2xl font-bold">Annonces</h1></div>
          <p className="text-sm text-muted-foreground">Messages affichés à tous les utilisateurs de l'application.</p>
        </div>
      </div>

      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">Nouvelle annonce</h2>
        <div>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={TITLE_MAX}
            placeholder="Titre court et clair"
            aria-label="Titre"
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-base sm:text-sm"
          />
          <p className="mt-1 text-right text-xs text-muted-foreground">{title.length}/{TITLE_MAX}</p>
        </div>
        <div>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={BODY_MAX}
            rows={4}
            placeholder="Message diffusé à tous les utilisateurs"
            aria-label="Message"
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-base sm:text-sm"
          />
          <p className="mt-1 text-right text-xs text-muted-foreground">{body.length}/{BODY_MAX}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value as Level)}
            aria-label="Type d'annonce"
            className="rounded-md border border-border bg-background px-3 py-2 text-base sm:text-sm"
          >
            {(Object.keys(LEVELS) as Level[]).map((k) => <option key={k} value={k}>{LEVELS[k].label}</option>)}
          </select>
          <Button type="button" disabled={!valid || busy} onClick={() => setConfirmSend(true)}>
            <Send className="h-4 w-4" />Publier…
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">Une confirmation avec aperçu vous sera demandée avant l'envoi.</p>
      </section>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer les annonces">
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            aria-pressed={filter === f.key}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${filter === f.key ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/60"}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {loading && <div className="flex justify-center py-8 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>}
        {loadError && (
          <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
            Impossible de charger les annonces.{" "}
            <button type="button" onClick={() => { setLoading(true); void load(); }} className="font-semibold underline">Réessayer</button>
          </div>
        )}
        {!loading && !loadError && visible.length === 0 && <p className="py-6 text-center text-muted-foreground">Aucune annonce</p>}
        {visible.map((r) => (
          <article key={r.id} className={`rounded-xl border border-border bg-card p-4 ${r.active ? "" : "opacity-70"}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="break-words font-semibold">{r.title}</span>
                  <LevelBadge value={r.level} />
                  {!r.active && <span className="rounded-full bg-muted px-2 py-0.5 text-xs">Archivée</span>}
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{r.body}</p>
                <p className="mt-2 text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString("fr-FR")}</p>
              </div>
              <div className="flex shrink-0 flex-col gap-1">
                <Button type="button" variant="ghost" size="sm" disabled={actingId === r.id} onClick={() => toggle(r)}>
                  {actingId === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : r.active ? <Archive className="h-4 w-4" /> : <ArchiveRestore className="h-4 w-4" />}
                  {r.active ? "Archiver" : "Réactiver"}
                </Button>
                <Button type="button" variant="ghost" size="sm" className="text-destructive hover:text-destructive" disabled={actingId === r.id} onClick={() => setToDelete(r)}>
                  <Trash2 className="h-4 w-4" />Supprimer
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Confirmation avant publication */}
      <Dialog open={confirmSend} onOpenChange={(o) => !busy && setConfirmSend(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publier cette annonce ?</DialogTitle>
            <DialogDescription>Elle sera visible par tous les utilisateurs de l'application.</DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border border-border bg-background p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="break-words font-semibold">{title.trim()}</span>
              <LevelBadge value={level} />
            </div>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{body.trim()}</p>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirmSend(false)}>Modifier</Button>
            <Button type="button" disabled={busy} onClick={send}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Publier maintenant
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirmation avant suppression */}
      <Dialog open={!!toDelete} onOpenChange={(o) => !o && actingId === null && setToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Supprimer cette annonce ?</DialogTitle>
            <DialogDescription>
              La suppression est définitive. Pour la retirer de l'affichage en gardant une trace, utilisez plutôt « Archiver ».
            </DialogDescription>
          </DialogHeader>
          <p className="break-words rounded-lg bg-muted p-3 text-sm font-medium">{toDelete?.title}</p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setToDelete(null)}>Annuler</Button>
            <Button type="button" variant="destructive" disabled={actingId !== null} onClick={remove}>
              {actingId !== null ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}Supprimer
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
