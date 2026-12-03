import { buildPushPayload } from "@block65/webcrypto-web-push";
import { isPushEndpoint, safeNotificationLink } from "./push-validation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export async function sendPushToUser(client: SupabaseClient<Database>, userId: string, message: { id: string; title: string; body: string | null; link: string | null }, vapid: { subject: string; publicKey: string; privateKey: string }) {
  const { data: subscriptions, error } = await client.from("push_abonnements").select("id,endpoint,p256dh,auth").eq("user_id", userId);
  if (error) throw new Error("Abonnements indisponibles");
  let sent = 0; let failed = 0;
  const rows = subscriptions ?? [];
  for (let offset = 0; offset < rows.length; offset += 5) {
    await Promise.all(rows.slice(offset, offset + 5).map(async (row) => {
      const { endpoint, p256dh, auth } = row;
      if (!endpoint || !p256dh || !auth || !isPushEndpoint(endpoint)) { failed++; return; }
      try {
        const payload = await buildPushPayload({ data: JSON.stringify({ title: message.title.slice(0, 120), body: message.body?.slice(0, 500), url: safeNotificationLink(message.link), tag: message.id }), options: { ttl: 86400 } }, { endpoint, expirationTime: null, keys: { p256dh, auth } }, vapid);
        const response = await fetch(endpoint, { ...payload, redirect: "error", signal: AbortSignal.timeout(10000) });
        await response.arrayBuffer();
        if (response.status === 404 || response.status === 410) await client.from("push_abonnements").delete().eq("id", row.id).eq("user_id", userId);
        else if (response.ok) sent++;
        else failed++;
      } catch { failed++; }
    }));
  }
  return { sent, failed };
}