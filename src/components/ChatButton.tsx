import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, MessageCircle } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { openConversationWith } from "@/lib/chat";

/**
 * « Discuter avec le vendeur » / « Discuter » : ouvre (ou crée) la conversation
 * interne ADS avec un membre, avec un contexte optionnel (produit, boutique).
 *
 * - Invité non connecté : redirection vers la page de connexion.
 * - Un seul clic : spinner + désactivation pendant l'ouverture.
 * - Aucun numéro WhatsApp n'est exposé : la paire est créée côté base.
 */
export function ChatButton({
  otherUserId,
  productId,
  shopId,
  label = "Discuter avec le vendeur",
  variant = "full",
  compact = false,
  className = "",
  title,
}: {
  otherUserId: string | null | undefined;
  productId?: string | null;
  shopId?: string | null;
  label?: string;
  variant?: "full" | "icon";
  /** Version resserrée pour les en-têtes de carte (panier groupé par vendeur). */
  compact?: boolean;
  className?: string;
  title?: string;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function open() {
    if (busy || !otherUserId) return;
    if (!user) {
      navigate({ to: "/auth" });
      return;
    }
    setBusy(true);
    try {
      const id = await openConversationWith({ otherUserId, productId, shopId });
      if (id) navigate({ to: "/messages/$id", params: { id } });
    } finally {
      setBusy(false);
    }
  }

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={() => void open()}
        disabled={busy || !otherUserId}
        aria-label={label}
        title={title ?? label}
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-background text-success shadow-sm transition-colors hover:border-success/60 disabled:opacity-50 ${className}`}
      >
        {busy ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <MessageCircle className="h-5 w-5" />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void open()}
      disabled={busy || !otherUserId}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary font-bold text-primary-foreground transition hover:bg-primary/90 active:scale-95 disabled:opacity-50 ${
        compact ? "px-3 py-2 text-xs" : "px-4 py-2.5 text-sm"
      } ${className}`}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />}
      {label}
    </button>
  );
}
