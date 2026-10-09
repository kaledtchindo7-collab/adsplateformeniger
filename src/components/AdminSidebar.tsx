import { Link, useRouterState } from "@tanstack/react-router";

const items = [
  { to: "/admin", label: "Dashboard", icon: "📊", exact: true },
  { to: "/admin/treasury", label: "Trésorerie", icon: "💰" },
  { to: "/admin/users", label: "Utilisateurs", icon: "👥" },
  { to: "/admin/payments", label: "Paiements", icon: "💳" },
  { to: "/admin/withdrawals", label: "Retraits", icon: "💸" },
  { to: "/admin/formations", label: "Formations", icon: "🎓" },
  { to: "/admin/promo", label: "Codes Promo", icon: "🎟️" },
  { to: "/admin/broadcast", label: "Annonces", icon: "📣" },
  { to: "/admin/tokens", label: "Tokens & Liens", icon: "🔑" },
  { to: "/admin/settings", label: "Paramètres", icon: "⚙️" },
  { to: "/admin/audit", label: "Journal", icon: "📜" },
];

export function AdminSidebar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <aside className="hidden md:flex w-56 shrink-0 flex-col border-r border-border/60 bg-card/40 backdrop-blur p-3 gap-1">
      <div className="px-3 py-3 text-xs uppercase tracking-widest text-muted-foreground font-semibold">
        Espace Admin
      </div>
      {items.map((it) => {
        const active = it.exact ? pathname === it.to : pathname.startsWith(it.to);
        return (
          <Link
            key={it.to}
            to={it.to}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition ${
              active
                ? "bg-hero text-primary-foreground font-semibold shadow"
                : "text-foreground/80 hover:bg-accent hover:text-foreground"
            }`}
          >
            <span>{it.icon}</span>
            <span>{it.label}</span>
          </Link>
        );
      })}
    </aside>
  );
}
