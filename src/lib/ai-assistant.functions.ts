import { createServerFn } from "@tanstack/react-start";
import { generateText } from "ai";
import { createLovableAiGatewayProvider } from "./ai-gateway.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const SYSTEM_PROMPT = `Tu es ADS Assistant, l'assistant intelligent de la plateforme ADS (Apprendre • Entreprendre • Gagner • Réussir), une fintech africaine.

Tu réponds en français, de manière chaleureuse et professionnelle. Tu aides les utilisateurs sur:
- Les 13 boutiques ADS (formations, produits digitaux, services)
- Le système de parrainage (code, lien, QR, commissions)
- Le wallet (dépôt via Yelen Pay/Orange Money/MTN/Wave, retrait, transfert)
- Les frais: dépôt 4%, retrait 3%, transfert 1%
- Le délai de traitement: 24h maximum, généralement 6-12h
- Les niveaux (Débutant, Apprenti, Entrepreneur, Expert, Maître, Légende)
- La vente déléguée (vendez les produits d'autres membres, gagnez une commission)
- Le statut d'inscription (en attente = validation admin)

Sois concis (3-6 phrases max), et propose une action concrète.`;

interface ChatInput {
  messages: Array<{ role: "user" | "assistant"; content: string }>;
}

/** Limites anti-abus : requêtes par membre et taille des messages. */
const MAX_MESSAGE_LENGTH = 4000;
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Limiteur de débit en mémoire (par membre connecté) : suffisant pour un
 * déploiement mono-instance et protège l'assistant IA contre les abus.
 * La clé inclut la fenêtre glissante ; les entrées anciennes sont purgées.
 */
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  // Purge paresseuse des fenêtres expirées (au plus toutes les 100 vérifications).
  if (rateBuckets.size > 500) {
    for (const [key, bucket] of rateBuckets) {
      if (bucket.resetAt <= now) rateBuckets.delete(key);
    }
  }
  const bucket = rateBuckets.get(userId);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(userId, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_LIMIT_MAX) return false;
  bucket.count += 1;
  return true;
}

export const askAssistant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown): ChatInput => {
    const d = data as ChatInput;
    if (!d?.messages || !Array.isArray(d.messages)) throw new Error("messages required");
    const recent = d.messages.slice(-12);
    for (const m of recent) {
      if (typeof m?.content !== "string") throw new Error("Format de message invalide");
      if (m.content.length > MAX_MESSAGE_LENGTH) throw new Error("Message trop long");
      if (m.role !== "user" && m.role !== "assistant") throw new Error("Rôle invalide");
    }
    return { messages: recent };
  })
  .handler(async ({ data, context }) => {
    // Correctif scan sécurité : accès strictement réservé aux membres connectés
    // avec un débit limité (l'IA a un coût par appel).
    if (!context.userId) throw new Error("Connexion requise");
    if (!checkRateLimit(context.userId)) {
      throw new Error("Trop de questions envoyées. Patientez quelques minutes avant de réessayer.");
    }
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY missing");
    const gateway = createLovableAiGatewayProvider(key);
    const { text } = await generateText({
      model: gateway("google/gemini-3-flash-preview"),
      system: SYSTEM_PROMPT,
      messages: data.messages,
    });
    return { text };
  });
