import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { type ReactNode } from "react";

import appCss from "../styles.css?url";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { FloatingActions } from "@/components/FloatingActions";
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
      { name: "theme-color", content: "#0c1430" },
      { title: "ADS — Apprendre · Entreprendre · Gagner · Réussir" },
      {
        name: "description",
        content:
          "Transformez votre téléphone en source de revenus. Vendez, parrainez, apprenez, transférez sur la plateforme ADS. +50 000 utilisateurs, +250M FCFA gagnés.",
      },
      { name: "author", content: "ADS Platform" },
      { property: "og:type", content: "website" },
      { property: "og:title", content: "ADS — Apprendre · Entreprendre · Gagner · Réussir" },
      {
        property: "og:description",
        content: "Transformez votre téléphone en source de revenus. Vendez, parrainez, apprenez, transférez sur la plateforme ADS. +50 000 utilisateurs, +250M FCFA gagnés.",
      },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "ADS — Apprendre · Entreprendre · Gagner · Réussir" },
      { name: "description", content: "Transformez votre téléphone en source de revenus. Vendez, parrainez, apprenez, transférez sur la plateforme ADS. +50 000 utilisateurs, +250M FCFA gagnés." },
      { property: "og:description", content: "Transformez votre téléphone en source de revenus. Vendez, parrainez, apprenez, transférez sur la plateforme ADS. +50 000 utilisateurs, +250M FCFA gagnés." },
      { name: "twitter:description", content: "Transformez votre téléphone en source de revenus. Vendez, parrainez, apprenez, transférez sur la plateforme ADS. +50 000 utilisateurs, +250M FCFA gagnés." },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/bPgtAPbCc5UoYXrmD0CRqR2l9c42/social-images/social-1783594360393-1000174622.webp" },
      { name: "twitter:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/bPgtAPbCc5UoYXrmD0CRqR2l9c42/social-images/social-1783594360393-1000174622.webp" },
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

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <SplashScreen />
      <div className="flex min-h-screen flex-col">
        <Header />
        <main className="flex-1">
          <Outlet />
        </main>
        <Footer />
        <FloatingActions />
        <Toaster />
      </div>
    </QueryClientProvider>
  );
}
