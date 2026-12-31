import { useState } from "react";
import { Loader2, X } from "lucide-react";

/**
 * Modale intégrée de refus / motif — remplace prompt() dans les pages admin.
 * Un seul CTA, motif obligatoire, bouton désactivé pendant l'envoi
 * (anti double-clic) et compteur de caractères.
 */
export function ReasonDialog({
  open,
  title,
  description,
  placeholder = "Motif visible par l'utilisateur",
  busy,
  max = 400,
  confirmLabel = "Confirmer",
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description?: string;
  placeholder?: string;
  busy: boolean;
  max?: number;
  confirmLabel?: string;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");

  if (!open) return null;

  const trimmed = reason.trim();

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-border bg-card p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold">{title}</h3>
            {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
          </div>
          <button
            type="button"
            onClick={() => {
              if (!busy) onClose();
            }}
            aria-label="Fermer"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <label
          htmlFor="reason-dialog-input"
          className="mt-4 block text-xs font-semibold text-foreground"
        >
          Motif (visible par l'utilisateur)
        </label>
        <textarea
          id="reason-dialog-input"
          value={reason}
          onChange={(e) => setReason(e.target.value.slice(0, max))}
          rows={3}
          placeholder={placeholder}
          className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
        />
        <div className="mt-1 text-right text-[10px] text-muted-foreground">
          {reason.length}/{max}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              if (!busy) onClose();
            }}
            disabled={busy}
            className="rounded-lg border border-border px-4 py-2.5 text-sm font-semibold hover:bg-accent disabled:opacity-50"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={() => {
              if (!busy && trimmed.length >= 3) onConfirm(trimmed);
            }}
            disabled={busy || trimmed.length < 3}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-destructive px-4 py-2.5 text-sm font-bold text-white hover:bg-destructive/90 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
