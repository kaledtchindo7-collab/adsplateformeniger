import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { BackArrow } from "@/components/BackArrow";
import { toast } from "sonner";
import {
  BadgeCheck,
  ExternalLink,
  Flag,
  ImagePlus,
  Loader2,
  Lock,
  MessageCircle,
  Send,
  Trash2,
  Users,
  X,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/messages/communaute")({
  head: () => ({
    meta: [
      { title: "Communauté ADS — ADS Niger" },
      {
        name: "description",
        content: "Le groupe des membres validés ADS : échanges, entraide et annonces.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CommunautePage,
});

const BODY_MAX = 2000;
const IMAGE_MAX_BYTES = 3 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const SEND_COOLDOWN_MS = 2000;

const REPORT_REASONS = [
  "Contenu inapproprié",
  "Arnaque ou fraude",
  "Harcèlement",
  "Spam ou publicité",
  "Autre motif",
];

interface Message {
  id: string;
  sender_id: string;
  body: string | null;
  image_path: string | null;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
}

interface PublicProfile {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  badge_verified: boolean;
}

function initials(name: string | null, id: string): string {
  if (name && name.trim()) return name.trim().charAt(0).toUpperCase();
  return (id || "A").charAt(0).toUpperCase();
}

function extOf(mime: string): string {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

function CommunautePage() {
  const { user, loading } = useAuth();
  const [gate, setGate] = useState<"checking" | "allowed" | "locked">("checking");
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [profiles, setProfiles] = useState<Record<string, PublicProfile>>({});
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reporting, setReporting] = useState<string | false>(false);
  const [reportBusy, setReportBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [pick, setPick] = useState<{ file: File; preview: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  /** L'état de lecture avance dès l'ouverture et à chaque nouveau message reçu. */
  const markRead = useCallback(async () => {
    if (!user) return;
    const { error } = await supabase
      .from("community_read_state")
      .upsert({ user_id: user.id, last_read_at: new Date().toISOString() });
    if (error) console.error("État de lecture impossible:", error.message);
  }, [user]);

  const load = useCallback(async () => {
    if (!user) return;
    // Accès : uniquement status = 'active' ET compte validé. Sans cela, aucun
    // appel n'est lancé sur les tables du groupe (accès bloqué à l'écran).
    const { data: me, error: meErr } = await supabase
      .from("profiles")
      .select("status,validated_at")
      .eq("id", user.id)
      .maybeSingle();
    if (meErr) console.error("Profil indisponible:", meErr.message);
    const validated =
      (me as { status?: string; validated_at?: string | null } | null)?.status === "active" &&
      (me as { status?: string; validated_at?: string | null } | null)?.validated_at != null;
    if (!validated) {
      setGate("locked");
      setMessages([]);
      return;
    }
    setGate("allowed");

    const { data: rows, error } = await supabase
      .from("community_messages")
      .select("id,sender_id,body,image_path,deleted_at,deleted_by,created_at")
      .order("created_at", { ascending: false })
      .limit(60);
    if (error) {
      console.error(error);
      setFailed(true);
      setMessages([]);
      return;
    }
    setFailed(false);
    const list = ((rows ?? []) as Message[]).reverse();
    setMessages(list);
    void markRead();

    const ids = [...new Set(list.map((m) => m.sender_id).filter((id) => id !== user.id))];
    if (ids.length) {
      const { data: profs, error: profErr } = await supabase.rpc("get_member_public_profiles", {
        _ids: ids,
      });
      if (profErr) console.error("Profils publics indisponibles:", profErr.message);
      const rowsP = (profs ?? []) as unknown as PublicProfile[];
      setProfiles(Object.fromEntries(rowsP.map((p) => [p.id, p])));
    }

    supabase
      .rpc("is_admin", { _user_id: user.id })
      .then(({ data }) => setIsAdmin(Boolean(data)));
  }, [user, markRead]);

  useEffect(() => {
    void load();
  }, [load]);

  // Temps réel : les nouveaux messages arrivent sans recharger.
  useEffect(() => {
    if (!user || gate !== "allowed") return;
    const channel = supabase
      .channel("communaute-ads")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "community_messages" },
        (payload) => {
          const m = payload.new as Message;
          setMessages((prev) => (prev?.some((x) => x.id === m.id) ? prev : [...(prev ?? []), m]));
          if (m.sender_id !== user.id) void markRead();
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, gate, markRead]);

  // URLs signées pour les images du groupe (bucket privé).
  useEffect(() => {
    if (gate !== "allowed" || !messages) return;
    const missing = [
      ...new Set(
        messages
          .filter((m) => m.image_path && !imageUrls[m.image_path])
          .map((m) => m.image_path as string),
      ),
    ];
    if (!missing.length) return;
    let active = true;
    (async () => {
      for (const path of missing.slice(0, 30)) {
        const { data } = await supabase.storage.from("community-media").createSignedUrl(path, 3600);
        if (active && data?.signedUrl) {
          setImageUrls((prev) => ({ ...prev, [path]: data.signedUrl }));
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [messages, imageUrls, gate]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages?.length]);

  function onPickFile(file: File | null) {
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      toast.error("Image JPG, PNG ou WEBP uniquement.");
      return;
    }
    if (file.size > IMAGE_MAX_BYTES) {
      toast.error("Image trop lourde : 3 Mo maximum.");
      return;
    }
    setPick({ file, preview: URL.createObjectURL(file) });
  }

  function clearPick() {
    if (pick) URL.revokeObjectURL(pick.preview);
    setPick(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function send() {
    if (!user || sending || cooldown || uploading) return;
    const body = draft.trim();
    if (!body && !pick) return;
    if (body.length > BODY_MAX) {
      toast.error(`Message trop long : ${BODY_MAX} caractères maximum.`);
      return;
    }
    setSending(true);
    try {
      let imagePath: string | null = null;
      if (pick) {
        setUploading(true);
        const path = `${user.id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${extOf(pick.file.type)}`;
        const { error: upErr } = await supabase.storage
          .from("community-media")
          .upload(path, pick.file, { contentType: pick.file.type });
        setUploading(false);
        if (upErr) throw new Error(upErr.message);
        imagePath = path;
        clearPick();
      }
      const { data, error } = await supabase
        .from("community_messages")
        .insert({ sender_id: user.id, ...(body ? { body } : {}), ...(imagePath ? { image_path: imagePath } : {}) })
        .select("id,sender_id,body,image_path,deleted_at,deleted_by,created_at")
        .single();
      if (error) throw new Error(error.message);
      const m = data as Message;
      setMessages((prev) => (prev?.some((x) => x.id === m.id) ? prev : [...(prev ?? []), m]));
      setDraft("");
      // Anti-spam : un message toutes les 2 secondes maximum.
      setCooldown(true);
      window.setTimeout(() => setCooldown(false), SEND_COOLDOWN_MS);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Envoi impossible");
    } finally {
      setSending(false);
      setUploading(false);
    }
  }

  async function report(messageId: string, reason: string) {
    if (!user || reportBusy) return;
    setReportBusy(messageId);
    try {
      const { error } = await supabase
        .from("community_reports")
        .insert({ message_id: messageId, reporter_id: user.id, reason });
      if (error) throw new Error(error.message);
      toast.success("Message signalé à la modération ADS");
      setReporting(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Signalement impossible");
    } finally {
      setReportBusy(null);
    }
  }

  async function remove(messageId: string) {
    if (!user || deleting) return;
    setDeleting(messageId);
    try {
      const { error } = await supabase
        .from("community_messages")
        .update({ deleted_at: new Date().toISOString(), deleted_by: user.id })
        .eq("id", messageId)
        .is("deleted_at", null);
      if (error) throw new Error(error.message);
      setMessages((prev) =>
        (prev ?? []).map((m) =>
          m.id === messageId
            ? { ...m, deleted_at: new Date().toISOString(), deleted_by: user.id }
            : m,
        ),
      );
      toast.success("Message supprimé");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Suppression impossible");
    } finally {
      setDeleting(null);
    }
  }

  const canSend = gate === "allowed" && !sending && !cooldown && !uploading && Boolean(draft.trim() || pick);
  const others = useMemo(() => messages?.filter((m) => m.sender_id !== user?.id) ?? [], [messages, user]);

  if (loading || gate === "checking") {
    return (
      <div className="grid min-h-screen place-items-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (gate === "locked") {
    return (
      <div className="min-h-screen bg-background px-4 py-6 text-foreground">
        <header className="mx-auto flex max-w-3xl items-center gap-2">
          <BackArrow fallback="/messages" />
          <h1 className="flex-1 font-display text-xl font-extrabold">Communauté ADS</h1>
        </header>
        <div className="mx-auto mt-10 max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-elegant">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-primary/15 text-primary">
            <Lock className="h-8 w-8" />
          </span>
          <h2 className="mt-4 font-display text-lg font-extrabold">Groupe réservé aux membres validés</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Activez votre compte ADS (2 000 FCFA via SasPay) puis faites-le valider par
            l'équipe : vous accéderez au groupe instantanément.
          </p>
          <div className="mt-6 grid gap-2">
            <Link
              to="/activer"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground transition hover:bg-primary/90 active:scale-95"
            >
              <MessageCircle className="h-4 w-4" /> Activer mon compte
            </Link>
            <Link
              to="/messages"
              className="rounded-lg border border-border px-5 py-2.5 text-sm font-semibold transition hover:bg-accent"
            >
              Retour aux messages
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background pb-24 text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-2.5 px-4 py-3">
          <BackArrow fallback="/messages" />
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
            <Users className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold text-foreground">Communauté ADS</div>
            <div className="truncate text-[11px] text-muted-foreground">
              Membres validés · {others.length > 0 ? "échanges en cours" : "rejoignez la discussion"}
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-end px-4 py-4">
        {messages === null ? (
          <div className="grid flex-1 place-items-center" role="status" aria-label="Chargement du groupe">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : failed ? (
          <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-8 text-center text-sm">
            <p>Impossible de charger la communauté. Réessayez.</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold transition hover:bg-accent"
            >
              <Loader2 className="h-4 w-4" /> Réessayer
            </button>
          </div>
        ) : messages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <Users className="mx-auto mb-3 h-10 w-10 text-muted-foreground" aria-hidden="true" />
            <p className="font-semibold text-foreground">Bienvenue dans la communauté ADS</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Soyez le premier à écrire un message aux membres validés.
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5" role="list" aria-label="Fil de la communauté">
            {messages.map((m) => {
              const mine = m.sender_id === user?.id;
              const p = profiles[m.sender_id];
              const name = mine ? "Vous" : (p?.full_name ?? "Membre ADS");
              const deleted = m.deleted_at != null;
              const url = m.image_path ? imageUrls[m.image_path] : undefined;
              return (
                <li key={m.id} className={`group flex items-end gap-2 ${mine ? "justify-end" : "justify-start"}`}>
                  {!mine && (
                    <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border bg-secondary text-xs font-extrabold text-muted-foreground">
                      {p?.avatar_url ? (
                        <img src={p.avatar_url} alt="" className="h-8 w-8 rounded-full object-cover" loading="lazy" />
                      ) : (
                        initials(name, m.sender_id)
                      )}
                    </span>
                  )}
                  <div
                    className={`relative max-w-[85%] rounded-2xl px-3.5 py-2 text-sm sm:max-w-[70%] ${
                      mine
                        ? "rounded-br-md bg-primary text-primary-foreground"
                        : "rounded-bl-md border border-border bg-card text-foreground"
                    }`}
                  >
                    {!mine && !deleted && (
                      <div className="mb-1 flex items-center gap-1 text-[11px] font-bold text-primary">
                        <span className="truncate">{name}</span>
                        {p?.badge_verified && <BadgeCheck className="h-3.5 w-3.5 shrink-0" aria-label="Membre vérifié" />}
                      </div>
                    )}
                    {deleted ? (
                      <p className={`italic ${mine ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                        Message supprimé
                      </p>
                    ) : (
                      <>
                        {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                        {m.image_path &&
                          (url ? (
                            <a href={url} target="_blank" rel="noreferrer" className="mt-1.5 block">
                              <img src={url} alt="Image partagée" className="max-h-64 rounded-xl object-cover" loading="lazy" />
                            </a>
                          ) : (
                            <span className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Chargement de l'image…
                            </span>
                          ))}
                      </>
                    )}
                    <div className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${mine ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                      <time dateTime={m.created_at}>
                        {new Date(m.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                      </time>
                      {mine && m.image_path && !deleted && (
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      )}
                    </div>

                    {!deleted && (
                      <div
                        className={`absolute top-1/2 hidden -translate-y-1/2 group-hover:flex ${
                          mine ? "right-full mr-1 flex-row-reverse" : "left-full ml-1"
                        } items-center gap-1`}
                      >
                        {!mine && (
                          <button
                            type="button"
                            onClick={() => setReporting(reporting === m.id ? false : m.id)}
                            aria-label="Signaler ce message"
                            title="Signaler ce message"
                            className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition hover:text-foreground"
                          >
                            <Flag className="h-4 w-4" />
                          </button>
                        )}
                        {(mine || isAdmin) && (
                          <button
                            type="button"
                            onClick={() => void remove(m.id)}
                            disabled={deleting === m.id}
                            aria-label="Supprimer ce message"
                            title="Supprimer ce message"
                            className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition hover:text-destructive disabled:opacity-50"
                          >
                            {deleting === m.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                          </button>
                        )}
                      </div>
                    )}

                    {reporting === m.id && (
                      <div className="absolute left-0 top-full z-30 mt-1 w-56 rounded-xl border border-border bg-card p-3 shadow-xl">
                        <div className="mb-2 flex items-center justify-between">
                          <p className="text-xs font-bold">Signaler ce message</p>
                          <button
                            type="button"
                            onClick={() => setReporting(false)}
                            aria-label="Fermer"
                            className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-accent"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <ul className="space-y-1">
                          {REPORT_REASONS.map((r) => (
                            <li key={r}>
                              <button
                                type="button"
                                disabled={reportBusy === m.id}
                                onClick={() => void report(m.id, r)}
                                className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs transition hover:bg-accent disabled:opacity-50"
                              >
                                {reportBusy === m.id ? (
                                  <Loader2 className="mr-1 inline h-3 w-3 animate-spin" />
                                ) : null}
                                {r}
                              </button>
                            </li>
                          ))}
                        </ul>
                        <p className="mt-2 border-t border-border pt-2 text-[10px] leading-relaxed text-muted-foreground">
                          Le signalement est transmis à la modération ADS.
                        </p>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
            <div ref={bottomRef} aria-hidden="true" />
          </ul>
        )}
      </div>

      {/* Composition — anti-spam 1 message / 2 s, image avec aperçu, anti double-clic */}
      <div className="fixed inset-x-0 bottom-16 z-20 border-t border-border bg-background/95 backdrop-blur md:bottom-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          className="mx-auto max-w-3xl px-4 py-3"
        >
          {pick && (
            <div className="mb-2 flex items-center gap-2 rounded-xl border border-border bg-card p-2">
              <img src={pick.preview} alt="Aperçu de l'image" className="h-14 w-14 rounded-lg object-cover" />
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{pick.file.name}</span>
              <button
                type="button"
                onClick={clearPick}
                aria-label="Retirer l'image"
                className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => onPickFile(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading || Boolean(pick)}
              aria-label="Joindre une image"
              title="Joindre une image (JPG, PNG ou WEBP, 3 Mo max)"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-border bg-card text-muted-foreground transition hover:text-foreground active:scale-95 disabled:opacity-50"
            >
              {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
            </button>
            <label htmlFor="communaute-input" className="sr-only">
              Votre message
            </label>
            <textarea
              id="communaute-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, BODY_MAX))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              rows={1}
              placeholder="Écrivez à la communauté…"
              className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary"
            />
            <button
              type="submit"
              disabled={!canSend}
              aria-label="Envoyer le message"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground transition hover:bg-primary/90 active:scale-95 disabled:opacity-50"
            >
              {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
            </button>
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
            <span>{cooldown ? "Patientez 2 s entre deux messages" : "1 message / 2 s · images 3 Mo max"}</span>
            <span>
              {draft.length}/{BODY_MAX}
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
