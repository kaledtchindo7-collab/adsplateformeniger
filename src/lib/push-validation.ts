import { z } from "zod";
export function isPushEndpoint(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && (!url.port || url.port === "443") &&
      (url.hostname === "fcm.googleapis.com" || url.hostname === "updates.push.services.mozilla.com" || url.hostname.endsWith(".notify.windows.com") || url.hostname === "web.push.apple.com");
  } catch { return false; }
}
export const pushSubscriptionSchema = z.object({
  endpoint: z.string().max(2048).refine(isPushEndpoint, "Service push non autorisé"),
  p256dh: z.string().regex(/^[A-Za-z0-9_-]+={0,2}$/).min(80).max(100),
  auth: z.string().regex(/^[A-Za-z0-9_-]+={0,2}$/).min(20).max(30),
  appareil: z.string().max(200),
});
export function safeNotificationLink(link: string | null) {
  return link?.startsWith("/") && !link.startsWith("//") && !link.includes("\\") ? link : "/dashboard";
}