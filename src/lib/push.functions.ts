import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { pushSubscriptionSchema, isPushEndpoint } from "./push-validation";

export const getPushConfiguration = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(() => {
  const publicKey = process.env["VAPID_PUBLIC_KEY"];
  return { publicKey: publicKey ?? null, configured: !!(publicKey && process.env["VAPID_PRIVATE_KEY"] && process.env["VAPID_SUBJECT"]) };
});
export const savePushSubscription = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data) => pushSubscriptionSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: existing, error: readError } = await context.supabase.from("push_abonnements").select("id").eq("user_id", context.userId).eq("endpoint", data.endpoint).limit(1);
    if (readError) throw new Error("Abonnement indisponible");
    const result = existing?.[0] ? await context.supabase.from("push_abonnements").update(data).eq("id", existing[0].id).eq("user_id", context.userId) : await context.supabase.from("push_abonnements").insert({ ...data, user_id: context.userId });
    if (result.error) throw new Error("Impossible d’activer les notifications");
    return { ok: true };
  });
export const deletePushSubscription = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ endpoint: z.string().max(2048).refine(isPushEndpoint) }).parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("push_abonnements").delete().eq("endpoint", data.endpoint).eq("user_id", context.userId);
    if (error) throw new Error("Désactivation impossible");
    return { ok: true };
  });
export const testPushNotification = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const subject = process.env["VAPID_SUBJECT"], publicKey = process.env["VAPID_PUBLIC_KEY"], privateKey = process.env["VAPID_PRIVATE_KEY"];
  if (!subject || !publicKey || !privateKey) throw new Error("Notifications non configurées");
  const { data: previous, error } = await context.supabase.from("notifications").select("created_at").eq("user_id", context.userId).eq("type", "push_test").order("created_at", { ascending: false }).limit(1);
  if (error) throw new Error("Test indisponible");
  if (previous?.[0] && Date.now() - new Date(previous[0].created_at).getTime() < 60000) throw new Error("Attendez une minute avant un nouveau test");
  const { sendPushToUser } = await import("./push.server");
  const result = await sendPushToUser(context.supabase, context.userId, { id: `test-${Date.now()}`, title: "ADS · Notifications activées", body: "Votre téléphone peut recevoir les alertes ADS.", link: "/parametres" }, { subject, publicKey, privateKey });
  if (!result.sent) throw new Error("Aucun téléphone n’a accepté le test. Réactivez les notifications.");
  return result;
});