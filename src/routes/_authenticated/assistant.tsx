import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Bot, Send, Sparkles } from "lucide-react";
import { askAssistant } from "@/lib/ai-assistant.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/assistant")({ component: AssistantPage });

interface Msg { role: "user" | "assistant"; content: string }

const SUGGESTIONS = [
  "Comment fonctionne le parrainage ?",
  "Combien de frais pour un retrait ?",
  "Comment vendre un produit ?",
  "Quels sont les niveaux disponibles ?",
];

function AssistantPage() {
  const [messages, setMessages] = useState<Msg[]>([
    { role: "assistant", content: "Bonjour, je suis ADS Assistant. Comment puis-je vous aider aujourd'hui ?" },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, loading]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || loading) return;
    const next: Msg[] = [...messages, { role: "user", content: question }];
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      const res = await askAssistant({ data: { messages: next } });
      setMessages([...next, { role: "assistant", content: res.text }]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Erreur";
      toast.error(msg);
      setMessages([...next, { role: "assistant", content: "Désolé, une erreur est survenue. Réessayez dans un instant." }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col max-w-3xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between">
        <Link to="/dashboard" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Retour
        </Link>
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

      <div className="flex-1 mt-6 space-y-3 overflow-y-auto pb-4">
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
        <div ref={endRef} />
      </div>

      {messages.length <= 1 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button key={s} onClick={() => send(s)}
              className="rounded-full border border-border bg-card/60 px-3 py-1.5 text-xs hover:border-gold/60">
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
        <button type="submit" disabled={loading || !input.trim()}
          className="rounded-xl bg-gradient-to-r from-orange-500 to-orange-700 px-4 text-white disabled:opacity-50">
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
