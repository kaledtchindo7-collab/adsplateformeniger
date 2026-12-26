import { createFileRoute } from "@tanstack/react-router";
import { handleSaspayWebhook } from "@/lib/saspay-webhook.shared";

// URL actuelle du webhook SasPay. La logique de rapprochement est centralisée
// dans le module partagé `saspay-webhook.shared` (aucune duplication).
export const Route = createFileRoute("/api/public/webhooks/saspay")({
  server: {
    handlers: {
      POST: async ({ request }) => handleSaspayWebhook(request),
    },
  },
});
