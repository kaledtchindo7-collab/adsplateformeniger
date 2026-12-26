import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { BarChart3, TrendingUp } from "lucide-react";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/_authenticated/suivi")({
  component: SuiviPage,
});

interface Tx { amount: number; created_at: string; type: string; }

function SuiviPage() {
  const { user } = useAuth();
  const [txs, setTxs] = useState<Tx[]>([]);
  const [stats, setStats] = useState<{ total_earned: number; total_withdrawn: number; balance: number; total_sales: number } | null>(null);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from("wallet_transactions").select("amount,created_at,type").eq("user_id", user.id).order("created_at", { ascending: true }).limit(60),
      supabase.from("wallets").select("balance,total_earned,total_withdrawn").eq("user_id", user.id).maybeSingle(),
      supabase.from("user_stats").select("total_sales").eq("user_id", user.id).maybeSingle(),
    ]).then(([t, w, s]) => {
      setTxs((t.data ?? []) as Tx[]);
      const wd = w.data as { balance?: number; total_earned?: number; total_withdrawn?: number } | null;
      const sd = s.data as { total_sales?: number } | null;
      setStats({
        balance: Number(wd?.balance ?? 0),
        total_earned: Number(wd?.total_earned ?? 0),
        total_withdrawn: Number(wd?.total_withdrawn ?? 0),
        total_sales: sd?.total_sales ?? 0,
      });
    });
  }, [user]);

  // Cumul jour par jour
  const daily = new Map<string, number>();
  let cum = 0;
  for (const t of txs) {
    const d = t.created_at.slice(0, 10);
    cum += Number(t.amount);
    daily.set(d, cum);
  }
  const points = Array.from(daily.entries());
  const max = Math.max(1, ...points.map(([, v]) => v));
  const min = Math.min(0, ...points.map(([, v]) => v));
  const range = max - min || 1;
  const path = points
    .map(([, v], i) => `${(i / Math.max(1, points.length - 1)) * 100},${100 - ((v - min) / range) * 100}`)
    .join(" L ");

  return (
    <div className="min-h-screen bg-[#0A0F1E] text-white pb-24">
      <div className="px-4 pt-6 pb-8" style={{ background: "linear-gradient(135deg,#0A0F1E,#111827)" }}>
        <div className="flex items-center gap-3">
          <BackArrow />
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-600"><BarChart3 className="h-5 w-5" /></div>
          <div>
            <h1 className="font-display text-xl font-black">Mon suivi</h1>
            <p className="text-xs opacity-70">Évolution de mes gains</p>
          </div>
        </div>
      </div>

      <div className="px-4 -mt-2 space-y-4">
        {stats && (
          <div className="grid grid-cols-2 gap-3">
            <StatCard label="Solde" value={stats.balance} color="orange" />
            <StatCard label="Total gagné" value={stats.total_earned} color="emerald" />
            <StatCard label="Total retiré" value={stats.total_withdrawn} color="blue" />
            <StatCard label="Ventes" value={stats.total_sales} color="purple" isCount />
          </div>
        )}

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="h-4 w-4 text-emerald-400" />
            <div className="text-sm font-bold">Évolution du solde</div>
          </div>
          {points.length < 2 ? (
            <div className="text-center py-10 text-xs text-slate-500">Pas encore assez de données. Faites votre première transaction !</div>
          ) : (
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-40">
              <defs>
                <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F97316" stopOpacity="0.6" />
                  <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={`M ${path} L 100,100 L 0,100 Z`} fill="url(#g)" />
              <path d={`M ${path}`} fill="none" stroke="#F97316" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, color, isCount }: { label: string; value: number; color: string; isCount?: boolean }) {
  const map: Record<string, string> = {
    orange: "text-orange-400 border-orange-500/30 bg-orange-500/10",
    emerald: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
    blue: "text-blue-400 border-blue-500/30 bg-blue-500/10",
    purple: "text-chart-4 border-chart-4/30 bg-chart-4/10",
  };
  return (
    <div className={`rounded-2xl border p-3 ${map[color]}`}>
      <div className="text-[10px] font-bold uppercase tracking-widest opacity-80">{label}</div>
      <div className="mt-1 font-display text-lg font-black text-white">
        {value.toLocaleString("fr-FR")}{isCount ? "" : " F"}
      </div>
    </div>
  );
}
