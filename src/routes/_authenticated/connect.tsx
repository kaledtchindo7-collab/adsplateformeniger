import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { Send } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { ChatButton } from "@/components/ChatButton";

export const Route = createFileRoute("/_authenticated/connect")({
  component: ConnectPage,
});

interface Post {
  id: string;
  author_id: string;
  type: string;
  titre: string | null;
  contenu: string;
  prix: number | null;
  contact: string | null;
  created_at: string;
  author?: { full_name: string | null } | null;
}

function ConnectPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Post[] | null>(null);
  const [type, setType] = useState<"annonce" | "offre" | "demande">("annonce");
  const [titre, setTitre] = useState("");
  const [contenu, setContenu] = useState("");
  const [prix, setPrix] = useState("");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);

  // Requête simple : la jointure « author:profiles!author_id » échoue en production
  // (la table référence auth.users, pas profiles). On récupère les noms séparément,
  // avec repli « Membre ADS » si un nom n'est pas lisible.
  const load = async () => {
    const { data: plain } = await supabase
      .from("ads_connect_posts")
      .select("id,author_id,type,titre,contenu,prix,contact,created_at")
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(100);
    const rows = (plain ?? []) as unknown as Post[];
    const ids = [...new Set(rows.map((r) => r.author_id).filter(Boolean))];
    if (ids.length > 0) {
      const { data: authors } = await supabase
        .from("profiles")
        .select("id,full_name")
        .in("id", ids);
      const byId = new Map(
        ((authors ?? []) as { id: string; full_name: string | null }[]).map((a) => [
          a.id,
          a.full_name,
        ]),
      );
      for (const r of rows) r.author = { full_name: byId.get(r.author_id) ?? null };
    }
    setRows(rows);
  };

  useEffect(() => {
    load();
    const ch = supabase
      .channel("ads_connect")
      .on("postgres_changes", { event: "*", schema: "public", table: "ads_connect_posts" }, () =>
        load(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, []);

  async function post(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!contenu.trim()) return toast.error("Message vide");
    setBusy(true);
    const { error } = await supabase.from("ads_connect_posts").insert({
      author_id: user.id,
      type,
      titre: titre || null,
      contenu: contenu.trim(),
      prix: prix ? Number(prix) : null,
      contact: contact || null,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Publié");
    setTitre("");
    setContenu("");
    setPrix("");
    setContact("");
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-24">
      <PageHeader title="ADS Connect" />

      <div className="mx-auto max-w-5xl px-4 py-4 space-y-4">
        <form
          onSubmit={post}
          className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2"
        >
          <div className="grid grid-cols-3 gap-2 text-xs">
            {(["annonce", "offre", "demande"] as const).map((t) => (
              <button
                type="button"
                key={t}
                onClick={() => setType(t)}
                className={`rounded-lg py-1.5 font-bold capitalize ${type === t ? "bg-orange-500 text-white" : "bg-slate-800 text-slate-300"}`}
              >
                {t}
              </button>
            ))}
          </div>
          <input
            value={titre}
            onChange={(e) => setTitre(e.target.value)}
            placeholder="Titre (optionnel)"
            className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm"
          />
          <textarea
            required
            value={contenu}
            onChange={(e) => setContenu(e.target.value)}
            placeholder="Message pour la communauté…"
            className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm min-h-20"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              value={prix}
              onChange={(e) => setPrix(e.target.value)}
              placeholder="Prix FCFA (opt.)"
              className="rounded-lg bg-slate-800 px-3 py-2 text-sm"
            />
            <input
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="Contact WhatsApp"
              className="rounded-lg bg-slate-800 px-3 py-2 text-sm"
            />
          </div>
          <button
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-orange-500 py-2.5 text-sm font-bold disabled:opacity-50"
          >
            <Send className="h-4 w-4" /> Publier
          </button>
        </form>

        {rows === null ? (
          <div className="text-center py-6 text-sm text-slate-500">Chargement…</div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
            Soyez le premier à publier dans la communauté !
          </div>
        ) : (
          rows.map((p) => (
            <div key={p.id} className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="text-xs font-bold text-orange-400 uppercase">{p.type}</div>
                <div className="text-[10px] text-slate-500">
                  {new Date(p.created_at).toLocaleString("fr-FR")}
                </div>
              </div>
              {p.titre && <div className="font-bold text-sm mb-1">{p.titre}</div>}
              <div className="text-sm text-slate-200 whitespace-pre-wrap">{p.contenu}</div>
              <div className="mt-2 flex items-center gap-3 text-xs">
                {p.prix && (
                  <span className="font-black text-orange-400">
                    {Number(p.prix).toLocaleString("fr-FR")} F
                  </span>
                )}
                <span className="text-slate-500">par {p.author?.full_name ?? "Membre ADS"}</span>
                <ChatButton otherUserId={p.author_id} label="Discuter" className="ml-auto" />
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
