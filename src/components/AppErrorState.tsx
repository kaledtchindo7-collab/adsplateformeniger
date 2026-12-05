import { Link, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AlertTriangle, WifiOff, RefreshCw, Home, MessageCircle, SearchX, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { reportLovableError } from "@/lib/lovable-error-reporting";

const SUPPORT_WHATSAPP = "22787379715";
const SUPPORT_MESSAGE = "Bonjour, j'ai rencontré un problème sur l'application ADS.";

function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

/** Message d'erreur clair en français, affiché à la place d'une page blanche. */
export function AppErrorState({ error, reset }: { error?: Error; reset?: () => void }) {
  const router = useRouter();
  const online = useOnline();

  useEffect(() => {
    if (error) {
      console.error(error);
      reportLovableError(error, { boundary: "app_error_state" });
    }
  }, [error]);

  const Icon = online ? AlertTriangle : WifiOff;

  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-background px-4 py-12">
      <div role="alert" className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-lg">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-primary/10 text-primary">
          <Icon className="h-7 w-7" aria-hidden="true" />
        </div>
        <h1 className="mt-5 font-display text-xl font-extrabold text-foreground">
          {online ? "Un problème est survenu" : "Pas de connexion internet"}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {online
            ? "Cette page n'a pas pu s'afficher correctement. Réessayez, ou contactez le support si le problème continue."
            : "Vérifiez votre réseau, puis réessayez. Vos données ne sont pas perdues."}
        </p>

        {/* Détail technique visible uniquement en développement */}
        {import.meta.env.DEV && error?.message && (
          <pre className="mt-4 max-h-28 overflow-auto rounded-lg bg-muted p-3 text-left text-xs text-muted-foreground">
            {error.message}
          </pre>
        )}

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button
            onClick={() => {
              router.invalidate();
              reset?.();
            }}
          >
            <RefreshCw className="h-4 w-4" />
            Réessayer
          </Button>
          <Button variant="outline" asChild>
            <Link to="/">
              <Home className="h-4 w-4" />
              Accueil
            </Link>
          </Button>
        </div>

        <a
          href={`https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(SUPPORT_MESSAGE)}`}
          target="_blank"
          rel="noreferrer"
          className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
        >
          <MessageCircle className="h-4 w-4" />
          Contacter le support sur WhatsApp
        </a>
      </div>
    </div>
  );
}

export function AppNotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-background px-4 py-12">
      <div className="max-w-md text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-secondary text-muted-foreground">
          <SearchX className="h-7 w-7" aria-hidden="true" />
        </div>
        <p className="mt-5 font-display text-6xl font-black tracking-tight text-foreground">404</p>
        <h1 className="mt-3 text-lg font-semibold text-foreground">Page introuvable</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Cette page n'existe pas ou a été déplacée. Vérifiez le lien, ou revenez à l'accueil.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button variant="outline" onClick={() => window.history.back()}>
            <ArrowLeft className="h-4 w-4" />
            Retour
          </Button>
          <Button asChild>
            <Link to="/">
              <Home className="h-4 w-4" />
              Retour à l'accueil
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Écran de chargement (skeleton) générique. */
export function AppPending() {
  return (
    <div role="status" aria-busy="true" aria-label="Chargement" className="mx-auto w-full max-w-3xl space-y-4 px-4 py-10">
      <Skeleton className="h-8 w-1/2" />
      <Skeleton className="h-28 w-full rounded-2xl" />
      <div className="grid grid-cols-3 gap-3">
        <Skeleton className="h-20 rounded-2xl" />
        <Skeleton className="h-20 rounded-2xl" />
        <Skeleton className="h-20 rounded-2xl" />
      </div>
      <Skeleton className="h-40 w-full rounded-2xl" />
    </div>
  );
      }
