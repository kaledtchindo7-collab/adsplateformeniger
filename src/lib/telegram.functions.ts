import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const orderSchema = z.object({
  formation_id: z.string().uuid(),
  titre: z.string().trim().min(1).max(300),
  prix: z.number().nonnegative(),
});

/**
 * Notification d'une commande de formation vers Telegram (configuration via
 * TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID). Meilleure effort : jamais bloquant
 * pour l'achat lui-même.
 */
export const notifyFormationOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => orderSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { sendTelegramNotification } = await import("@/lib/telegram.server");
    const ok = await sendTelegramNotification(
      `[ADS] Nouvelle commande de formation\nTitre : ${data.titre}\nMontant : ${data.prix.toLocaleString("fr-FR")} FCFA\nMembre : ${context.userId.slice(0, 8)}…`,
    );
    return { ok };
  });
