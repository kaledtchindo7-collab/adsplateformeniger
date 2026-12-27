import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { getNotificationPreferences, playNotificationSound } from "@/lib/notification-preferences";

interface Notif {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  created_at: string;
}

const MAX_ITEMS = 30;
const REFRESH_AFTER_MS = 60_000;

/** N'accepte que les chemins internes et les adresses https : tout le reste (javascript:, data:, etc.) est ignoré. */
function resolveLink(link: string | null): { internal: string } | { external: string } | null {
  if (!link) return null;
  if (link.startsWith("/") && !link.startsWith("//")) return { internal: link };
  try {
    const url = new URL(link);
    if (url.origin === window.location.origin) return { internal: url.pathname + url.search + url.hash };
    if (url.protocol === "https:") return { external: url.toString() };
  } catch {
    // adresse invalide : ignoré
  }
  return null;
}

export function NotificationsBell({ buttonClassName }: { buttonClassName?: string }) {
  const { user } = useAuth();
  const userId = user?.id;
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const lastLoad = useRef(0);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [items, setItems] = useState<Notif[]>([]);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await supabase
      .from("notifications")
      .select("id,type,title,body,link,read,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(MAX_ITEMS);
    lastLoad.current = Date.now();
    if (error) {
      console.error(error);
      setFailed(true);
    } else {
      setFailed(false);
      setItems((data ?? []) as Notif[]);
    }
    setLoading(false);
  }, [userId]);

  // Chargement + écoute en temps réel (dépend de l'identifiant, pas de l'objet utilisateur)
  useEffect(() => {
    if (!userId) {
      setItems([]);
      return;
    }
    setLoading(true);
    void load();

    const channel = supabase
      .channel(`notifs-${userId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        (payload) => {
          const notification = payload.new as Notif;
          setItems((prev) =>
            prev.some((n) => n.id === notification.id) ? prev : [notification, ...prev].slice(0, MAX_ITEMS),
          );
          const preferences = getNotificationPreferences();
          if (preferences.sound) playNotificationSound(notification.type);
          if (preferences.vibration && typeof window !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(200);
        },
      )
      .subscribe();

    // Rattrapage des messages reçus pendant que l'application était en veille
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastLoad.current > REFRESH_AFTER_MS) void load();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [userId, load]);

  // Fermeture : toucher en dehors ou touche Échap
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!userId) return null;
  const unread = items.filter((n) => !n.read).length;

  async function markRead(id: string) {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    const { error } = await supabase.from("notifications").update({ read: true }).eq("id", id).eq("user_id", userId!);
    if (error) setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: false } : n)));
  }

  async function markAllRead() {
    if (busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.from("notifications").update({ read: true }).eq("user_id", userId!).eq("read", false);
      if (error) {
        toast.error("Impossible de marquer les notifications comme lues");
        return;
      }
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    } finally {
      setBusy(false);
    }
  }

  function openNotification(n: Notif) {
    setOpen(false);
    if (!n.read) void markRead(n.id);
    const target = resolveLink(n.link);
    if (!target) return;
    if ("internal" in target) router.history.push(target.internal);
    else window.open(target.external, "_blank", "noopener,noreferrer");
  }

  return (
    <div ref={rootRef} className="relative">
      <Button
        variant="outline"
        size="icon"
        onClick={() => setOpen((v) => !v)}
        className={`relative ${buttonClassName ?? ""}`}
        aria-label={unread > 0 ? `Notifications, ${unread} non lue${unread > 1 ? "s" : ""}` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 z-50 mt-2 max-h-96 w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-border bg-card shadow-elegant"
        >
          <div className="flex items-center justify-between border-b border-border p-3">
            <div className="text-sm font-semibold">Notifications</div>
            {unread > 0 && (
              <Button variant="ghost" size="sm" disabled={busy} onClick={markAllRead} className="text-xs">
                {busy ? <Loader2 className="animate-spin" /> : <CheckCheck />}Tout marquer lu
              </Button>
            )}
          </div>

          {loading ? (
            <div className="flex justify-center p-6 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>
          ) : failed ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              Impossible de charger les notifications.
              <button type="button" onClick={() => { setLoading(true); void load(); }} className="mt-2 block w-full font-semibold text-foreground underline">
                Réessayer
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">Aucune notification</div>
          ) : (
            <ul className="divide-y divide-border/60">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => openNotification(n)}
                    className={`block w-full p-3 text-left transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none ${!n.read ? "bg-gold/5" : ""}`}
                  >
                    <div className="flex items-start gap-2">
                      {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gold" aria-hidden="true" />}
                      <div className="min-w-0 flex-1">
                        <div className={`break-words text-sm ${n.read ? "font-normal" : "font-semibold"}`}>{n.title}</div>
                        {n.body && <div className="mt-0.5 line-clamp-2 break-words text-xs text-muted-foreground">{n.body}</div>}
                        <div className="mt-1 text-[10px] text-muted-foreground">{new Date(n.created_at).toLocaleString("fr-FR")}</div>
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
