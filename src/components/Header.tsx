import { Link } from "@tanstack/react-router";
import { Menu, MessageCircle, ShoppingCart, X, Shield, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useUnreadMessages } from "@/hooks/use-unread-messages";
import { useCart } from "@/lib/cart";
import { supabase } from "@/integrations/supabase/client";
import { NotificationsBell } from "@/components/NotificationsBell";

const navItems = [
  { to: "/", label: "Accueil" },
  { to: "/store", label: "Boutiques" },
  { to: "/ma-boutique", label: "Ma Boutique" },
  { to: "/messages", label: "Messages" },
  { to: "/evenements", label: "Événements" },
];

/** Accès à la messagerie interne avec badge de non lus (desktop + menu mobile). */
function MessagesLink({ onNavigate }: { onNavigate?: () => void }) {
  const { unread } = useUnreadMessages();
  return (
    <Link
      to="/messages"
      onClick={onNavigate}
      className="relative grid h-10 w-10 place-items-center rounded-lg text-foreground/80 transition-colors hover:bg-accent hover:text-foreground"
      aria-label={unread > 0 ? `Messages, ${unread} non lus` : "Messages"}
      title="Messagerie interne ADS"
    >
      <MessageCircle className="h-5 w-5" />
      {unread > 0 && (
        <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}

/** Icône panier avec badge : SOMME des quantités choisies (9+ au-delà de 9). */
function CartLink({ onNavigate }: { onNavigate?: () => void }) {
  const { count } = useCart();
  return (
    <Link
      to="/panier"
      onClick={onNavigate}
      className="relative grid h-10 w-10 place-items-center rounded-lg text-foreground/80 transition-colors hover:bg-accent hover:text-foreground"
      aria-label={count > 0 ? `Panier, ${count} article${count > 1 ? "s" : ""}` : "Panier"}
      title="Mon panier"
    >
      <ShoppingCart className="h-5 w-5" />
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
          {count > 9 ? "9+" : count}
        </span>
      )}
    </Link>
  );
}

/** Badge discret du nombre d'articles pour le lien panier du menu mobile. */
function CartCountBadge() {
  const { count } = useCart();
  if (count <= 0) return null;
  return (
    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
      {count > 9 ? "9+" : count}
    </span>
  );
}

export function Header() {
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { user, isAdmin, status } = useAuth();

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await supabase.auth.signOut();
      window.location.href = "/";
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <header className="ads-surface sticky top-0 z-40 border-b border-border bg-background text-foreground">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <img src="/logo.png" alt="Logo ADS" className="h-9 w-9 rounded-md object-cover" />
          <div className="leading-tight">
            <div className="font-display text-base font-extrabold text-foreground">ADS Niger</div>
            <div className="text-[10px] font-medium uppercase text-muted-foreground">
              Commerce & créations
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
            <Link
              to="/admin"
              className="ml-2 inline-flex items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-sm font-semibold text-gold hover:bg-gold/20"
            >
              <Shield className="h-4 w-4" /> Admin
            </Link>
          )}
          <CartLink />
          {user && <MessagesLink />}
          {user ? (
            <>
              <NotificationsBell />
              <Link
                to={status === "active" ? "/dashboard" : "/activer"}
                className="ml-2 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-accent"
              >
                Mon compte
              </Link>
              <Button
                variant="ghost"
                disabled={signingOut}
                onClick={signOut}
                className="ml-1 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
              >
                {signingOut && <Loader2 className="animate-spin" />}Déconnexion
              </Button>
            </>
          ) : (
            <Link
              to="/auth"
              className="ml-3 inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Connexion
            </Link>
          )}
        </nav>

        <Button
          variant="outline"
          size="icon"
          aria-expanded={open}
          aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border md:hidden"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </Button>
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
              <Link
                to="/admin"
                onClick={() => setOpen(false)}
                className="rounded-lg border border-gold/40 bg-gold/10 px-3 py-2.5 text-sm font-semibold text-gold"
              >
                <Shield className="h-4 w-4" /> Admin
              </Link>
            )}
            <Link
              to="/panier"
              onClick={() => setOpen(false)}
              className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5 text-sm font-medium hover:bg-accent"
            >
              <span className="inline-flex items-center gap-2">
                <ShoppingCart className="h-4 w-4" /> Mon panier
              </span>
              <CartCountBadge />
            </Link>
            {user ? (
              <>
                <Link
                  to={status === "active" ? "/dashboard" : "/activer"}
                  onClick={() => setOpen(false)}
                  className="rounded-lg border border-border px-3 py-2.5 text-sm font-medium"
                >
                  Mon compte
                </Link>
                <Button
                  variant="ghost"
                  disabled={signingOut}
                  onClick={() => {
                    setOpen(false);
                    signOut();
                  }}
                  className="rounded-lg px-3 py-2.5 text-sm text-left text-muted-foreground"
                >
                  Déconnexion
                </Button>
              </>
            ) : (
              <Link
                to="/auth"
                onClick={() => setOpen(false)}
                className="mt-1 inline-flex items-center justify-center rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground"
              >
                Connexion
              </Link>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
