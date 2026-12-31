import { useCallback, useEffect, useId, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { countUnreadMessages } from "@/lib/chat";
import { useAuth } from "@/hooks/use-auth";

/**
 * Badge de messages non lus : comptage initial + rafraîchissement en temps
 * réel à chaque nouveau message (publication supabase_realtime sur
 * public.chat_messages). Retombe à 0 si le membre n'est pas connecté.
 *
 * Le canal realtime porte un suffixe unique par instance : le hook est
 * monté simultanément dans la barre d'onglets, l'en-tête et le tableau de bord.
 */
export function useUnreadMessages() {
  const { user, loading } = useAuth();
  const instanceId = useId();
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(() => {
    void countUnreadMessages().then(setUnread);
  }, []);

  useEffect(() => {
    if (loading || !user) {
      setUnread(0);
      return;
    }
    refresh();
    const channel = supabase
      .channel(`chat-unread-${user.id}-${instanceId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, () =>
        refresh(),
      )
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "chat_messages" }, () =>
        refresh(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, loading, refresh, instanceId]);

  return { unread, refresh };
}
