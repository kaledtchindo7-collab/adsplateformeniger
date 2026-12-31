import { Link, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import {
  LayoutDashboard,
  Wallet,
  Users,
  CreditCard,
  ArrowUpFromLine,
  GraduationCap,
  Ticket,
  Megaphone,
  KeyRound,
  Settings,
  ScrollText,
  ShieldCheck,
  Store,
  BadgeCheck,
  MessagesSquare,
  Mail,
  X,
  Menu,
  type LucideIcon,
} from "lucide-react";

type Item = { to: string; label: string; icon: LucideIcon; exact?: boolean };
type Group = { title: string; items: Item[] };

const groups: Group[] = [
  {
    title: "Pilotage",
    items: [
      { to: "/admin", label: "Tableau de bord", icon: LayoutDashboard, exact: true },
      { to: "/admin/treasury", label: "Trésorerie", icon: Wallet },
    ],
  },
  {
    title: "Validation & confiance",
    items: [
      { to: "/admin/validations", label: "Boutiques", icon: Store },
      { to: "/admin/verifications", label: "Documents & Badges", icon: BadgeCheck },
    ],
  },
  {
    title: "Gestion",
    items: [
      { to: "/admin/users", label: "Utilisateurs", icon: Users },
      { to: "/admin/payments", label: "Paiements", icon: CreditCard },
      { to: "/admin/withdrawals", label: "Retraits", icon: ArrowUpFromLine },
    ],
  },
  {
    title: "Contenu & marketing",
    items: [
      { to: "/admin/formations", label: "Formations", icon: GraduationCap },
      { to: "/admin/emails", label: "Aperçus Emails", icon: Mail },
      { to: "/admin/promo", label: "Codes Promo", icon: Ticket },
      { to: "/admin/broadcast", label: "Annonces", icon: Megaphone },
      { to: "/admin/messages", label: "Diffusion", icon: MessagesSquare },
    ],
  },
  {
    title: "Système",
    items: [
      { to: "/admin/tokens", label: "Tokens & Liens", icon: KeyRound },
      { to: "/admin/settings", label: "Paramètres", icon: Settings },
      { to: "/admin/audit", label: "Journal", icon: ScrollText },
    ],
  },
];

function NavContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <>
      <div className="flex items-center gap-3 border-b border-border/60 px-5 py-5">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground shadow">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-bold text-foreground">ADS Admin</div>
          <div className="text-[11px] text-muted-foreground">Centre de contrôle</div>
        </div>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {groups.map((group) => (
          <div key={group.title}>
            <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
              {group.title}
            </div>
            <div className="space-y-1">
              {group.items.map((it) => {
                const active = it.exact ? pathname === it.to : pathname.startsWith(it.to);
                const Icon = it.icon;
                return (
                  <Link
                    key={it.to}
                    to={it.to}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={`group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-all ${
                      active
                        ? "bg-primary font-semibold text-primary-foreground shadow"
                        : "text-foreground/75 hover:bg-accent hover:text-foreground"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-transform ${
                        active ? "" : "group-hover:scale-110"
                      }`}
                    />
                    <span className="truncate">{it.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-border/60 px-5 py-4 text-[11px] text-muted-foreground">
        Accès réservé aux administrateurs
      </div>
    </>
  );
}

/**
 * Navigation admin : sidebar statique sur ordinateur, tiroir latéral (bouton menu)
 * sur téléphone — l'espace admin reste 100 % utilisable sur 360 px.
 */
export function AdminSidebar() {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Barre supérieure mobile */}
      <div className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-background/95 backdrop-blur md:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ouvrir le menu admin"
          aria-expanded={open}
          className="grid h-10 w-10 place-items-center rounded-lg text-foreground transition hover:bg-accent active:scale-95"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-primary" />
          <span className="text-sm font-bold text-foreground">ADS Admin</span>
        </div>
        <div className="w-10" aria-hidden="true" />
      </div>

      {/* Tiroir mobile */}
      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-label="Menu admin">
          <button
            type="button"
            aria-label="Fermer le menu"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-border bg-card shadow-2xl">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fermer le menu"
              className="absolute right-3 top-4 z-10 grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
            <NavContent onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      {/* Sidebar ordinateur */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-border/60 bg-card/40 backdrop-blur md:flex">
        <NavContent />
      </aside>
    </>
  );
}
