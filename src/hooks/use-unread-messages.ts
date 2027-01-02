import { useCallback, useEffect, useId, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { countUnreadMessages } from "@/lib/chat";
import { countMyCommunityUnread } from "@/lib/community";
import { useAuth } from "@/hooks/use-auth";

/**
 * Badge de messages non lus : comptage initial + rafraîchissement en temps
 * réel à chaque nouveau message (publications supabase_realtime sur
 * public.chat_messages et public.community_messages). Retombe à 0 si le
 * membre n'est pas connecté.
 *
 * Le badge additionne les non lus des conversations privées (1-à-1) et ceux
 * du groupe communautaire (membres validés uniquement — la RPC renvoie 0
 * pour les autres comptes).
 *
 * Le canal realtime porte un suffixe unique par instance : le hook est
 * monté simultanément dans la barre d'onglets, l'en-tête et le tableau de bord.
 */
export function useUnreadMessages() {
  const { user, loading } = useAuth();
  const instanceId = useId();
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(() => {
    void Promise.all([countUnreadMessages(), countMyCommunityUnread()]).then(
      ([privates, community]) => setUnread(privates + community),
    );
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
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "community_messages" },
        () => refresh(),
      )
      .subscribe();
    // La page du groupe annonce ses lectures : le badge se met à jour aussitôt.
    const onCommunityRead = () => refresh();
    window.addEventListener("ads:community-read", onCommunityRead);
    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener("ads:community-read", onCommunityRead);
    };
  }, [user, loading, refresh, instanceId]);

  return { unread, refresh };
}
