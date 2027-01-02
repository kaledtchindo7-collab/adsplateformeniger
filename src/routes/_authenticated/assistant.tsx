import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Bot, Loader2, MessageCircle, Send, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { askAssistant } from "@/lib/ai-assistant.functions";
import {
  ASSISTANT_MAX_QUESTIONS,
  ASSISTANT_SUPPORT_PHONE,
  ASSISTANT_SUPPORT_URL,
  quotaMessage,
  remainingQuestions,
} from "@/lib/ai-assistant-quotas";
import { BackArrow } from "@/components/BackArrow";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/assistant")({ component: AssistantPage });

interface Msg { role: "user" | "assistant"; content: string }
interface HistoryRow { role: "user" | "assistant"; content: string }

const SUGGESTIONS = [
  "Comment fonctionne le parrainage ?",
  "Combien de frais pour un retrait ?",
  "Comment vendre un produit ?",
  "Quels sont les niveaux disponibles ?",
];

function AssistantPage() {
  const [messages, setMessages] = useState<Msg[] | null>(null);
  const [used, setUsed] = useState(0);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const remaining = remainingQuestions(used);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, loading]);

  // Historique persisté en base + compteur de questions déjà posées.
  useEffect(() => {
    let active = true;
    (async () => {
      const [history, counted] = await Promise.all([
        supabase
          .from("ai_assistant_messages")
          .select("role,content")
          .order("created_at", { ascending: true })
          .limit(200),
        supabase
          .from("ai_assistant_messages")
          .select("id", { count: "exact", head: true })
          .eq("role", "user"),
      ]);
      if (!active) return;
      const rows = (history.data ?? []) as HistoryRow[];
      setMessages(
        rows.length
          ? rows
          : [{ role: "assistant", content: "Bonjour, je suis ADS Assistant. Comment puis-je vous aider aujourd'hui ?" }],
      );
      setUsed(counted.count ?? 0);
    })();
    return () => { active = false; };
  }, []);

  async function send(text: string) {
    const question = text.trim();
    if (!question || loading || blocked || messages === null) return;
    if (remaining <= 0) {
      setBlocked(true);
      return;
    }
    const next: Msg[] = [...messages, { role: "user", content: question }];
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      const res = await askAssistant({ data: { messages: next } });
      setMessages([...next, { role: "assistant", content: res.text }]);
      setUsed((u) => u + 1);
      if (typeof res.remaining === "number") setUsed(ASSISTANT_MAX_QUESTIONS - res.remaining);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Erreur";
      if (msg.includes("10 questions")) setBlocked(true);
      toast.error(msg);
      setMessages([...next, { role: "assistant", content: "Désolé, une erreur est survenue. Réessayez dans un instant." }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col max-w-3xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between">
        <BackArrow fallback="/dashboard" />
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-gold">
          <Sparkles className="h-3.5 w-3.5" /> IA en ligne
        </div>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-orange-500 to-orange-700 grid place-items-center shadow-elegant"><Bot className="h-6 w-6 text-white" /></div>
        <div>
          <h1 className="font-display text-2xl font-extrabold">ADS Assistant</h1>
          <div className="text-xs text-muted-foreground">Votre guide intelligent 24/7</div>
        </div>
      </div>

      <p
        aria-live="polite"
        className={`mt-3 inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${
          blocked
            ? "border-destructive/50 bg-destructive/10 text-destructive"
            : "border-success/40 bg-success/10 text-success"
        }`}
      >
        <Sparkles className="h-3 w-3" />
        {quotaMessage(blocked ? 0 : remaining)}
      </p>

      <div className="flex-1 mt-4 space-y-3 overflow-y-auto pb-4">
        {messages === null ? (
          <div className="grid place-items-center py-10" role="status" aria-label="Chargement de la conversation">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm whitespace-pre-line ${
                  m.role === "user"
                    ? "bg-gradient-to-br from-orange-500 to-orange-700 text-white rounded-tr-sm"
                    : "bg-card border border-border rounded-tl-sm"
                }`}>
                  {m.content}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-tl-sm bg-card border border-border px-4 py-3 text-sm">
                  <span className="inline-flex gap-1">
                    <span className="h-2 w-2 rounded-full bg-orange-500 animate-bounce" />
                    <span className="h-2 w-2 rounded-full bg-orange-500 animate-bounce" style={{ animationDelay: "0.15s" }} />
                    <span className="h-2 w-2 rounded-full bg-orange-500 animate-bounce" style={{ animationDelay: "0.3s" }} />
                  </span>
                </div>
              </div>
            )}
          </>
        )}
        <div ref={endRef} />
      </div>

      {blocked ? (
        <div className="sticky bottom-4 rounded-2xl border border-border bg-card p-4 shadow-elegant" role="alert">
          <p className="text-sm font-semibold text-foreground">
            Vous avez utilisé vos {ASSISTANT_MAX_QUESTIONS} questions.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Contactez le support ADS sur WhatsApp : {ASSISTANT_SUPPORT_PHONE}.
          </p>
          <a
            href={ASSISTANT_SUPPORT_URL}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-2 rounded-lg bg-success px-4 py-2.5 text-sm font-semibold text-success-foreground transition hover:bg-success/90 active:scale-95"
          >
            <MessageCircle className="h-4 w-4" /> Écrire au support ADS
          </a>
        </div>
      ) : (
        <>
          {messages !== null && messages.length <= 1 && (
            <div className="mb-3 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => send(s)} disabled={loading}
                  className="rounded-full border border-border bg-card/60 px-3 py-1.5 text-xs hover:border-gold/60 disabled:opacity-50">
                  {s}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={(e) => { e.preventDefault(); send(input); }}
            className="sticky bottom-4 flex gap-2 rounded-2xl border border-border bg-card p-2 shadow-elegant">
            <input value={input} onChange={(e) => setInput(e.target.value)} disabled={loading}
              placeholder="Posez votre question…"
              className="flex-1 bg-transparent px-3 py-2 text-sm outline-none" autoFocus />
            <button type="submit" disabled={loading || !input.trim()} aria-label="Envoyer la question"
              className="rounded-xl bg-gradient-to-r from-orange-500 to-orange-700 px-4 text-white transition active:scale-95 disabled:opacity-50">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </form>
        </>
      )}
    </div>
  );
}
