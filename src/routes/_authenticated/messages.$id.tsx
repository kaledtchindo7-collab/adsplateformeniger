import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { BackArrow } from "@/components/BackArrow";
import { CHAT_MESSAGE_MAX } from "@/lib/chat";
import { toast } from "sonner";
import { AlertTriangle, BadgeCheck, Flag, Loader2, Package, Send, ShieldAlert, Store, X } from "lucide-react";

export const Route = createFileRoute("/_authenticated/messages/$id")({
  head: () => ({
    meta: [{ title: "Conversation — ADS Niger" }, { name: "robots", content: "noindex" }],
  }),
  component: ConversationPage,
});

interface Message {
  id: string;
  sender_id: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

interface Conversation {
  user_a_id: string;
  user_b_id: string;
  product_id: string | null;
  shop_id: string | null;
}

const REPORT_REASONS = [
  "Contenu inapproprié",
  "Arnaque ou fraude",
  "Harcèlement",
  "Spam ou publicité",
  "Autre motif",
];

function initials(name: string | null, id: string): string {
  if (name && name.trim()) return name.trim().charAt(0).toUpperCase();
  return (id || "A").charAt(0).toUpperCase();
}

function ConversationPage() {
  const { id } = Route.useParams();
  const { user, loading } = useAuth();
  const [conv, setConv] = useState<Conversation | null>(null);
  const [otherProfile, setOtherProfile] = useState<{
    full_name: string | null;
    avatar_url: string | null;
    badge_verified: boolean;
  } | null>(null);
  const [otherId, setOtherId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [reporting, setReporting] = useState<string | false>(false);
  const [reportBusy, setReportBusy] = useState<string | null>(null);
  const [product, setProduct] = useState<{ id: string; title: string | null } | null>(null);
  const [shop, setShop] = useState<{ id: string; name: string } | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    if (!user || !id) return;
    setFailed(false);
    const { data: c, error: cErr } = await supabase
      .from("conversations")
      .select("user_a_id,user_b_id,product_id,shop_id")
      .eq("id", id)
      .maybeSingle();
    if (cErr || !c) {
      setFailed(true);
      setMessages([]);
      return;
    }
    const row = c as Conversation;
    setConv(row);
    const other = row.user_a_id === user.id ? row.user_b_id : row.user_a_id;
    setOtherId(other);

    const [{ data: msgs }, { data: prof, error: profErr }] = await Promise.all([
      supabase
        .from("chat_messages")
        .select("id,sender_id,body,read_at,created_at")
        .eq("conversation_id", id)
        .order("created_at", { ascending: true })
        .limit(300),
      // Profil public minimal via RPC sécurisée : nom, avatar et badge vérifié
      // uniquement — jamais email, téléphone, solde ni rôle.
      supabase.rpc("get_member_public_profiles", { _ids: [other] }),
    ]);
    if (msgs) setMessages(msgs as Message[]);
    if (profErr) console.error("Profil public indisponible:", profErr.message);
    const profileRow = ((prof ?? []) as unknown as {
      full_name: string | null;
      avatar_url: string | null;
      badge_verified: boolean;
    }[])[0];
    if (profileRow) setOtherProfile(profileRow);

    // Contextes optionnels : produit et boutique liés à la conversation.
    if (row.product_id) {
      const { data: p } = await supabase
        .from("products_publics")
        .select("id,title")
        .eq("id", row.product_id)
        .maybeSingle();
      if (p) setProduct(p as { id: string; title: string | null });
    }
    if (row.shop_id) {
      const { data: s } = await supabase
        .from("boutiques")
        .select("id,name")
        .eq("id", row.shop_id)
        .maybeSingle();
      if (s) setShop(s as { id: string; name: string });
    }
  }, [user, id]);

