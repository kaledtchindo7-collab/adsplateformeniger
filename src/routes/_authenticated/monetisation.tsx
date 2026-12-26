import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Coins, Users, TrendingUp } from "lucide-react";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/_authenticated/monetisation")({
  component: MonetisationPage,
});

function MonetisationPage() {
  const { user } = useAuth();
  const [data, setData] = useState<{
    total_earned: number; referrals: number; commissions: number; ref_code: string | null;
  } | null>(null);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from("wallets").select("total_earned").eq("user_id", user.id).maybeSingle(),
      supabase.from("user_stats").select("active_referrals").eq("user_id", user.id).maybeSingle(),
      supabase.from("wallet_transactions").select("amount", { count: "exact" }).eq("user_id", user.id).eq("type", "commission"),
      supabase.from("profiles").select("referral_code").eq("id", user.id).maybeSingle(),
    ]).then(([w, s, c, p]) => {
      const wd = w.data as { total_earned?: number } | null;
      const sd = s.data as { active_referrals?: number } | null;
      const commissions = (c.data ?? []).reduce((sum: number, r: { amount: number }) => sum + Number(r.amount), 0);
      setData({
        total_earned: Number(wd?.total_earned ?? 0),
        referrals: sd?.active_referrals ?? 0,
        commissions,
        ref_code: (p.data as { referral_code?: string } | null)?.referral_code ?? null,
      });
    });
  }, [user]);

  const refLink = typeof window !== "undefined" && data?.ref_code ? `${window.location.origin}/auth?ref=${data.ref_code}` : "";

  return (
    <div className="min-h-screen bg-[#0A0F1E] text-white pb-24">
      <div className="px-4 pt-6 pb-8" style={{ background: "linear-gradient(135deg,#0A0F1E,#111827)" }}>
        <div className="flex items-center gap-3">
          <BackArrow />
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-yellow-500 text-slate-900"><Coins className="h-5 w-5" /></div>
          <div>
            <h1 className="font-display text-xl font-black">Monétisation</h1>
            <p className="text-xs opacity-70">Vos revenus passifs & commissions</p>
          </div>
        </div>
      </div>

      <div className="px-4 -mt-2 space-y-4">
        {data && (
          <>
            <div className="rounded-2xl bg-gradient-to-br from-yellow-400 to-orange-600 text-white p-5 shadow-2xl">
              <div className="text-[10px] font-bold uppercase tracking-widest opacity-80">Total gagné</div>
              <div className="font-display text-3xl font-black mt-1">{data.total_earned.toLocaleString("fr-FR")} F</div>
              <div className="text-xs opacity-90 mt-1">depuis le début</div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <Users className="h-5 w-5 text-blue-400" />
                <div className="mt-2 font-display text-xl font-black">{data.referrals}</div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Filleuls</div>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <TrendingUp className="h-5 w-5 text-emerald-400" />
                <div className="mt-2 font-display text-xl font-black">{data.commissions.toLocaleString("fr-FR")}</div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Commissions F</div>
              </div>
            </div>

            {refLink && (
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Mon lien de parrainage</div>
                <div className="font-mono text-xs break-all text-orange-400">{refLink}</div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    onClick={() => navigator.clipboard.writeText(refLink)}
                    className="rounded-lg bg-slate-800 py-2 text-xs font-bold"
                  >Copier</button>
                  <Link to="/parrainage" className="rounded-lg bg-orange-500 text-center py-2 text-xs font-bold">Détails</Link>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
