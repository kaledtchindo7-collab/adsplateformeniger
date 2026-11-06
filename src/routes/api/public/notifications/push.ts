import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

export const Route = createFileRoute("/api/public/notifications/push")({
  server: { handlers: { POST: async ({ request }) => {
    const parsed = z.object({ notificationId: z.string().uuid(), token: z.string().uuid() }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return new Response("Invalid request", { status: 400 });
    // Capability token is generated in PostgreSQL, never exposed to app clients.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: authorized, error } = await supabaseAdmin.from("push_deliveries").select("notification_id,status").eq("notification_id", parsed.data.notificationId).eq("delivery_token", parsed.data.token).maybeSingle();
    if (error || !authorized) return new Response("Unauthorized", { status: 401 });
    if (authorized.status !== "pending") return Response.json({ ok: true });
    const subject = process.env["VAPID_SUBJECT"], publicKey = process.env["VAPID_PUBLIC_KEY"], privateKey = process.env["VAPID_PRIVATE_KEY"];
    if (!subject || !publicKey || !privateKey) return new Response("Unavailable", { status: 503 });
    const { data: claimed } = await supabaseAdmin.from("push_deliveries").update({ status: "sending" }).eq("notification_id", parsed.data.notificationId).eq("status", "pending").select("notification_id").maybeSingle();
    if (!claimed) return Response.json({ ok: true });
    try {
      const { data: notification, error: readError } = await supabaseAdmin.from("notifications").select("id,user_id,title,body,link").eq("id", claimed.notification_id).single();
      if (readError || !notification) throw new Error("Notification unavailable");
      const { sendPushToUser } = await import("@/lib/push.server");
      const result = await sendPushToUser(supabaseAdmin, notification.user_id, notification, { subject, publicKey, privateKey });
      await supabaseAdmin.from("push_deliveries").update({ status: result.failed ? "failed" : "completed", completed_at: new Date().toISOString(), sent_count: result.sent }).eq("notification_id", claimed.notification_id);
      return Response.json({ ok: true });
    } catch {
      await supabaseAdmin.from("push_deliveries").update({ status: "failed" }).eq("notification_id", claimed.notification_id);
      return new Response("Delivery unavailable", { status: 503 });
    }
  } } },
});