import { Users, Wallet, TrendingUp } from "lucide-react";

const stats = [
  { icon: Users, value: "+50 000", label: "utilisateurs actifs" },
  { icon: Wallet, value: "+250 M", label: "FCFA déjà gagnés" },
  { icon: TrendingUp, value: "4", label: "boutiques partenaires" },
];

export function StatsBar() {
  return (
    <section className="border-b border-border bg-gold-gradient">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:grid-cols-3 sm:px-6">
        {stats.map((s) => (
          <div key={s.label} className="flex items-center gap-4">
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-primary text-gold">
              <s.icon className="h-6 w-6" />
            </div>
            <div>
              <div className="font-display text-2xl font-extrabold text-primary">{s.value}</div>
              <div className="text-xs font-semibold uppercase tracking-wider text-primary/80">
                {s.label}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
