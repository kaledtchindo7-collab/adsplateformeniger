import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/broadcast")({
  component: BroadcastPage,
});

type Broadcast = {
  id: string;
  title: string;
  body: string;
  level: string;
  active: boolean;
  created_at: string;
};

function BroadcastPage() {
  const [rows, setRows] = useState<Broadcast[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [level, setLevel] = useState<"info" | "success" | "warning" | "error">("info");
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data } = await supabase
      .from("admin_broadcasts")
      .select("*")
      .order("created_at", { ascending: false });
    setRows((data ?? []) as any);
  }
  useEffect(() => {
    load();
  }, []);

  async function send() {
    if (!title.trim() || !body.trim()) return;
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("admin_broadcasts").insert({
      title: title.trim(),
      body: body.trim(),
      level,
      created_by: u.user?.id,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Annonce publiée");
    setTitle("");
    setBody("");
    load();
  }

  async function toggle(row: Broadcast) {
    await supabase.from("admin_broadcasts").update({ active: !row.active }).eq("id", row.id);
    load();
  }
  async function remove(id: string) {
    if (!confirm("Supprimer ?")) return;
    await supabase.from("admin_broadcasts").delete().eq("id", id);
    load();
  }

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-2xl font-bold">📣 Annonces & Messagerie</h1>

      <div className="rounded-xl border border-border/60 bg-card p-4 space-y-3">
        <h2 className="font-semibold">Nouvelle annonce</h2>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Titre"
          className="w-full rounded-md bg-background border border-border/60 px-3 py-2 text-sm"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Message diffusé à tous les utilisateurs"
          rows={4}
          className="w-full rounded-md bg-background border border-border/60 px-3 py-2 text-sm"
        />
        <div className="flex gap-2 items-center">
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value as any)}
            className="rounded-md bg-background border border-border/60 px-3 py-2 text-sm"
          >
            <option value="info">Info</option>
            <option value="success">Succès</option>
            <option value="warning">Attention</option>
            <option value="error">Alerte</option>
          </select>
          <button
            onClick={send}
            disabled={busy}
            className="rounded-md bg-primary text-primary-foreground font-semibold px-4 py-2 text-sm disabled:opacity-60"
          >
            Publier
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.id} className="rounded-xl border border-border/60 bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{r.title}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-muted">{r.level}</span>
                  {!r.active && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-muted">archivée</span>
                  )}
                </div>
                <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap">{r.body}</p>
                <p className="text-xs text-muted-foreground mt-2">
                  {new Date(r.created_at).toLocaleString("fr-FR")}
                </p>
              </div>
              <div className="flex flex-col gap-2 text-xs shrink-0">
                <button onClick={() => toggle(r)} className="underline">
                  {r.active ? "Archiver" : "Réactiver"}
                </button>
                <button onClick={() => remove(r.id)} className="text-red-400 underline">
                  Supprimer
                </button>
              </div>
            </div>
          </div>
        ))}
        {rows.length === 0 && (
          <p className="text-center text-muted-foreground py-6">Aucune annonce</p>
        )}
      </div>
    </div>
  );
}
