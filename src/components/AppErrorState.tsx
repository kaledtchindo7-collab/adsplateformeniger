import { Link, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { reportLovableError } from "@/lib/lovable-error-reporting";

/** Message d'erreur clair en français — affiché à la place d'une page blanche. */
export function AppErrorState({ error, reset }: { error?: Error; reset?: () => void }) {
  const router = useRouter();

  useEffect(() => {
    if (error) {
      console.error(error);
      reportLovableError(error, { boundary: "app_error_state" });
    }
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-border/60 bg-card/80 p-8 text-center shadow-elegant">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-orange-500/15 text-2xl text-orange-500">
          !
        </div>
        <h1 className="mt-4 font-display text-xl font-extrabold text-foreground">
          Un problème est survenu
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Cette page n'a pas pu s'afficher correctement. Réessayez, ou contactez le support si le
          problème continue.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset?.();
            }}
            className="rounded-lg bg-hero px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            Réessayer
          </button>
          <Link
            to="/"
            className="rounded-lg border border-input bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-accent"
          >
            Accueil
          </Link>
          <a
            href="https://wa.me/22787379715"
            target="_blank"
            rel="noreferrer"
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Support WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}

export function AppNotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-background px-4 py-12">
      <div className="max-w-md text-center">
        <h1 className="font-display text-6xl font-black text-foreground">404</h1>
        <h2 className="mt-3 text-lg font-semibold text-foreground">Page introuvable</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Cette page n'existe pas ou a été déplacée.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-lg bg-hero px-5 py-2.5 text-sm font-semibold text-primary-foreground"
        >
          Retour à l'accueil
        </Link>
      </div>
    </div>
  );
}

/** Écran de chargement (skeleton) générique. */
export function AppPending() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-10">
      <div className="h-8 w-1/2 animate-pulse rounded-lg bg-muted" />
      <div className="h-28 w-full animate-pulse rounded-2xl bg-muted" />
      <div className="grid grid-cols-3 gap-3">
        <div className="h-20 animate-pulse rounded-2xl bg-muted" />
        <div className="h-20 animate-pulse rounded-2xl bg-muted" />
        <div className="h-20 animate-pulse rounded-2xl bg-muted" />
      </div>
      <div className="h-40 w-full animate-pulse rounded-2xl bg-muted" />
    </div>
  );
}
