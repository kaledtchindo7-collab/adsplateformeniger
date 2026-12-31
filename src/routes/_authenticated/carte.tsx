import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { CreditCard, Wifi } from "lucide-react";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/_authenticated/carte")({
  component: CartePage,
});

function CartePage() {
  const { user } = useAuth();
  const [balance, setBalance] = useState<number>(0);
  const [profile, setProfile] = useState<{
    full_name: string | null;
    member_number: number | null;
  } | null>(null);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from("wallets").select("balance").eq("user_id", user.id).maybeSingle(),
      supabase.from("profiles").select("full_name,member_number").eq("id", user.id).maybeSingle(),
    ]).then(([w, p]) => {
      setBalance(Number((w.data as { balance?: number } | null)?.balance ?? 0));
      setProfile(p.data as { full_name: string | null; member_number: number | null } | null);
    });
  }, [user]);

  const cardNumber = user
    ? `4242 ${String(profile?.member_number ?? 0).padStart(4, "0")} ${user.id.slice(0, 4).toUpperCase()} ${user.id.slice(-4).toUpperCase()}`
    : "•••• •••• •••• ••••";
  const name = (profile?.full_name ?? user?.email?.split("@")[0] ?? "ADS MEMBER").toUpperCase();

  return (
    <div className="min-h-screen bg-[#0A0F1E] text-white pb-24">
      <div
        className="px-4 pt-6 pb-8"
        style={{ background: "linear-gradient(135deg,#0A0F1E,#111827)" }}
      >
        <div className="flex items-center gap-3">
          <BackArrow />
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-orange-500">
            <CreditCard className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-black">Ma carte virtuelle</h1>
            <p className="text-xs opacity-70">Rechargeable via votre wallet ADS</p>
          </div>
        </div>
      </div>

      <div className="px-4 -mt-2">
        <div
          className="relative rounded-3xl p-6 shadow-2xl overflow-hidden text-white"
          style={{ background: "linear-gradient(135deg,#F97316 0%,#7C2D12 100%)" }}
        >
          <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-white/10" />
          <div className="absolute -left-10 -bottom-10 h-32 w-32 rounded-full bg-white/10" />
          <div className="relative">
            <div className="flex items-center justify-between">
              <div className="font-display text-lg font-black tracking-widest">ADS CARD</div>
              <Wifi className="h-5 w-5 rotate-90 opacity-80" />
            </div>
            <div className="mt-8 font-mono text-lg tracking-widest">{cardNumber}</div>
            <div className="mt-6 flex items-end justify-between">
              <div>
                <div className="text-[9px] uppercase opacity-70">Titulaire</div>
                <div className="text-xs font-bold">{name}</div>
              </div>
              <div>
                <div className="text-[9px] uppercase opacity-70">Solde</div>
                <div className="text-lg font-black">{balance.toLocaleString("fr-FR")} F</div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <Link
            to="/depot"
            className="rounded-2xl bg-orange-500 text-white text-center py-3 font-bold text-sm"
          >
            Recharger
          </Link>
          <Link
            to="/wallet"
            className="rounded-2xl bg-slate-800 text-white text-center py-3 font-bold text-sm"
          >
            Historique
          </Link>
        </div>

        <div className="mt-6 rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2">
          <p className="text-xs font-bold text-slate-200">Paiements marchands externes ADS Pay</p>
          <p className="text-xs leading-relaxed text-slate-300">
            Votre carte virtuelle ADS est liée à votre wallet et fonctionne dès aujourd'hui pour
            tous vos achats internes : formations, produits numériques et services de la plateforme.
          </p>
          <p className="text-xs leading-relaxed text-slate-400">
            Le paiement chez les marchands partenaires externes (commission ADS Pay de 3 %) est en
            cours de déploiement : la date cible du 1er décembre est dépassée et l'activation dépend
            de la confirmation finale de SasPay. Aucune date de mise en service n'est confirmée pour
            le moment — votre solde reste utilisable et retirable à tout moment.
          </p>
        </div>
      </div>
    </div>
  );
}
