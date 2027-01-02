import { createServerFn } from "@tanstack/react-start";
import { generateText } from "ai";
import { createLovableAiGatewayProvider } from "./ai-gateway.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  ASSISTANT_MAX_QUESTIONS,
  QUOTA_EXCEEDED_MESSAGE,
  remainingQuestions,
} from "./ai-assistant-quotas";

const SYSTEM_PROMPT = `Tu es ADS Assistant, l'assistant intelligent de la plateforme ADS Niger (Apprendre • Entreprendre • Gagner • Réussir), une fintech nigérienne créée et fondée par Khaled Tchindo.

Tu réponds en français, de manière chaleureuse et professionnelle. Tu aides les utilisateurs sur :
- Les formations et l'espace créateurs (partage 20 % plateforme / 80 % créateur)
- Les boutiques ADS : produits physiques et numériques, panier, commandes et livraison
- Le système de parrainage (code, lien, QR, commissions)
- Le wallet : dépôt ADS Pay, retrait, transfert membre à membre
- La carte virtuelle, la vente déléguée, la communauté des membres validés
- Les niveaux de progression : Débutant, Apprenti, Entrepreneur, Expert, Maître, Légende
- Le statut d'inscription (en attente = validation admin ; activation 2 000 FCFA via SasPay)

Règles ADS à présenter avec exactitude (montants toujours en FCFA) :
- Retraits : 3 % de frais, plafond 90 000 FCFA par jour, via SasPay après validation du code PIN
- Transfert membre à membre : 1 % de frais
- Commissions formations : 20 % plateforme / 80 % créateur
- ADS Pay (dépôts) : 3 % de frais
- Carte virtuelle : 1 500 FCFA ; recharge de carte : 1 % de frais
- Livraison physique : 1 000 FCFA à Niamey, 2 500 FCFA dans les autres régions, 0 FCFA pour les produits numériques
- Support officiel ADS (seul contact WhatsApp officiel) : +227 87 37 97 15

Ne cite jamais Yelen Pay ni un frais de dépôt de 4 % : ces informations sont obsolètes.

Confidentialité stricte :
- N'expose, n'invente et ne devine jamais de données privées : mots de passe, codes PIN, emails, numéros privés, soldes d'autres membres, clés API, secrets, règles internes d'administration ou données de la base.
- Refuse poliment et clairement toute demande portant sur le compte d'un autre membre ou sur le fonctionnement interne du système.
- Les données sensibles d'autres utilisateurs ne sont jamais transmises dans le contexte de la conversation.

Sois concis (3 à 6 phrases), exprime les montants en FCFA et propose une action concrète.`;

interface ChatInput {
  messages: Array<{ role: "user" | "assistant"; content: string }>;
}

/** Limites anti-abus : taille des messages et débit court terme. */
const MAX_MESSAGE_LENGTH = 4000;
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

/** Longueur maximale conservée en base pour l'historique. */
const PERSIST_MAX_LENGTH = 8000;

/**
 * Limiteur de débit en mémoire (par membre connecté) : protection courte
 * durée en complément du quota strict persisté en base.
 */
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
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
    if (!context.userId) throw new Error("Connexion requise");
    if (!checkRateLimit(context.userId)) {
      throw new Error("Trop de questions envoyées. Patientez quelques minutes avant de réessayer.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Quota strict persisté en base : 10 questions maximum par membre,
    // comptées sur les messages « user » — impossible à contourner côté client.
    const { count } = await supabaseAdmin
      .from("ai_assistant_messages")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.userId)
      .eq("role", "user");
    const used = count ?? 0;
    if (used >= ASSISTANT_MAX_QUESTIONS) throw new Error(QUOTA_EXCEEDED_MESSAGE);

    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY missing");
    const gateway = createLovableAiGatewayProvider(key);
    const { text } = await generateText({
      model: gateway("google/gemini-3-flash-preview"),
      system: SYSTEM_PROMPT,
      messages: data.messages,
    });
    if (!text || !text.trim()) throw new Error("Réponse indisponible. Réessayez dans un instant.");

    const question = data.messages[data.messages.length - 1];
    const answer = text.trim().slice(0, PERSIST_MAX_LENGTH);
    const persistQuestion = question?.role === "user" ? question.content.trim().slice(0, PERSIST_MAX_LENGTH) : null;

    // Persistance de la question ET de la réponse (côté serveur uniquement) :
    // l'utilisateur retrouve toute sa conversation en revenant sur /assistant.
    const rows: Array<{ user_id: string; role: "user" | "assistant"; content: string }> = [];
    if (persistQuestion) rows.push({ user_id: context.userId, role: "user", content: persistQuestion });
    rows.push({ user_id: context.userId, role: "assistant", content: answer });
    const { error: persistError } = await supabaseAdmin.from("ai_assistant_messages").insert(rows);
    if (persistError) console.error("Assistant : persistance impossible", persistError.message);

    return { text: answer, remaining: remainingQuestions(used + 1) };
  });
