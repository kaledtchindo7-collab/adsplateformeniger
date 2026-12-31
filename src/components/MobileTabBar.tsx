import { Link, useRouterState } from "@tanstack/react-router";
import { Home, MessageCircle, Package, ShoppingCart, User } from "lucide-react";
import { useCart } from "@/lib/cart";
import { useUnreadMessages } from "@/hooks/use-unread-messages";

/** Pages membres où la barre d'onglets est visible. */
const MEMBER_PREFIXES = [
  "/dashboard",
  "/produits",
  "/formations",
  "/cours",
  "/ma-boutique",
  "/commandes-vendeur",
  "/livraison",
  "/suivi",
  "/parrainage",
  "/parametres",
  "/assistant",
  "/wallet",
  "/services",
  "/panier",
  "/carte",
  "/createurs",
  "/connect",
  "/verification",
  "/monetisation",
  "/email",
  "/store",
  "/messages",
];

/** Masquée dans l'espace admin et sur les pages d'argent (dépôt, retrait, transfert, paiement). */
const HIDDEN_PREFIXES = ["/admin", "/depot", "/retrait", "/transfert", "/activer"];

function useShowTabBar(): boolean {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (HIDDEN_PREFIXES.some((p) => pathname.startsWith(p))) return false;
  return MEMBER_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

/** Barre de navigation mobile : Accueil, Produits, Panier (compteur), Messages (badge), Compte. Onglet actif orange. */
export function MobileTabBar() {
  const visible = useShowTabBar();
  const { count } = useCart();
  const { unread } = useUnreadMessages();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (!visible) return null;

  const isActive = (to: string) =>
    to === "/dashboard"
      ? pathname === "/dashboard"
      : pathname === to || pathname.startsWith(to + "/");

  return (
    <>
      <nav
        aria-label="Navigation principale mobile"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="grid h-16 grid-cols-5">
          <TabLink to="/dashboard" label="Accueil" active={isActive("/dashboard")}>
            <Home className="h-5 w-5" />
          </TabLink>
          <TabLink to="/store" label="Produits" active={isActive("/store")}>
            <Package className="h-5 w-5" />
          </TabLink>
          <TabLink to="/panier" label="Panier" active={isActive("/panier")}>
            <span className="relative">
              <ShoppingCart className="h-5 w-5" />
              {count > 0 && (
                <span className="absolute -right-2.5 -top-2 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
                  {count > 9 ? "9+" : count}
                </span>
              )}
            </span>
          </TabLink>
          <TabLink to="/messages" label="Messages" active={isActive("/messages")}>
            <span className="relative">
              <MessageCircle className="h-5 w-5" />
              {unread > 0 && (
                <span className="absolute -right-2.5 -top-2 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </span>
          </TabLink>
          <TabLink to="/parametres" label="Compte" active={isActive("/parametres")}>
            <User className="h-5 w-5" />
          </TabLink>
        </div>
      </nav>
      {/* Réserve la hauteur de la barre pour ne pas masquer le bas de page */}
      <div className="h-16 md:hidden" aria-hidden="true" />
    </>
  );
}

function TabLink({
  to,
  label,
  active,
  children,
}: {
  to: string;
  label: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition ${
        active ? "text-primary" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {children}
      <span>{label}</span>
    </Link>
  );
}
