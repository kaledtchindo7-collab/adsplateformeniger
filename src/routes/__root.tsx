import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  HeadContent,
  Scripts,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

import appCss from "../styles.css?url";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { FloatingActions } from "@/components/FloatingActions";
import { ProductTicker } from "@/components/ProductTicker";
import { MobileTabBar } from "@/components/MobileTabBar";
import { CartProvider } from "@/lib/cart";
import { SplashScreen } from "@/components/motion/SplashScreen";
import { Toaster } from "@/components/ui/sonner";
import { AppErrorState, AppNotFound } from "@/components/AppErrorState";

function NotFoundComponent() {
  return <AppNotFound />;
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  return <AppErrorState error={error as Error} reset={reset} />;
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#0A0F1E" },
      { title: "ADS Niger" },
      { name: "description", content: "Boutiques, commerce et créations numériques sur ADS Niger." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/icon-512.png" },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      {
        rel: "preconnect",
        href: "https://fonts.googleapis.com",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

/**
 * Flèche de retour globale : garantit un ← sur chaque page intérieure
 * (formulaires, produits, boutiques, admin…), même celles qui n'ont pas encore
 * l'en-tête PageHeader. Sur les pages déjà équipées, elle se masque via
 * `body:has(.ads-page-header)` (voir styles.css).
 */
function AutoBackArrow() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const router = useRouter();
  const hidden =
    pathname === "/" ||
    pathname === "/dashboard" ||
    pathname === "/admin" ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/reset-password") ||
    pathname.startsWith("/mcp") ||
    pathname.startsWith("/api/");
  if (hidden) return null;
  return (
    <button
      type="button"
      aria-label="Retour en arrière"
      onClick={() => {
        if (router.history.length > 1) router.history.back();
        else router.history.push("/");
      }}
      className="ads-auto-back fixed left-3 z-30 grid h-10 w-10 place-items-center rounded-full border border-border bg-card/85 text-foreground shadow backdrop-blur transition active:scale-95"
      style={{ top: "calc(env(safe-area-inset-top, 0px) + 72px)" }}
    >
      <ArrowLeft className="h-5 w-5" />
    </button>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <CartProvider>
        <SplashScreen />
        <div className="flex min-h-screen flex-col">
          <Header />
          <ProductTicker />
          <main className="flex-1">
            <Outlet />
          </main>
          <Footer />
          <FloatingActions />
          <MobileTabBar />
          <AutoBackArrow />
          <Toaster />
        </div>
      </CartProvider>
    </QueryClientProvider>
  );
}
