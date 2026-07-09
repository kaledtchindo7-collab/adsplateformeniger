import { createServerFn } from "@tanstack/react-start";
import { generateText } from "ai";
import { createLovableAiGatewayProvider } from "./ai-gateway.server";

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

Sois concis (3-6 phrases max), utilise des emojis avec parcimonie, et propose une action concrète.`;

interface ChatInput { messages: Array<{ role: "user" | "assistant"; content: string }> }

export const askAssistant = createServerFn({ method: "POST" })
  .inputValidator((data: unknown): ChatInput => {
    const d = data as ChatInput;
    if (!d?.messages || !Array.isArray(d.messages)) throw new Error("messages required");
    return { messages: d.messages.slice(-12) };
  })
  .handler(async ({ data }) => {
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
