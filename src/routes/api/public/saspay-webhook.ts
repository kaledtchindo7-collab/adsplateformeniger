import { createFileRoute } from "@tanstack/react-router";
import { handleSaspayWebhook } from "@/lib/saspay-webhook.shared";

// URL historique du webhook SasPay — conservée active car elle peut être celle
// configurée chez le prestataire. La logique vit dans le module partagé.
export const Route = createFileRoute("/api/public/saspay-webhook")({
  server: {
    handlers: {
      GET: async () =>
        Response.json({ ok: true, service: "saspay-webhook" }, { headers: { "Cache-Control": "no-store" } }),
      POST: async ({ request }) => handleSaspayWebhook(request),
    },
  },
});
