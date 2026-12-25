import { Link, useRouterState } from "@tanstack/react-router";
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
  ClipboardCheck,
  type LucideIcon,
} from "lucide-react";

type Item = { to: string; label: string; icon: LucideIcon; exact?: boolean };
type Group = { title: string; items: Item[] };

const groups: Group[] = [
  {
    title: "Pilotage",
    items: [
      { to: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
      { to: "/admin/treasury", label: "Trésorerie", icon: Wallet },
    ],
  },
  {
    title: "Gestion",
    items: [
      { to: "/admin/validations", label: "Validations", icon: ClipboardCheck },
      { to: "/admin/users", label: "Utilisateurs", icon: Users },
      { to: "/admin/payments", label: "Paiements", icon: CreditCard },
      { to: "/admin/withdrawals", label: "Retraits", icon: ArrowUpFromLine },
    ],
  },
  {
    title: "Contenu & marketing",
    items: [
      { to: "/admin/formations", label: "Formations", icon: GraduationCap },
      { to: "/admin/promo", label: "Codes Promo", icon: Ticket },
      { to: "/admin/broadcast", label: "Annonces", icon: Megaphone },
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

export function AdminSidebar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-border/60 bg-card/40 backdrop-blur md:flex">
      <div className="flex items-center gap-3 border-b border-border/60 px-5 py-5">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-hero text-primary-foreground shadow">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-bold">ADS Admin</div>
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
                    aria-current={active ? "page" : undefined}
                    className={`group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-all ${
                      active
                        ? "bg-hero font-semibold text-primary-foreground shadow"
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
    </aside>
  );
       }