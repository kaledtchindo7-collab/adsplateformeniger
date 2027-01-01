import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

/**
 * Chat interne ADS — client minimal partagé par tous les points d'entrée
 * (« Discuter avec le vendeur », « Discuter » sur ADS Connect, etc.).
 *
 * La normalisation de la paire et l'unicité de la conversation sont garanties
 * côté base par la RPC open_conversation_with_user (jamais par le client).
 */

export const CHAT_MESSAGE_MAX = 2000;

/** Ouvre (ou retrouve) une conversation avec un membre et renvoie son id. */
export async function openConversationWith(opts: {
  otherUserId: string;
  productId?: string | null;
  shopId?: string | null;
}): Promise<string | null> {
  const { data, error } = await supabase.rpc("open_conversation_with_user", {
    _other_user: opts.otherUserId,
    ...(opts.productId != null ? { _product_id: opts.productId } : {}),
    ...(opts.shopId != null ? { _shop_id: opts.shopId } : {}),
  });
  if (error || !data) {
    toast.error(error?.message ?? "Conversation indisponible. Réessayez.");
    return null;
  }
  return data as string;
}

/** Nombre de messages non lus du membre connecté (badge), 0 en cas d'erreur. */
export async function countUnreadMessages(): Promise<number> {
  const { data, error } = await supabase.rpc("count_my_unread_messages");
  if (error || data == null) return 0;
  return Number(data);
}
