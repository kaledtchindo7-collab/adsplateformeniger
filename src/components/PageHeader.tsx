import { useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

/**
 * En-tête sobre commun à toutes les pages intérieures :
 * flèche de retour (←) à gauche, titre court, action unique à droite.
 */
export function PageHeader({
  title,
  action,
  fallback = "/dashboard",
}: {
  title: string;
  action?: ReactNode;
  fallback?: string;
}) {
  const router = useRouter();

  function goBack() {
    // S'il n'y a pas d'historique (lien direct), on retombe sur la page d'origine.
    if (router.history.length > 1) router.history.back();
    else router.history.push(fallback);
  }

  return (
    <header className="ads-page-header sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-1 px-2 sm:px-4">
        <button
          type="button"
          onClick={goBack}
          aria-label="Retour en arrière"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-foreground transition hover:bg-accent active:scale-95"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="min-w-0 flex-1 truncate font-display text-base font-bold text-foreground sm:text-lg">
          {title}
        </h1>
        {action && <div className="flex shrink-0 items-center gap-1">{action}</div>}
      </div>
    </header>
  );
}
