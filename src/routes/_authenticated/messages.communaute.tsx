import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { BackArrow } from "@/components/BackArrow";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowUp,
  BadgeCheck,
  Ban,
  Check,
  Clock,
  Copy,
  Flag,
  HeartHandshake,
  ImagePlus,
  Loader2,
  Lock,
  Megaphone,
  MessageCircle,
  Pin,
  Reply,
  ScrollText,
  Send,
  ShieldAlert,
  ShieldOff,
  Trash2,
  UserCheck,
  Users,
  WifiOff,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  COMMUNITY_BODY_MAX,
  COMMUNITY_IMAGE_MAX_BYTES,
  COMMUNITY_IMAGE_TYPES,
  COMMUNITY_PAGE_SIZE,
  COMMUNITY_SEND_COOLDOWN_MS,
  COMMUNITY_SUPPORT_PHONE,
  COMMUNITY_SUPPORT_URL,
  groupByDay,
  snippet,
  timeLabel,
} from "@/lib/community";

export const Route = createFileRoute("/_authenticated/messages/communaute")({
  head: () => ({
    meta: [
      { title: "Communauté ADS — ADS Niger" },
      {
        name: "description",
        content: "La messagerie des membres validés ADS : échanges, entraide et annonces.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CommunautePage,
});

const MESSAGE_FIELDS =
  "id,sender_id,body,image_path,deleted_at,deleted_by,reply_to_message_id,created_at";

const REPORT_REASONS = [
  "Contenu inapproprié",
  "Arnaque ou fraude",
  "Harcèlement",
  "Spam ou publicité",
  "Autre motif",
];

const CHARTER_RULES: { icon: LucideIcon; text: string }[] = [
  { icon: HeartHandshake, text: "Respect et entraide : courtoisie envers tous les membres." },
  { icon: Ban, text: "Aucune arnaque, publicité non autorisée ni spam." },
  { icon: ShieldAlert, text: "Aucun contenu injurieux, trompeur ou illégal." },
  { icon: Lock, text: "Téléphone, email et solde ne sont jamais partagés dans le groupe." },
  {
    icon: Users,
    text: "La modération ADS peut supprimer un message, suspendre un membre ou réserver le groupe aux annonces.",
  },
];

interface Message {
  id: string;
  sender_id: string;
  body: string | null;
  image_path: string | null;
  deleted_at: string | null;
  deleted_by: string | null;
  reply_to_message_id: string | null;
  created_at: string;
}

interface PublicProfile {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  badge_verified: boolean;
}

/** Message en cours d'envoi : « envoi » puis « envoyé », ou « échec, réessayer ». */
interface PendingMessage {
  tempId: string;
  body: string;
  file: File | null;
  imagePath: string | null;
  previewUrl: string | null;
  replyTo: { id: string; name: string; snippet: string } | null;
  status: "sending" | "error";
  error: string | null;
  createdAt: string;
}

interface ReplyInfo {
  id: string;
  name: string;
  snippet: string;
}

interface PinnedAnnouncement {
  message: { id: string; sender_id: string; body: string | null; image_path: string | null };
}

type RenderItem = Message & { pending: PendingMessage | null };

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
  const [gate, setGate] = useState<"checking" | "locked" | "suspended" | "charter" | "allowed">(
    "checking",
  );
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [profiles, setProfiles] = useState<Record<string, PublicProfile>>({});
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [replies, setReplies] = useState<Record<string, { sender_id: string; body: string | null }>>(
    {},
  );
  const [failed, setFailed] = useState(false);
  const [memberCount, setMemberCount] = useState<number | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [announcementsOnly, setAnnouncementsOnly] = useState(false);
  const [togglingAnnouncements, setTogglingAnnouncements] = useState(false);
  const [pinned, setPinned] = useState<PinnedAnnouncement | null>(null);
  const [suspendedIds, setSuspendedIds] = useState<Set<string>>(new Set());
  const [mySuspension, setMySuspension] = useState<{ reason: string | null } | null>(null);

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [pick, setPick] = useState<{ file: File; preview: string } | null>(null);
  const [replyTo, setReplyTo] = useState<ReplyInfo | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const [actionsFor, setActionsFor] = useState<string | false>(false);
  const [confirmDelete, setConfirmDelete] = useState<string | false>(false);
  const [reporting, setReporting] = useState<string | false>(false);
  const [reportBusy, setReportBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [pinBusy, setPinBusy] = useState<string | null>(null);
  const [suspendFor, setSuspendFor] = useState<{ id: string; name: string } | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [suspendBusy, setSuspendBusy] = useState(false);
  const [accepting, setAccepting] = useState(false);

  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [online, setOnline] = useState(true);
  const [keyboard, setKeyboard] = useState(0);
  const profileFetchedRef = useRef<Set<string>>(new Set());

  /** L'état de lecture avance dès l'ouverture et à chaque nouveau message reçu. */
  const markRead = useCallback(async () => {
    if (!user) return;
    const { error } = await supabase
      .from("community_read_state")
      .upsert({ user_id: user.id, last_read_at: new Date().toISOString() });
    if (error) {
      console.error("État de lecture impossible:", error.message);
      return;
    }
    // Le badge « Messages » (en-tête et barre d'onglets) se met à zéro aussitôt.
    window.dispatchEvent(new CustomEvent("ads:community-read"));
  }, [user]);

  const loadProfiles = useCallback(
    async (ids: string[]) => {
      const wanted = [
        ...new Set(
          ids.filter((id) => id && id !== user?.id && !profileFetchedRef.current.has(id)),
        ),
      ];
      if (!wanted.length) return;
      for (const id of wanted) profileFetchedRef.current.add(id);
      const { data, error } = await supabase.rpc("get_member_public_profiles", {
        _ids: wanted,
      });
      if (error) {
        for (const id of wanted) profileFetchedRef.current.delete(id);
        console.error("Profils publics indisponibles:", error.message);
        return;
      }
      const rows = (data ?? []) as unknown as PublicProfile[];
      setProfiles((prev) => ({
        ...prev,
        ...Object.fromEntries(rows.map((p) => [p.id, p])),
      }));
    },
    [user],
  );

  const refreshPins = useCallback(async () => {
    const { data: pinRows, error } = await supabase
      .from("community_pins")
      .select("message_id,created_at")
      .order("created_at", { ascending: false });
    if (error || !pinRows?.length) {
      if (error) console.error("Annonces épinglées indisponibles:", error.message);
      setPinned(null);
      return;
    }
    const latest = pinRows[0].message_id;
    const { data: msg } = await supabase
      .from("community_messages")
      .select("id,sender_id,body,image_path,deleted_at")
      .eq("id", latest)
      .maybeSingle();
    if (!msg || (msg as { deleted_at?: string | null }).deleted_at) {
      setPinned(null);
      return;
    }
    setPinned({ message: msg as PinnedAnnouncement["message"] });
    void loadProfiles([msg.sender_id]);
  }, [loadProfiles]);

  const loadSuspendedIds = useCallback(async () => {
    const { data, error } = await supabase
      .from("community_suspensions")
      .select("user_id");
    if (error) return;
    setSuspendedIds(new Set((data ?? []).map((r) => r.user_id)));
  }, []);

  const loadChat = useCallback(async () => {
    if (!user) return;
    const { data: rows, error } = await supabase
      .from("community_messages")
      .select(MESSAGE_FIELDS)
      .order("created_at", { ascending: false })
      .limit(COMMUNITY_PAGE_SIZE);
    if (error) {
      console.error(error);
      setFailed(true);
      setMessages([]);
      return;
    }
    setFailed(false);
    const list = ((rows ?? []) as Message[]).reverse();
    setMessages(list);
    setHasMore(list.length >= COMMUNITY_PAGE_SIZE);
    void markRead();
    void loadProfiles(list.map((m) => m.sender_id));

    void supabase.rpc("get_community_member_count").then(({ data }) => {
      setMemberCount(Number.isFinite(Number(data)) ? Number(data) : null);
    });

    const { data: settings } = await supabase
      .from("community_settings")
      .select("announcements_only")
      .eq("id", 1)
      .maybeSingle();
    setAnnouncementsOnly(Boolean((settings as { announcements_only?: boolean } | null)?.announcements_only));

    await refreshPins();
  }, [user, markRead, loadProfiles, refreshPins]);

  const load = useCallback(async () => {
    if (!user) return;
    // Accès : compte actif + validé (l'admin peut toujours lire et modérer).
    const { data: me, error: meErr } = await supabase
      .from("profiles")
      .select("status,validated_at")
      .eq("id", user.id)
      .maybeSingle();
    if (meErr) console.error("Profil indisponible:", meErr.message);
    const { data: adminFlag } = await supabase.rpc("is_admin", { _user_id: user.id });
    const admin = Boolean(adminFlag);
    setIsAdmin(admin);
    const meRow = me as { status?: string; validated_at?: string | null } | null;
    const validated = meRow?.status === "active" && meRow?.validated_at != null;
    if (!validated && !admin) {
      setGate("locked");
      return;
    }
    // Membre suspendu : l'accès au groupe est fermé jusqu'à réintégration.
    const { data: susp } = await supabase
      .from("community_suspensions")
      .select("reason,suspended_at")
      .eq("user_id", user.id)
      .maybeSingle();
    if (susp && !admin) {
      setMySuspension(susp as { reason: string | null });
      setGate("suspended");
      return;
    }
    if (admin) void loadSuspendedIds();
    // Charte courte à accepter avant le premier message.
    if (!admin) {
      const { data: charter } = await supabase
        .from("community_charter")
        .select("accepted_at")
        .eq("user_id", user.id)
        .maybeSingle();
      if (!charter) {
        setGate("charter");
        return;
      }
    }
    setGate("allowed");
    await loadChat();
  }, [user, loadChat, loadSuspendedIds]);

  useEffect(() => {
    void load();
  }, [load]);

  // Temps réel : nouveaux messages, suppressions, modération en direct.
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
          void loadProfiles([m.sender_id]);
          if (m.sender_id !== user.id) void markRead();
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "community_messages" },
        (payload) => {
          const m = payload.new as Message;
          setMessages((prev) => (prev ?? []).map((x) => (x.id === m.id ? { ...x, ...m } : x)));
          setPinned((prev) => (prev && prev.message.id === m.id && m.deleted_at ? null : prev));
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "community_pins" },
        () => void refreshPins(),
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "community_pins" },
        () => void refreshPins(),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "community_settings" },
        (payload) => {
          setAnnouncementsOnly(
            Boolean((payload.new as { announcements_only?: boolean }).announcements_only),
          );
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, gate, markRead, loadProfiles, refreshPins]);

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
        const { data } = await supabase.storage
          .from("community-media")
          .createSignedUrl(path, 3600);
        if (active && data?.signedUrl) {
          setImageUrls((prev) => ({ ...prev, [path]: data.signedUrl }));
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [messages, imageUrls, gate]);

  // Corps des messages cités en réponse (pagination : ils ne sont pas forcément
  // chargés à l'écran).
  useEffect(() => {
    const missing = [
      ...new Set(
        (messages ?? [])
          .map((m) => m.reply_to_message_id)
          .filter((id): id is string => id != null && !replies[id]),
      ),
    ];
    if (!missing.length) return;
    let active = true;
    (async () => {
      const { data, error } = await supabase
        .from("community_messages")
        .select("id,sender_id,body")
        .in("id", missing);
      if (error || !active) return;
      setReplies((prev) => ({
        ...prev,
        ...Object.fromEntries(((data ?? []) as { id: string; sender_id: string; body: string | null }[]).map((r) => [
          r.id,
          { sender_id: r.sender_id, body: r.body },
        ])),
      }));
    })();
    return () => {
      active = false;
    };
  }, [messages, replies]);

  // Connexion réseau : bannière + envoi bloqué hors ligne.
  useEffect(() => {
    setOnline(navigator.onLine);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  // Clavier mobile : la barre de saisie reste visible au-dessus du clavier.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => {
      const kb = Math.max(0, Math.round(window.innerHeight - vv.height));
      setKeyboard(kb > 120 ? kb : 0);
    };
    vv.addEventListener("resize", onResize);
    onResize();
    return () => {
      vv.removeEventListener("resize", onResize);
    };
  }, []);

  const items = useMemo<RenderItem[]>(() => {
    const sent = (messages ?? []).map((m) => ({ ...m, pending: null as PendingMessage | null }));
    const mine = pending.map((p) => ({
      id: p.tempId,
      sender_id: user?.id ?? "",
      body: p.body || null,
      image_path: p.imagePath,
      deleted_at: null,
      deleted_by: null,
      reply_to_message_id: p.replyTo?.id ?? null,
      created_at: p.createdAt,
      pending: p,
    }));
    return [...sent, ...mine];
  }, [messages, pending, user]);

  const groups = useMemo(() => groupByDay(items), [items]);

  // Défilement : coller au bas dès qu'un message arrive en fin de fil.
  const lastId = items.length ? items[items.length - 1].id : null;
  useEffect(() => {
    if (lastId) bottomRef.current?.scrollIntoView({ block: "end" });
  }, [lastId]);
  useEffect(() => {
    if (keyboard > 0) bottomRef.current?.scrollIntoView({ block: "end" });
  }, [keyboard]);

  // Messages plus anciens : chargement en remontant (30 par 30).
  const loadOlder = useCallback(async () => {
    if (!messages || loadingOlder || !hasMore) return;
    setLoadingOlder(true);
    try {
      const from = messages.length;
      const { data, error } = await supabase
        .from("community_messages")
        .select(MESSAGE_FIELDS)
        .order("created_at", { ascending: false })
        .range(from, from + COMMUNITY_PAGE_SIZE - 1);
      if (error) throw new Error(error.message);
      const older = ((data ?? []) as Message[]).reverse();
      if (older.length < COMMUNITY_PAGE_SIZE) setHasMore(false);
      if (!older.length) return;
      const known = new Set(messages.map((m) => m.id));
      const fresh = older.filter((m) => !known.has(m.id));
      if (!fresh.length) return;
      const prevHeight = document.documentElement.scrollHeight;
      setMessages((prev) => [...fresh, ...(prev ?? [])]);
      void loadProfiles(fresh.map((m) => m.sender_id));
      requestAnimationFrame(() => {
        window.scrollTo(0, document.documentElement.scrollHeight - prevHeight);
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Chargement impossible");
    } finally {
      setLoadingOlder(false);
    }
  }, [messages, loadingOlder, hasMore, loadProfiles]);

  useEffect(() => {
    function onScroll() {
      if (window.scrollY <= 160) void loadOlder();
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [loadOlder]);

  function onPickFile(file: File | null) {
    if (!file) return;
    if (!COMMUNITY_IMAGE_TYPES.includes(file.type)) {
      toast.error("Image JPG, PNG ou WEBP uniquement.");
      return;
    }
    if (file.size > COMMUNITY_IMAGE_MAX_BYTES) {
      toast.error("Image trop lourde : 5 Mo maximum.");
      return;
    }
    setPick({ file, preview: URL.createObjectURL(file) });
  }

  function clearPick() {
    if (pick) URL.revokeObjectURL(pick.preview);
    setPick(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  const insertMessage = useCallback(
    async (opts: { body: string; imagePath: string | null; replyToId: string | null }) => {
      if (!user) throw new Error("Session expirée : reconnectez-vous.");
      const { data, error } = await supabase
        .from("community_messages")
        .insert({
          sender_id: user.id,
          ...(opts.body ? { body: opts.body } : {}),
          ...(opts.imagePath ? { image_path: opts.imagePath } : {}),
          ...(opts.replyToId ? { reply_to_message_id: opts.replyToId } : {}),
        })
        .select(MESSAGE_FIELDS)
        .single();
      if (error) throw new Error(error.message);
      return data as Message;
    },
    [user],
  );

  function dropPending(tempId: string) {
    setPending((prev) => {
      const p = prev.find((x) => x.tempId === tempId);
      if (p?.previewUrl) URL.revokeObjectURL(p.previewUrl);
      return prev.filter((x) => x.tempId !== tempId);
    });
  }

  const send = useCallback(async () => {
    if (!user || sending || cooldown || uploading || !online) return;
    if (announcementsOnly && !isAdmin) return;
    const body = draft.trim();
    if (!body && !pick) return;
    if (body.length > COMMUNITY_BODY_MAX) {
      toast.error(`Message trop long : ${COMMUNITY_BODY_MAX} caractères maximum.`);
      return;
    }
    const thePick = pick;
    const info: ReplyInfo | null = replyTo;
    const pendingMsg: PendingMessage = {
      tempId: `pending-${crypto.randomUUID()}`,
      body,
      file: thePick?.file ?? null,
      imagePath: null,
      previewUrl: thePick?.preview ?? null,
      replyTo: info ? { id: info.id, name: info.name, snippet: info.snippet } : null,
      status: "sending",
      error: null,
      createdAt: new Date().toISOString(),
    };
    setPending((prev) => [...prev, pendingMsg]);
    setDraft("");
    setSending(true);
    try {
      let imagePath: string | null = null;
      if (thePick) {
        setUploading(true);
        const path = `${user.id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${extOf(thePick.file.type)}`;
        const { error: upErr } = await supabase.storage
          .from("community-media")
          .upload(path, thePick.file, { contentType: thePick.file.type });
        if (upErr) throw new Error(upErr.message);
        imagePath = path;
      }
      const m = await insertMessage({ body, imagePath, replyToId: info?.id ?? null });
      setMessages((prev) => (prev?.some((x) => x.id === m.id) ? prev : [...(prev ?? []), m]));
      dropPending(pendingMsg.tempId);
      setReplyTo(null);
      setCooldown(true);
      window.setTimeout(() => setCooldown(false), COMMUNITY_SEND_COOLDOWN_MS);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Envoi impossible";
      setPending((prev) =>
        prev.map((x) =>
          x.tempId === pendingMsg.tempId ? { ...x, status: "error", error: message } : x,
        ),
      );
      toast.error(message);
    } finally {
      setSending(false);
      setUploading(false);
    }
  }, [
    user, sending, cooldown, uploading, online, announcementsOnly, isAdmin,
    draft, pick, replyTo, insertMessage,
  ]);

  const retryPending = useCallback(
    async (p: PendingMessage) => {
      if (!user || p.status === "sending") return;
      setPending((prev) =>
        prev.map((x) => (x.tempId === p.tempId ? { ...x, status: "sending", error: null } : x)),
      );
      try {
        let imagePath = p.imagePath;
        if (!imagePath && p.file) {
          const path = `${user.id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${extOf(p.file.type)}`;
          const { error: upErr } = await supabase.storage
            .from("community-media")
            .upload(path, p.file, { contentType: p.file.type });
          if (upErr) throw new Error(upErr.message);
          imagePath = path;
        }
        const m = await insertMessage({
          body: p.body,
          imagePath,
          replyToId: p.replyTo?.id ?? null,
        });
        setMessages((prev) => (prev?.some((x) => x.id === m.id) ? prev : [...(prev ?? []), m]));
        dropPending(p.tempId);
        setReplyTo(null);
        setCooldown(true);
        window.setTimeout(() => setCooldown(false), COMMUNITY_SEND_COOLDOWN_MS);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Envoi impossible";
        setPending((prev) =>
          prev.map((x) =>
            x.tempId === p.tempId ? { ...x, status: "error", error: message } : x,
          ),
        );
        toast.error(message);
      }
    },
    [user, insertMessage],
  );

  async function acceptCharter() {
    if (!user || accepting) return;
    setAccepting(true);
    try {
      const { error } = await supabase.from("community_charter").insert({ user_id: user.id });
      if (error) throw new Error(error.message);
      setGate("allowed");
      toast.success("Bienvenue dans la communauté ADS");
      await loadChat();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Acceptation impossible");
    } finally {
      setAccepting(false);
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
      setActionsFor(false);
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
      const now = new Date().toISOString();
      setMessages((prev) =>
        (prev ?? []).map((m) =>
          m.id === messageId ? { ...m, deleted_at: now, deleted_by: user.id } : m,
        ),
      );
      setPinned((prev) => (prev?.message.id === messageId ? null : prev));
      toast.success("Message supprimé");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Suppression impossible");
    } finally {
      setDeleting(null);
      setConfirmDelete(false);
      setActionsFor(false);
    }
  }

  async function copyBody(m: RenderItem) {
    if (!m.body) return;
    try {
      await navigator.clipboard.writeText(m.body);
      toast.success("Message copié");
      setActionsFor(false);
    } catch {
      toast.error("Copie impossible sur cet appareil");
    }
  }

  async function togglePin(m: RenderItem) {
    if (!user || pinBusy) return;
    setPinBusy(m.id);
    try {
      if (pinned?.message.id === m.id) {
        const { error } = await supabase
          .from("community_pins")
          .delete()
          .eq("message_id", m.id);
        if (error) throw new Error(error.message);
        setPinned(null);
        toast.success("Annonce désépinglée");
      } else {
        const { error: delErr } = await supabase
          .from("community_pins")
          .delete()
          .neq("message_id", m.id);
        if (delErr) throw new Error(delErr.message);
        const { error: insErr } = await supabase
          .from("community_pins")
          .insert({ message_id: m.id, pinned_by: user.id });
        if (insErr) throw new Error(insErr.message);
        await refreshPins();
        toast.success("Annonce épinglée en tête du groupe");
      }
      setActionsFor(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Épingle impossible");
    } finally {
      setPinBusy(null);
    }
  }

  async function toggleAnnouncements() {
    if (!user || togglingAnnouncements) return;
    setTogglingAnnouncements(true);
    try {
      const next = !announcementsOnly;
      const { error } = await supabase
        .from("community_settings")
        .update({
          announcements_only: next,
          updated_by: user.id,
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1);
      if (error) throw new Error(error.message);
      setAnnouncementsOnly(next);
      toast.success(
        next
          ? "Mode « annonces seulement » activé : seuls les administrateurs publient"
          : "Mode « annonces seulement » désactivé : tous les membres publient",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Réglage impossible");
    } finally {
      setTogglingAnnouncements(false);
    }
  }

  async function confirmSuspend() {
    if (!user || !suspendFor || suspendBusy) return;
    setSuspendBusy(true);
    try {
      const { error } = await supabase.from("community_suspensions").insert({
        user_id: suspendFor.id,
        reason: suspendReason.trim() || null,
        suspended_by: user.id,
      });
      if (error) throw new Error(error.message);
      setSuspendedIds((prev) => new Set(prev).add(suspendFor.id));
      setSuspendFor(null);
      setSuspendReason("");
      setActionsFor(false);
      toast.success("Membre suspendu : son accès au groupe est fermé");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Suspension impossible");
    } finally {
      setSuspendBusy(false);
    }
  }

  async function unsuspendMember(userId: string) {
    const { error } = await supabase
      .from("community_suspensions")
      .delete()
      .eq("user_id", userId);
    if (error) {
      toast.error(error.message);
      return;
    }
    setSuspendedIds((prev) => {
      const next = new Set(prev);
      next.delete(userId);
      return next;
    });
    setActionsFor(false);
    toast.success("Membre réintégré dans le groupe");
  }

  const canSend =
    gate === "allowed" &&
    !sending &&
    !cooldown &&
    !uploading &&
    online &&
    (!announcementsOnly || isAdmin) &&
    Boolean(draft.trim() || pick);
  const inputBlocked = announcementsOnly && !isAdmin;

  if (loading || gate === "checking") {
    return (
      <div className="grid min-h-screen place-items-center bg-background" role="status">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Chargement" />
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
          <h2 className="mt-4 font-display text-lg font-extrabold">
            Groupe réservé aux membres validés
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Activez votre compte ADS (2 000 FCFA via SasPay) puis faites-le valider par
            l'équipe : vous accéderez à la messagerie communautaire instantanément.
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

  if (gate === "suspended") {
    return (
      <div className="min-h-screen bg-background px-4 py-6 text-foreground">
        <header className="mx-auto flex max-w-3xl items-center gap-2">
          <BackArrow fallback="/messages" />
          <h1 className="flex-1 font-display text-xl font-extrabold">Communauté ADS</h1>
        </header>
        <div className="mx-auto mt-10 max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-elegant">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-destructive/15 text-destructive">
            <ShieldOff className="h-8 w-8" />
          </span>
          <h2 className="mt-4 font-display text-lg font-extrabold">Accès suspendu</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Votre accès à la messagerie communautaire a été suspendu par la modération ADS.
          </p>
          {mySuspension?.reason && (
            <p className="mt-3 rounded-xl border border-border bg-secondary p-3 text-sm text-foreground">
              {mySuspension.reason}
            </p>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            Besoin d'en parler ? Écrivez au support ADS sur WhatsApp ({COMMUNITY_SUPPORT_PHONE}).
          </p>
          <div className="mt-6 grid gap-2">
            <a
              href={COMMUNITY_SUPPORT_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground transition hover:bg-primary/90 active:scale-95"
            >
              <MessageCircle className="h-4 w-4" /> Contacter le support ADS
            </a>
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

  if (gate === "charter") {
    return (
      <div className="min-h-screen bg-background px-4 py-6 text-foreground">
        <header className="mx-auto flex max-w-3xl items-center gap-2">
          <BackArrow fallback="/messages" />
          <h1 className="flex-1 font-display text-xl font-extrabold">Communauté ADS</h1>
        </header>
        <div className="mx-auto mt-10 max-w-md rounded-2xl border border-border bg-card p-6 shadow-elegant">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-primary/15 text-primary">
            <ScrollText className="h-7 w-7" />
          </span>
          <h2 className="mt-4 text-center font-display text-lg font-extrabold">
            Charte de la communauté
          </h2>
          <p className="mt-1 text-center text-xs text-muted-foreground">
            À accepter une fois, avant votre premier message.
          </p>
          <ul className="mt-5 space-y-3 text-sm">
            {CHARTER_RULES.map((rule) => (
              <li key={rule.text} className="flex items-start gap-2.5">
                <rule.icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="text-foreground">{rule.text}</span>
              </li>
            ))}
          </ul>
          <div className="mt-6 grid gap-2">
            <button
              type="button"
              onClick={() => void acceptCharter()}
              disabled={accepting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground transition hover:bg-primary/90 active:scale-95 disabled:opacity-50"
            >
              {accepting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              J'accepte et je rejoins le groupe
            </button>
            <Link
              to="/messages"
              className="rounded-lg border border-border px-5 py-2.5 text-center text-sm font-semibold transition hover:bg-accent"
            >
              Plus tard
            </Link>
          </div>
          <p className="mt-3 text-center text-[11px] text-muted-foreground">
            Votre acceptation est enregistrée pour ce compte.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background pb-28 text-foreground">
      {/* En-tête fixe : retour, logo, titre, nombre réel de membres. */}
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-2.5 px-4 py-3">
          <BackArrow fallback="/messages" />
          <img src="/logo.png" alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
          <div className="min-w-0 flex-1">
            <div className="truncate font-display text-base font-extrabold">Communauté ADS</div>
            <div className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
              <Users className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {memberCount != null
                  ? `${memberCount} ${memberCount > 1 ? "membres validés" : "membre validé"}`
                  : "Membres validés"}
              </span>
            </div>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => void toggleAnnouncements()}
              disabled={togglingAnnouncements}
              aria-pressed={announcementsOnly}
              aria-label="Mode annonces seulement"
              title="Mode annonces seulement : seuls les administrateurs publient"
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border transition active:scale-95 disabled:opacity-50 ${
                announcementsOnly
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              {togglingAnnouncements ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Megaphone className="h-5 w-5" />
              )}
            </button>
          )}
        </div>
      </header>

      {/* Annonce épinglée par l'admin, en tête du fil. */}
      {pinned && (
        <div className="mx-auto w-full max-w-3xl px-4 pt-3">
          <div className="flex items-start gap-2.5 rounded-2xl border border-primary/40 bg-primary/10 p-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/20 text-primary">
              <Megaphone className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-primary">
                Annonce épinglée
              </p>
              <p className="text-sm font-bold text-foreground">
                {pinned.message.sender_id === user?.id
                  ? "Vous"
                  : (profiles[pinned.message.sender_id]?.full_name ?? "Membre ADS")}
                {profiles[pinned.message.sender_id]?.badge_verified && (
                  <BadgeCheck
                    className="ml-1 inline h-3.5 w-3.5 align-[-2px] text-primary"
                    aria-label="Membre vérifié"
                  />
                )}
              </p>
              <p className="mt-0.5 line-clamp-3 text-sm text-muted-foreground">
                {pinned.message.body
                  ? snippet(pinned.message.body, 160)
                  : pinned.message.image_path
                    ? "Image partagée en annonce"
                    : ""}
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() =>
                  void togglePin({
                    id: pinned.message.id,
                  } as RenderItem)
                }
                aria-label="Désépingler l'annonce"
                title="Désépingler l'annonce"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mode « annonces seulement » : bannière pour les membres. */}
      {announcementsOnly && !isAdmin && (
        <div className="mx-auto mt-3 flex w-full max-w-3xl items-start gap-2.5 rounded-xl border border-border bg-secondary px-4 py-3 text-sm">
          <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <p className="text-foreground">
            Mode annonces : seuls les administrateurs publient pour l'instant.
          </p>
        </div>
      )}

      {!online && (
        <div
          role="status"
          className="mx-auto mt-3 flex w-full max-w-3xl items-start gap-2.5 rounded-xl border border-border bg-secondary px-4 py-3 text-sm"
        >
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <p className="text-foreground">
            Hors connexion : les nouveaux messages reviendront à la reconnexion.
          </p>
        </div>
      )}

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-end px-4 py-4">
        {messages === null ? (
          <div className="grid flex-1 place-items-center" role="status" aria-label="Chargement du groupe">
            <div className="grid gap-2">
              <div className="h-3 w-40 animate-pulse rounded-full bg-secondary" />
              <div className="ml-12 h-10 w-56 animate-pulse rounded-2xl bg-secondary" />
              <div className="ml-auto h-10 w-48 animate-pulse rounded-2xl bg-secondary/70" />
              <div className="ml-6 h-10 w-64 animate-pulse rounded-2xl bg-secondary" />
              <Loader2 className="mx-auto mt-2 h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          </div>
        ) : failed ? (
          <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-8 text-center text-sm">
            <AlertTriangle className="mx-auto mb-2 h-6 w-6 text-destructive" aria-hidden="true" />
            <p>Impossible de charger la communauté. Réessayez.</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold transition hover:bg-accent"
            >
              <Loader2 className="h-4 w-4" /> Réessayer
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <Users className="mx-auto mb-3 h-10 w-10 text-muted-foreground" aria-hidden="true" />
            <p className="font-semibold text-foreground">La discussion commence ici</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Aucun message pour l'instant : lancez les échanges avec les membres validés.
            </p>
          </div>
        ) : (
          <div role="log" aria-label="Fil de la communauté">
            {hasMore && (
              <button
                type="button"
                onClick={() => void loadOlder()}
                disabled={loadingOlder}
                className="mx-auto mb-3 flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-muted-foreground transition hover:text-foreground disabled:opacity-50"
              >
                {loadingOlder ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowUp className="h-3.5 w-3.5" />
                )}
                Messages plus anciens
              </button>
            )}
            {groups.map((g) => (
              <div key={g.key}>
                <div className="my-3 flex justify-center" aria-hidden="true">
                  <span className="rounded-full bg-secondary px-3 py-1 text-[11px] font-semibold text-muted-foreground">
                    {g.label}
                  </span>
                </div>
                <ul className="space-y-2.5">
                  {g.items.map((m) => {
                    const mine = m.sender_id === user?.id;
                    const p = profiles[m.sender_id];
                    const name = mine ? "Vous" : (p?.full_name ?? "Membre ADS");
                    const deleted = m.deleted_at != null;
                    const url = m.image_path ? imageUrls[m.image_path] : undefined;
                    const quoted = m.reply_to_message_id ? replies[m.reply_to_message_id] : undefined;
                    const quotedProfile = quoted ? profiles[quoted.sender_id] : undefined;
                    return (
                      <li
                        key={m.id}
                        className={`group flex items-end gap-2 ${mine ? "justify-end" : "justify-start"}`}
                      >
                        {!mine && (
                          <span
                            aria-hidden="true"
                            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border bg-secondary text-xs font-extrabold text-muted-foreground"
                          >
                            {p?.avatar_url ? (
                              <img
                                src={p.avatar_url}
                                alt=""
                                className="h-8 w-8 rounded-full object-cover"
                                loading="lazy"
                              />
                            ) : (
                              initials(name, m.sender_id)
                            )}
                          </span>
                        )}
                        <div className="relative max-w-[85%] sm:max-w-[70%]">
                          <button
                            type="button"
                            onClick={() => {
                              setReporting(false);
                              setConfirmDelete(false);
                              setActionsFor(actionsFor === m.id ? false : m.id);
                            }}
                            aria-label={`Message de ${name}, ${timeLabel(m.created_at)} : actions`}
                            className={`block w-full rounded-2xl px-3.5 py-2 text-left text-sm ${
                              mine
                                ? "rounded-br-md bg-primary text-primary-foreground"
                                : "rounded-bl-md border border-border bg-card text-foreground"
                            }`}
                          >
                            {!mine && !deleted && (
                              <div className="mb-1 flex items-center gap-1 text-[11px] font-bold text-primary">
                                <span className="truncate">{name}</span>
                                {p?.badge_verified && (
                                  <BadgeCheck
                                    className="h-3.5 w-3.5 shrink-0"
                                    aria-label="Membre vérifié"
                                  />
                                )}
                              </div>
                            )}
                            {(quoted || m.pending?.replyTo) && !deleted && (
                              <div
                                className={`mb-1.5 rounded-lg border-l-2 px-2 py-1 text-xs ${
                                  mine
                                    ? "border-primary-foreground/60 bg-primary/25"
                                    : "border-primary/60 bg-secondary"
                                }`}
                              >
                                <span className="block font-bold">
                                  {m.pending?.replyTo
                                    ? m.pending.replyTo.name
                                    : quotedProfile?.full_name ?? "Membre ADS"}
                                </span>
                                <span className="block truncate opacity-80">
                                  {m.pending?.replyTo
                                    ? m.pending.replyTo.snippet || "Image"
                                    : snippet(quoted?.body ?? "") || "Message"}
                                </span>
                              </div>
                            )}
                            {deleted ? (
                              <p
                                className={`italic ${mine ? "text-primary-foreground/70" : "text-muted-foreground"}`}
                              >
                                Message supprimé
                              </p>
                            ) : (
                              <>
                                {m.body && (
                                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                                )}
                                {m.pending?.previewUrl ? (
                                  <img
                                    src={m.pending.previewUrl}
                                    alt="Image en cours d'envoi"
                                    className="mt-1.5 max-h-64 rounded-xl object-cover"
                                  />
                                ) : m.image_path ? (
                                  url ? (
                                    <a href={url} target="_blank" rel="noreferrer" className="mt-1.5 block">
                                      <img
                                        src={url}
                                        alt="Image partagée"
                                        className="max-h-64 rounded-xl object-cover"
                                        loading="lazy"
                                      />
                                    </a>
                                  ) : (
                                    <span className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Chargement de
                                      l'image…
                                    </span>
                                  )
                                ) : null}
                              </>
                            )}
                            <div
                              className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                                mine ? "text-primary-foreground/70" : "text-muted-foreground"
                              }`}
                            >
                              <time dateTime={m.created_at}>{timeLabel(m.created_at)}</time>
                              {mine && !m.pending && <Check className="h-3 w-3" aria-label="Envoyé" />}
                              {m.pending?.status === "sending" && (
                                <Clock
                                  className="h-3 w-3 animate-pulse"
                                  aria-label="Envoi en cours"
                                />
                              )}
                              {m.pending?.status === "error" && (
                                <AlertTriangle
                                  className="h-3 w-3 text-destructive"
                                  aria-label="Échec de l'envoi"
                                />
                              )}
                            </div>
                          </button>

                          {m.pending?.status === "error" && (
                            <div className="mt-1 flex items-center justify-end gap-2 text-[11px]">
                              <span className="truncate text-destructive" title={m.pending.error ?? ""}>
                                Échec de l'envoi
                              </span>
                              <button
                                type="button"
                                onClick={() => void retryPending(m.pending as PendingMessage)}
                                className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 font-semibold text-foreground transition hover:bg-accent active:scale-95"
                              >
                                <Send className="h-3 w-3" /> Réessayer
                              </button>
                              <button
                                type="button"
                                onClick={() => dropPending(m.pending?.tempId ?? "")}
                                aria-label="Abandonner le message"
                                className="grid h-6 w-6 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}

                          {actionsFor === m.id && (
                            <button
                              type="button"
                              aria-label="Fermer les actions"
                              className="fixed inset-0 z-20 cursor-default"
                              onClick={() => {
                                setActionsFor(false);
                                setConfirmDelete(false);
                                setReporting(false);
                              }}
                            />
                          )}
                          {actionsFor === m.id && !deleted && (
                            <div
                              className={`absolute top-full z-30 mt-1 flex flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1.5 shadow-xl ${
                                mine ? "right-0" : "left-0"
                              }`}
                            >
                              {!m.pending && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyTo({
                                      id: m.id,
                                      name: mine ? "Vous" : name,
                                      snippet: snippet(m.body ?? ""),
                                    });
                                    setActionsFor(false);
                                  }}
                                  aria-label="Répondre à ce message"
                                  title="Répondre"
                                  className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground"
                                >
                                  <Reply className="h-4 w-4" />
                                </button>
                              )}
                              {m.body && (
                                <button
                                  type="button"
                                  onClick={() => void copyBody(m)}
                                  aria-label="Copier le message"
                                  title="Copier"
                                  className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground"
                                >
                                  <Copy className="h-4 w-4" />
                                </button>
                              )}
                              {!mine && !m.pending && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDelete(false);
                                    setReporting(reporting === m.id ? false : m.id);
                                  }}
                                  aria-label="Signaler ce message"
                                  title="Signaler"
                                  className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition hover:text-foreground"
                                >
                                  <Flag className="h-4 w-4" />
                                </button>
                              )}
                              {(mine || isAdmin) && !m.pending && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (confirmDelete === m.id) void remove(m.id);
                                    else setConfirmDelete(m.id);
                                  }}
                                  disabled={deleting === m.id}
                                  aria-label="Supprimer ce message"
                                  title="Supprimer"
                                  className={`grid h-8 place-items-center rounded-lg px-2 text-xs font-semibold transition hover:bg-accent disabled:opacity-50 ${
                                    confirmDelete === m.id
                                      ? "w-auto text-destructive"
                                      : "w-8 text-muted-foreground hover:text-destructive"
                                  }`}
                                >
                                  {deleting === m.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <>
                                      <Trash2 className="h-4 w-4" />
                                      {confirmDelete === m.id && (
                                        <span className="ml-1">Confirmer ?</span>
                                      )}
                                    </>
                                  )}
                                </button>
                              )}
                              {isAdmin && !m.pending && (
                                <button
                                  type="button"
                                  onClick={() => void togglePin(m)}
                                  disabled={pinBusy === m.id}
                                  aria-label={
                                    pinned?.message.id === m.id
                                      ? "Désépingler l'annonce"
                                      : "Épingler en annonce"
                                  }
                                  title={
                                    pinned?.message.id === m.id
                                      ? "Désépingler l'annonce"
                                      : "Épingler en annonce"
                                  }
                                  className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition hover:text-primary disabled:opacity-50"
                                >
                                  {pinBusy === m.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <Pin
                                      className={`h-4 w-4 ${pinned?.message.id === m.id ? "text-primary" : ""}`}
                                    />
                                  )}
                                </button>
                              )}
                              {isAdmin && !mine && !m.pending && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (suspendedIds.has(m.sender_id)) {
                                      void unsuspendMember(m.sender_id);
                                    } else {
                                      setActionsFor(false);
                                      setSuspendFor({ id: m.sender_id, name });
                                    }
                                  }}
                                  aria-label={
                                    suspendedIds.has(m.sender_id)
                                      ? "Réintégrer ce membre"
                                      : "Suspendre ce membre"
                                  }
                                  title={
                                    suspendedIds.has(m.sender_id)
                                      ? "Réintégrer ce membre"
                                      : "Suspendre ce membre"
                                  }
                                  className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition hover:text-destructive"
                                >
                                  {suspendedIds.has(m.sender_id) ? (
                                    <UserCheck className="h-4 w-4 text-primary" />
                                  ) : (
                                    <Ban className="h-4 w-4" />
                                  )}
                                </button>
                              )}
                            </div>
                          )}
                          {reporting === m.id && (
                            <div className="absolute top-full z-30 mt-1 w-56 rounded-xl border border-border bg-card p-3 shadow-xl">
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
                </ul>
              </div>
            ))}
            <div ref={bottomRef} aria-hidden="true" />
          </div>
        )}
      </div>

      {/* Modale de suspension (admin). */}
      {suspendFor && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-background/80 px-4 backdrop-blur">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-xl">
            <div className="flex items-center gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-destructive/15 text-destructive">
                <Ban className="h-4 w-4" />
              </span>
              <p className="font-display text-base font-extrabold">Suspendre un membre</p>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              {suspendFor.name} perdra l'accès à la messagerie communautaire jusqu'à sa
              réintégration. Indiquez le motif (facultatif, visible par le membre).
            </p>
            <label htmlFor="suspend-reason" className="sr-only">
              Motif de la suspension
            </label>
            <textarea
              id="suspend-reason"
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value.slice(0, 500))}
              rows={2}
              placeholder="Motif de la suspension…"
              className="mt-3 w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus:border-primary"
            />
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setSuspendFor(null);
                  setSuspendReason("");
                }}
                disabled={suspendBusy}
                className="rounded-lg border border-border px-4 py-2.5 text-sm font-semibold transition hover:bg-accent disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void confirmSuspend()}
                disabled={suspendBusy}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-destructive px-4 py-2.5 text-sm font-bold text-white transition hover:bg-destructive/90 active:scale-95 disabled:opacity-50"
              >
                {suspendBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Suspendre
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Barre de saisie fixée en bas, visible au-dessus du clavier ouvert. */}
      <div
        className={`fixed inset-x-0 z-30 border-t border-border bg-background/95 backdrop-blur ${
          keyboard > 0 ? "" : "bottom-16 md:bottom-0"
        }`}
        style={keyboard > 0 ? { bottom: `${keyboard}px` } : undefined}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          className="mx-auto max-w-3xl px-4 py-3"
        >
          {replyTo && (
            <div className="mb-2 flex items-center gap-2 rounded-xl border border-border bg-card p-2">
              <Reply className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-primary">{replyTo.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {replyTo.snippet || "Image"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                aria-label="Annuler la réponse"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          {pick && (
            <div className="mb-2 flex items-center gap-2 rounded-xl border border-border bg-card p-2">
              <img
                src={pick.preview}
                alt="Aperçu de l'image"
                className="h-14 w-14 rounded-lg object-cover"
              />
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                {pick.file.name}
              </span>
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
              disabled={uploading || Boolean(pick) || inputBlocked || !online}
              aria-label="Joindre une image"
              title="Joindre une image (JPG, PNG ou WEBP, 5 Mo max)"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-border bg-card text-muted-foreground transition hover:text-foreground active:scale-95 disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <ImagePlus className="h-5 w-5" />
              )}
            </button>
            <label htmlFor="communaute-input" className="sr-only">
              Votre message
            </label>
            <textarea
              id="communaute-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, COMMUNITY_BODY_MAX))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              rows={1}
              placeholder="Écrivez à la communauté…"
              disabled={inputBlocked || !online}
              className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!canSend}
              aria-label="Envoyer le message"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground transition hover:bg-primary/90 active:scale-95 disabled:opacity-50"
            >
              {sending || uploading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Send className="h-5 w-5" />
              )}
            </button>
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
            <span>
              {!online
                ? "Hors connexion : envoi bloqué"
                : inputBlocked
                  ? "Mode annonces : seuls les administrateurs publient"
                  : cooldown
                    ? "Patientez 2 s entre deux messages"
                    : "1 message / 2 s · images 5 Mo max"}
            </span>
            <span>
              {draft.length}/{COMMUNITY_BODY_MAX}
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
