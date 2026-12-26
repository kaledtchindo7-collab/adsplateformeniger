import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/_authenticated/admin/treasury")({
  component: TreasuryPage,
});

type Summary = {
  total_user_balances: number;
  total_deposits: number;
  total_withdrawals: number;
  pending_payments: number;
  pending_withdrawals: number;
  total_users: number;
};

const fmt = (n: number) => new Intl.NumberFormat("fr-FR").format(n || 0) + " FCFA";

function TreasuryPage() {
  const [s, setS] = useState<Summary | null>(null);

  useEffect(() => {
    (supabase.from("treasury_summary" as any).select("*").maybeSingle() as any).then(
      ({ data }: any) => setS(data)
    );
  }, []);

  const cards = s
    ? [
        { label: "Soldes utilisateurs", value: fmt(s.total_user_balances), color: "from-orange-500 to-red-500" },
        { label: "Dépôts totaux", value: fmt(s.total_deposits), color: "from-emerald-500 to-teal-500" },
        { label: "Retraits totaux", value: fmt(s.total_withdrawals), color: "from-red-500 to-rose-500" },
        { label: "Paiements en attente", value: String(s.pending_payments), color: "from-amber-500 to-orange-500" },
        { label: "Retraits en attente", value: String(s.pending_withdrawals), color: "from-blue-500 to-indigo-500" },
        { label: "Utilisateurs", value: String(s.total_users), color: "from-violet-500 to-fuchsia-500" },
      ]
    : [];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-1"><BackArrow fallback="/admin" /><h1 className="text-2xl font-bold">Trésorerie</h1></div>
      {!s ? (
        <p className="text-muted-foreground">Chargement…</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {cards.map((c) => (
            <div
              key={c.label}
              className={`rounded-xl p-5 bg-gradient-to-br ${c.color} text-white shadow-lg`}
            >
              <p className="text-sm opacity-90">{c.label}</p>
              <p className="mt-2 text-2xl font-bold">{c.value}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
