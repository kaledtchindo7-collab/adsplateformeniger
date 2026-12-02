import { Link } from "@tanstack/react-router";
import { Menu, X, Shield } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { NotificationsBell } from "@/components/NotificationsBell";
import adsLogo from "@/assets/ads-logo.jpg.asset.json";

const navItems = [
  { to: "/", label: "Accueil" },
  { to: "/store", label: "Boutiques" },
  { to: "/ma-boutique", label: "Ma Boutique" },
  { to: "/evenements", label: "Événements" },
];

export function Header() {
  const [open, setOpen] = useState(false);
  const { user, isAdmin, status } = useAuth();

  async function signOut() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <img
            src={adsLogo.url}
            alt="Logo ADS"
            className="h-9 w-9 rounded-xl object-cover shadow-elegant"
          />
          <div className="leading-tight">
            <div className="font-display text-base font-extrabold tracking-tight text-foreground">
              ADS
            </div>
            <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
              Apprendre · Gagner
            </div>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="rounded-lg px-4 py-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-foreground"
              activeProps={{ className: "bg-accent text-foreground" }}
              activeOptions={{ exact: true }}
            >
              {item.label}
            </Link>
          ))}
          {isAdmin && (
            <Link to="/admin"
              className="ml-2 inline-flex items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-sm font-semibold text-gold hover:bg-gold/20">
              <Shield className="h-4 w-4" /> Admin
            </Link>
          )}
          {user ? (
            <>
              <NotificationsBell />
              <Link to={status === "active" ? "/dashboard" : "/en-attente"}
                className="ml-2 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-accent">
                Mon compte
              </Link>
              <button onClick={signOut}
                className="ml-1 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:text-foreground">
                Déconnexion
              </button>
            </>
          ) : (
            <Link to="/auth"
              className="ml-3 inline-flex items-center justify-center rounded-lg bg-hero px-4 py-2 text-sm font-semibold text-primary-foreground shadow-elegant transition-transform hover:scale-[1.03]"
            >
              S'inscrire / Connexion
            </Link>
          )}
        </nav>

        <button
          aria-label="Menu"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border md:hidden"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-border bg-background md:hidden">
          <nav className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-3">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-foreground/85 hover:bg-accent"
                activeProps={{ className: "bg-accent" }}
                activeOptions={{ exact: true }}
              >
                {item.label}
              </Link>
            ))}
            {isAdmin && (
              <Link to="/admin" onClick={() => setOpen(false)}
                className="rounded-lg border border-gold/40 bg-gold/10 px-3 py-2.5 text-sm font-semibold text-gold">
                🛡️ Admin
              </Link>
            )}
            {user ? (
              <>
                <Link to={status === "active" ? "/dashboard" : "/en-attente"} onClick={() => setOpen(false)}
                  className="rounded-lg border border-border px-3 py-2.5 text-sm font-medium">
                  Mon compte
                </Link>
                <button onClick={() => { setOpen(false); signOut(); }}
                  className="rounded-lg px-3 py-2.5 text-sm text-left text-muted-foreground">
                  Déconnexion
                </button>
              </>
            ) : (
              <Link to="/auth" onClick={() => setOpen(false)}
                className="mt-1 inline-flex items-center justify-center rounded-lg bg-hero px-4 py-2.5 text-sm font-semibold text-primary-foreground">
                S'inscrire / Connexion
              </Link>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
