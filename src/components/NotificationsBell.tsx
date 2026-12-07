import { useEffect, useState } from "react";
import { Bell, Loader2 } from "lucide-react";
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

export function NotificationsBell() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<Notif[]>([]);

  useEffect(() => {
    if (!user) { setItems([]); return; }
    const userId = user.id;
    let active = true;
    async function load() {
      const { data } = await supabase
        .from("notifications")
        .select("id,type,title,body,link,read,created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(30);
      if (active) setItems((data ?? []) as Notif[]);
    }
    load();
    const ch = supabase
      .channel(`notifs-${user.id}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        (payload) => {
          const notification = payload.new as Notif;
          setItems((prev) => [notification, ...prev]);
          const preferences = getNotificationPreferences();
          if (preferences.sound) playNotificationSound(notification.type);
          if (preferences.vibration && typeof window !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(200);
        })
      .subscribe();
    return () => { active = false; supabase.removeChannel(ch); };
  }, [user]);

  if (!user) return null;
  const unread = items.filter((n) => !n.read).length;

  async function markAllRead() {
    if (!user || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.from("notifications").update({ read: true }).eq("user_id", user.id).eq("read", false);
      if (error) { toast.error("Impossible de marquer les notifications comme lues"); return; }
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    } finally { setBusy(false); }
  }

  return (
    <div className="relative">
      <Button variant="outline" size="icon"
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border hover:bg-accent"
        aria-label="Notifications"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold grid place-items-center px-1">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Button>
      {open && (
        <div className="absolute right-0 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-lg border border-border bg-card shadow-elegant z-50 max-h-96 overflow-y-auto">
          <div className="flex items-center justify-between p-3 border-b border-border">
            <div className="font-semibold text-sm">Notifications</div>
            {unread > 0 && (
              <Button variant="ghost" size="sm" disabled={busy} onClick={markAllRead} className="text-xs">
                {busy && <Loader2 className="animate-spin" />}Tout marquer lu
              </Button>
            )}
          </div>
          {items.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">Aucune notification</div>
          ) : (
            <div className="divide-y divide-border/60">
              {items.map((n) => (
                <a
                  key={n.id}
                  href={n.link ?? "#"}
                  className={`block p-3 hover:bg-accent transition ${!n.read ? "bg-gold/5" : ""}`}
                >
                  <div className="flex items-start gap-2">
                    {!n.read && <span className="mt-1.5 h-2 w-2 rounded-full bg-gold shrink-0" />}
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm">{n.title}</div>
                      {n.body && <div className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{n.body}</div>}
                      <div className="text-[10px] text-muted-foreground mt-1">
                        {new Date(n.created_at).toLocaleString("fr-FR")}
                      </div>
                    </div>
                  </div>
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
