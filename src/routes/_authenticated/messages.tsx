import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { BackArrow } from "@/components/BackArrow";
import {
  BadgeCheck,
  ChevronRight,
  Lock,
  MessagesSquare,
  Loader2,
  RefreshCw,
  Store,
  Search,
  Users,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/messages")({
  head: () => ({
    meta: [
      { title: "Messages — ADS Niger" },
      {
        name: "description",
        content: "Votre messagerie interne ADS : discutez avec les vendeurs et les membres.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MessagesPage,
});

interface ConversationRow {
  id: string;
  other_user_id: string;
  product_id: string | null;
  shop_id: string | null;
  last_message_at: string;
  created_at: string;
  last_message: string | null;
  unread_count: number;
}

interface ProfileRow {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  badge_verified: boolean;
}

function initials(name: string | null, id: string): string {
  if (name && name.trim()) return name.trim().charAt(0).toUpperCase();
  return (id || "A").charAt(0).toUpperCase();
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `il y a ${d} j`;
  return new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
}

function MessagesPage() {
  const { user, loading } = useAuth();
  const [rows, setRows] = useState<ConversationRow[] | null>(null);
  const [profiles, setProfiles] = useState<Record<string, ProfileRow>>({});
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [validated, setValidated] = useState<boolean | null>(null);
  const [communityUnread, setCommunityUnread] = useState(0);
  const validatedRef = useRef(false);

  const load = useCallback(async () => {
    if (!user) return;
    setFailed(false);
    setRefreshing(true);
    const { data, error } = await supabase
      .from("conversation_overview")
      .select(
        "id,other_user_id,product_id,shop_id,last_message_at,created_at,last_message,unread_count",
      )
      .order("last_message_at", { ascending: false })
      .limit(60);
    setRefreshing(false);
    if (error) {
      console.error(error);
      setFailed(true);
      setRows([]);
      return;
    }
    const list = (data ?? []) as ConversationRow[];
    setRows(list);
    const ids = [...new Set(list.map((r) => r.other_user_id))];
    if (ids.length) {
      // Profils publics minimaux via RPC sécurisée : uniquement id, nom, avatar
      // et badge vérifié — jamais email, téléphone, solde ni rôle. En cas
      // d'erreur, on garde le repli « Membre ADS » sans casser la boîte.
      const { data: profs, error: profErr } = await supabase.rpc("get_member_public_profiles", {
        _ids: ids,
      });
      if (profErr) console.error("Profils publics indisponibles:", profErr.message);
      const profileRows = (profs ?? []) as unknown as ProfileRow[];
      setProfiles(Object.fromEntries(profileRows.map((p) => [p.id, p])));
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Groupe communautaire : accès et badge non lus, uniquement si validé. */
  const loadCommunity = useCallback(async () => {
    if (!user) return;
    const { data: me } = await supabase
      .from("profiles")
      .select("status,validated_at")
      .eq("id", user.id)
      .maybeSingle();
    const row = me as { status?: string; validated_at?: string | null } | null;
    const ok = row?.status === "active" && row?.validated_at != null;
    validatedRef.current = ok;
    setValidated(ok);
    if (!ok) {
      setCommunityUnread(0);
      return;
    }
    const { data: state } = await supabase
      .from("community_read_state")
      .select("last_read_at")
      .eq("user_id", user.id)
      .maybeSingle();
    const lastRead = (state as { last_read_at?: string } | null)?.last_read_at ?? null;
    const { count } = await supabase
      .from("community_messages")
      .select("id", { count: "exact", head: true })
      .gt("created_at", lastRead ?? "1970-01-01T00:00:00Z")
      .neq("sender_id", user.id)
      .is("deleted_at", null);
    setCommunityUnread(count ?? 0);
  }, [user]);

  useEffect(() => {
    void loadCommunity();
  }, [loadCommunity]);

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`messages-inbox-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_messages" },
        () => void load(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversations" },
        () => void load(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, load]);

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel("communaute-inbox")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "community_messages" },
        () => {
          if (validatedRef.current) void loadCommunity();
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, loadCommunity]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows ?? [];
    return (rows ?? []).filter((r) => {
      const p = profiles[r.other_user_id];
      return (
        (p?.full_name ?? "").toLowerCase().includes(q) ||
        (r.last_message ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, profiles, query]);

  const totalUnread = useMemo(
    () => (rows ?? []).reduce((s, r) => s + Number(r.unread_count || 0), 0),
    [rows],
  );

  return (
    <div className="min-h-screen bg-background pb-24 text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-3">
          <BackArrow fallback="/dashboard" />
          <h1 className="flex-1 font-display text-xl font-extrabold">Messages</h1>
          <button
            type="button"
            onClick={() => void load()}
            disabled={refreshing}
            aria-label="Rafraîchir la boîte de réception"
            className="grid h-10 w-10 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground active:scale-95 disabled:opacity-50"
          >
            {refreshing ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <RefreshCw className="h-5 w-5" />
            )}
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-3 px-4 py-4">
        {/* Groupe communautaire épinglé — accès automatique dès la validation */}
        {validated === true && (
          <Link
            to="/messages/communaute"
            className="flex items-center gap-3 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 transition hover:border-primary"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
              <Users className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-foreground">Communauté ADS</span>
              <span className="block text-xs text-muted-foreground">Le groupe des membres validés</span>
            </span>
            {communityUnread > 0 && (
              <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
                {communityUnread > 9 ? "9+" : communityUnread}
              </span>
            )}
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </Link>
        )}
        {validated === false && (
          <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-secondary text-muted-foreground">
              <Lock className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-foreground">Communauté ADS</span>
              <span className="block text-xs text-muted-foreground">Réservée aux membres validés</span>
            </span>
            <Link
              to="/activer"
              className="shrink-0 rounded-lg bg-primary px-3 py-2 text-[11px] font-bold text-primary-foreground transition hover:bg-primary/90 active:scale-95"
            >
              Activer mon compte
            </Link>
          </div>
        )}

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un membre ou un message"
            aria-label="Rechercher une conversation"
            className="h-11 w-full rounded-lg border border-border bg-card pl-10 pr-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary"
          />
        </div>

        {loading || rows === null ? (
          <div className="space-y-3" role="status" aria-label="Chargement des conversations">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-xl border border-border bg-muted/40"
              />
            ))}
          </div>
        ) : failed ? (
          <div
            role="alert"
            className="rounded-xl border border-destructive/40 bg-destructive/10 p-8 text-center text-sm"
          >
            <p>Impossible de charger vos messages.</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold transition hover:bg-accent"
            >
              <RefreshCw className="h-4 w-4" />
              Réessayer
            </button>
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <MessagesSquare
              className="mx-auto mb-3 h-10 w-10 text-muted-foreground"
              aria-hidden="true"
            />
            {query.trim() ? (
              <p className="text-sm text-muted-foreground">
                Aucune conversation ne correspond à votre recherche.
              </p>
            ) : (
              <>
                <p className="font-semibold text-foreground">Aucune conversation pour le moment</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Discutez avec les vendeurs directement depuis les fiches produits et les
                  boutiques.
                </p>
                <Link
                  to="/store"
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground transition hover:bg-primary/90"
                >
                  <Store className="h-4 w-4" />
                  Découvrir les boutiques
                </Link>
              </>
            )}
          </div>
        ) : (
          <>
            {totalUnread > 0 && (
              <p className="text-xs font-semibold text-primary" aria-live="polite">
                {totalUnread} message{totalUnread > 1 ? "s" : ""} non lu{totalUnread > 1 ? "s" : ""}
              </p>
            )}
            <ul
              className="divide-y divide-border/60 rounded-xl border border-border bg-card/60"
              role="list"
            >
              {visible.map((r) => {
                const p = profiles[r.other_user_id];
                const name = p?.full_name ?? "Membre ADS";
                const unread = Number(r.unread_count || 0);
                return (
                  <li key={r.id}>
                    <Link
                      to="/messages/$id"
                      params={{ id: r.id }}
                      className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-accent/50"
                    >
                      {p?.avatar_url ? (
                        <img
                          src={p.avatar_url}
                          alt=""
                          className="h-12 w-12 shrink-0 rounded-full border border-border object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <span
                          className={`grid h-12 w-12 shrink-0 place-items-center rounded-full border font-extrabold ${unread > 0 ? "border-primary/50 bg-primary/15 text-primary" : "border-border bg-secondary text-muted-foreground"}`}
                        >
                          {initials(name, r.other_user_id)}
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span
                            className={`truncate text-sm ${unread > 0 ? "font-bold text-foreground" : "font-semibold text-foreground"}`}
                          >
                            {name}
                            {p?.badge_verified && (
                              <BadgeCheck
                                className="ml-1 inline h-3.5 w-3.5 text-primary"
                                aria-label="Membre vérifié"
                              />
                            )}
                          </span>
                          <time
                            dateTime={r.last_message_at}
                            className="shrink-0 text-[11px] text-muted-foreground"
                          >
                            {timeAgo(r.last_message_at)}
                          </time>
                        </span>
                        <span className="mt-0.5 flex items-center gap-2">
                          <span
                            className={`min-w-0 flex-1 truncate text-xs ${unread > 0 ? "font-medium text-foreground/80" : "text-muted-foreground"}`}
                          >
                            {r.last_message ?? "Nouvelle conversation"}
                          </span>
                          {unread > 0 && (
                            <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
                              {unread > 9 ? "9+" : unread}
                            </span>
                          )}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
