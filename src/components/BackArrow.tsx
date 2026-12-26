import { useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

/**
 * Flèche de retour (←) seule, à insérer en haut à gauche de n'importe quel
 * en-tête de page intérieure (admin ou membre). En l'absence d'historique
 * (lien direct, partage), elle retombe sur `fallback`.
 */
export function BackArrow({
  fallback = "/dashboard",
  className = "",
}: {
  fallback?: string;
  className?: string;
}) {
  const router = useRouter();

  function goBack() {
    if (router.history.length > 1) router.history.back();
    else router.history.push(fallback);
  }

  return (
    <button
      type="button"
      onClick={goBack}
      aria-label="Retour en arrière"
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg text-foreground transition hover:bg-accent active:scale-95 ${className}`}
    >
      <ArrowLeft className="h-5 w-5" />
    </button>
  );
}