  /** Marque comme lus tous les messages reçus non lus (appelé à l'ouverture et en temps réel). */
  const markRead = useCallback(async () => {
    if (!user || !id) return;
    const { error } = await supabase
      .from("chat_messages")
      .update({ read_at: new Date().toISOString() })
      .eq("conversation_id", id)
      .neq("sender_id", user.id)
      .is("read_at", null);
    if (error) console.error("Marquage lu impossible:", error.message);
  }, [user, id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!user || messages === null) return;
    void markRead();
    const channel = supabase
      .channel(`chat-thread-${id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `conversation_id=eq.${id}`,
        },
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
  }, [user, id, messages === null, markRead]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages?.length]);

  async function sendMessage() {
    if (!user || sending) return;
    const body = draft.trim();
    if (!body) return;
    if (body.length > CHAT_MESSAGE_MAX) {
      return toast.error(`Message trop long : ${CHAT_MESSAGE_MAX} caractères maximum`);
    }
    setSending(true);
    const { data, error } = await supabase
      .from("chat_messages")
      .insert({ conversation_id: id, sender_id: user.id, body })
      .select("id,sender_id,body,read_at,created_at")
      .single();
    setSending(false);
    if (error) return toast.error(error.message);
    setDraft("");
    const m = data as Message;
    setMessages((prev) => (prev?.some((x) => x.id === m.id) ? prev : [...(prev ?? []), m]));
    // Email « nouveau message » au destinataire — meilleure effort, jamais bloquant.
    void import("@/lib/member-emails.functions").then(({ sendChatMessageEmail }) =>
      sendChatMessageEmail({ data: { conversationId: id, body } }).catch(() => {}),
    );
  }

  /** Signale un message à la modération. */
  async function report(messageId: string, reason: string) {
    if (reportBusy) return;
    setReportBusy(messageId);
    try {
      const { error } = await supabase
        .from("chat_reports")
        .insert({ message_id: messageId, reporter_id: user!.id, reason });
      if (error) throw new Error(error.message);
      toast.success("Message signalé à la modération ADS");
      setReporting(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Signalement impossible");
    } finally {
      setReportBusy(null);
    }
  }

  const otherName = useMemo(() => otherProfile?.full_name ?? "Membre ADS", [otherProfile]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="grid min-h-screen place-items-center bg-background px-6 text-center">
        <div>
          <ShieldAlert className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            Connectez-vous pour lire cette conversation.
          </p>
          <Link
            to="/auth"
            className="mt-4 inline-block rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground"
          >
            Se connecter
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background pb-20 text-foreground">
      {/* En-tête : retour, membre, contexte produit/boutique */}
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-3">
          <BackArrow fallback="/messages" />
          {otherProfile?.avatar_url ? (
            <img
              src={otherProfile.avatar_url}
              alt=""
              className="h-10 w-10 shrink-0 rounded-full border border-border object-cover"
            />
          ) : (
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border bg-secondary text-sm font-extrabold text-muted-foreground">
              {initials(otherName, otherId ?? "")}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 text-sm font-bold text-foreground">
              <span className="truncate">{otherName}</span>
              {otherProfile?.badge_verified && (
                <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-primary" aria-label="Membre vérifié" />
              )}
            </div>
            <div className="truncate text-[11px] text-muted-foreground">
              {otherProfile?.badge_verified ? "Membre vérifié" : "Membre ADS"}
            </div>
          </div>
          {conv && (
            <div className="flex shrink-0 items-center gap-2">
              {product && (
                <Link
                  to="/produits/$id"
                  params={{ id: product.id }}
                  title={product.title ?? "Voir le produit"}
                  className="grid h-10 w-10 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground active:scale-95"
                >
                  <Package className="h-5 w-5" />
                </Link>
              )}
              {shop && !product && (
                <span
                  title={shop.name}
                  className="grid h-10 w-10 place-items-center rounded-lg text-muted-foreground"
                >
                  <Store className="h-5 w-5" />
                </span>
              )}
            </div>
          )}
        </div>
        {(product || shop) && (
          <div className="mx-auto max-w-3xl px-4 pb-2">
            <p className="truncate text-[11px] text-muted-foreground">
              {product
                ? `Au sujet du produit : ${product.title ?? "produit"}`
                : shop
                  ? `Au sujet de la boutique : ${shop.name}`
                  : ""}
            </p>
          </div>
        )}
      </header>

      {/* Fil de messages */}
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-end px-4 py-4">
        {messages === null ? (
          <div
            className="grid flex-1 place-items-center"
            role="status"
            aria-label="Chargement des messages"
          >
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : failed ? (
          <div
            role="alert"
            className="rounded-xl border border-destructive/40 bg-destructive/10 p-8 text-center text-sm"
          >
            <AlertTriangle className="mx-auto mb-2 h-6 w-6 text-destructive" />
            <p>Cette conversation est introuvable ou inaccessible.</p>
            <Link
              to="/messages"
              className="mt-4 inline-block rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-accent"
            >
              Retour aux messages
            </Link>
          </div>
        ) : (
          <ul className="space-y-2" role="list" aria-label="Fil de la conversation">
            {messages.map((m) => {
              const mine = m.sender_id === user.id;
              return (
                <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`group relative max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed sm:max-w-[70%] ${mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md border border-border bg-card text-foreground"}`}
                  >
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    <div
                      className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${mine ? "text-primary-foreground/70" : "text-muted-foreground"}`}
                    >
                      <time dateTime={m.created_at}>
                        {new Date(m.created_at).toLocaleTimeString("fr-FR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </time>
                      {mine && (
                        <span aria-label={m.read_at ? "Lu" : "Envoyé"}>
                          {m.read_at ? "Lu" : "Envoyé"}
                        </span>
                      )}
                    </div>
                    {!mine && (
                      <button
                        type="button"
                        onClick={() => setReporting(reporting === m.id ? false : m.id)}
                        aria-label="Signaler ce message"
                        title="Signaler ce message"
                        className="absolute -left-9 top-1/2 hidden h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground group-hover:grid"
                      >
                        <Flag className="h-4 w-4" />
                      </button>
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
                          Le signalement est transmis à la modération ADS. La conversation reste
                          visible.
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

      {/* Composition — 1 à 2 000 caractères, anti double-clic */}
      <div className="fixed inset-x-0 bottom-16 z-20 border-t border-border bg-background/95 backdrop-blur md:bottom-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="mx-auto flex max-w-3xl items-end gap-2 px-4 py-3"
        >
          <label htmlFor="chat-input" className="sr-only">
            Votre message
          </label>
          <textarea
            id="chat-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, CHAT_MESSAGE_MAX))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            rows={1}
            placeholder="Écrivez votre message…"
            className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary"
          />
          <button
            type="submit"
            disabled={sending || draft.trim().length === 0}
            aria-label="Envoyer le message"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground transition hover:bg-primary/90 active:scale-95 disabled:opacity-50"
          >
            {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
          </button>
        </form>
        <div className="mx-auto max-w-3xl px-4 pb-1 text-right text-[10px] text-muted-foreground">
          {draft.length}/{CHAT_MESSAGE_MAX}
        </div>
      </div>
    </div>
  );
}
