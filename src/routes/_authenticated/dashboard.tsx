import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Eye, EyeOff, X, LogOut, RefreshCw, Wallet, Check, Clock, TrendingUp,
  GraduationCap, PlayCircle, Store, Wallet as WalletIcon, CreditCard, ArrowDownCircle,
  BarChart3, Truck, Wrench, Coins, Users, Link as LinkIcon, Mail, Home, User,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { BroadcastBanner } from "@/components/BroadcastBanner";
import { StaggerGrid } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Plus, Settings } from "lucide-react";
import { NotificationsBell } from "@/components/NotificationsBell";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

interface DashData {
  balance: number;
  total_earned: number;
  active_referrals: number;
  total_sales: number;
  member_number: number | null;
  referral_code: string | null;
  full_name: string | null;
  level: string;
  validated: number;
  pending: number;
}

function firstName(full?: string | null, email?: string | null) {
  if (full && full.trim()) return full.trim().split(/\s+/)[0];
  if (email) return email.split("@")[0];
  return "membre";
}

function Dashboard() {
  const { user, status, loading } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<DashData | null>(null);
  const [masked, setMasked] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("ads_mask_balance") === "1";
  });
  const [showQr, setShowQr] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const prevBalance = useRef<number | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setRefreshing(true);
    const [{ data: w }, { data: prof }, { data: stats }, { count: validated }, { count: pending }] = await Promise.all([
      supabase.from("wallets").select("balance,total_earned").eq("user_id", user.id).maybeSingle(),
      supabase.from("profiles").select("full_name,referral_code,member_number").eq("id", user.id).maybeSingle(),
      supabase.from("user_stats").select("active_referrals,total_sales,level").eq("user_id", user.id).maybeSingle(),
      supabase.from("payment_requests").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "approved"),
      supabase.from("payment_requests").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "pending"),
    ]);
    const p = prof as { full_name?: string; referral_code?: string; member_number?: number } | null;
    const s = stats as { active_referrals?: number; total_sales?: number; level?: string } | null;
    const bal = Number(w?.balance ?? 0);
    prevBalance.current = bal;
    setData({
      balance: bal,
      total_earned: Number(w?.total_earned ?? 0),
      active_referrals: s?.active_referrals ?? 0,
      total_sales: s?.total_sales ?? 0,
      member_number: p?.member_number ?? null,
      referral_code: p?.referral_code ?? null,
      full_name: p?.full_name ?? null,
      level: s?.level ?? "Débutant",
      validated: validated ?? 0,
      pending: pending ?? 0,
    });
    setTimeout(() => setRefreshing(false), 400);
  }, [user]);

  useEffect(() => {
    if (loading) return;
    if (status && status !== "active") {
      navigate({ to: "/en-attente" });
      return;
    }
    load();
    if (!user) return;
    const ch = supabase
      .channel(`wallet-${user.id}`)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "wallets", filter: `user_id=eq.${user.id}` },
        () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [status, loading, navigate, load, user]);

  function toggleMask() {
    const next = !masked;
    setMasked(next);
    if (typeof window !== "undefined") localStorage.setItem("ads_mask_balance", next ? "1" : "0");
  }

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/" });
  }

  if (loading || !user || !data) {
    return (
      <div className="min-h-screen bg-slate-950 px-4 pt-6 space-y-4">
        <div className="h-16 animate-pulse rounded-2xl bg-slate-800" />
        <div className="h-40 animate-pulse rounded-3xl bg-slate-800" />
        <div className="grid grid-cols-3 gap-3">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-800" />
          <div className="h-24 animate-pulse rounded-2xl bg-slate-800" />
          <div className="h-24 animate-pulse rounded-2xl bg-slate-800" />
        </div>
        <div className="grid grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-800" />
          ))}
        </div>
        <p className="pt-2 text-center text-xs text-slate-500">Chargement de votre tableau de bord…</p>
      </div>
    );
  }

  const prenom = firstName(data.full_name, user.email);
  const fmt = (n: number) => `${n.toLocaleString("fr-FR")} FCFA`;
  const hide = (v: string) => (masked ? "•••••• FCFA" : v);
  const memberId = `ADS-${String(data.member_number ?? 0).padStart(5, "0")}`;
  const refLink = typeof window !== "undefined" && data.referral_code
    ? `${window.location.origin}/auth?ref=${data.referral_code}`
    : "";

  return (
    <div className="min-h-screen bg-slate-950 pb-24">
      {/* HEADER dégradé */}
      <div
        className="px-4 pt-6 pb-8 text-white"
        style={{ background: "linear-gradient(135deg, #1E1B4B 0%, #312E81 50%, #4C1D95 100%)" }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-orange-400 to-orange-600 shadow-lg">
              <span className="font-display text-lg font-black">A</span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold tracking-widest text-yellow-300">BIENVENUE</div>
              <div className="truncate font-display text-base font-extrabold uppercase">{prenom}</div>
              <div className="truncate text-[11px] opacity-70">{user.email}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <NotificationsBell />
            <button onClick={signOut} aria-label="Déconnexion" className="grid h-9 w-9 place-items-center rounded-full bg-white/10 hover:bg-white/20 transition">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* CONTENU */}
      <div className="px-4 -mt-6 space-y-4">
        <BroadcastBanner />
        <div className="grid gap-2 sm:grid-cols-2"><Button asChild className="h-12 bg-gold text-gold-foreground hover:bg-gold/90"><Link to="/produits"><Plus />Publier un autre produit</Link></Button><Button asChild variant="secondary" className="h-12"><Link to="/parametres"><Settings />Paramètres et notifications</Link></Button></div>

        {/* CARTE WALLET */}
        <div className="rounded-3xl bg-white p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-orange-500 text-white">
                <Wallet className="h-4 w-4" />
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  SOLDE WALLET ADS
                </div>
                <div className="text-[11px] text-slate-400">Disponible</div>
              </div>
            </div>
            <button
              onClick={load}
              aria-label="Rafraîchir"
              className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            </button>
          </div>

          <div className="mt-4 flex items-center justify-center gap-3">
            <div className="font-display text-3xl font-black text-slate-900 tabular-nums">
              {hide(fmt(data.balance))}
            </div>
            <button onClick={toggleMask} className="text-slate-400 hover:text-slate-700">
              {masked ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
            </button>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
            <div className="flex items-center gap-2 text-xs">
              <span className={`h-2 w-2 rounded-full ${status === "active" ? "bg-emerald-500" : "bg-yellow-400"} animate-pulse`} />
              <span className="font-semibold text-slate-600">
                {status === "active" ? "Compte actif" : "En attente"}
              </span>
            </div>
            {refLink && (
              <button onClick={() => setShowQr(true)} className="rounded-lg bg-white p-1 border border-slate-200 hover:scale-105 transition">
                <QRCodeSVG value={refLink} size={40} level="M" />
              </button>
            )}
          </div>
        </div>

        {/* BLOC 3 STATS */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl bg-white p-3 shadow">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-100 text-emerald-600">
              <Check className="h-4 w-4" />
            </div>
            <div className="mt-2 font-display text-xl font-black text-slate-900">{data.validated}</div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">VALIDÉS</div>
          </div>
          <div className="rounded-2xl bg-white p-3 shadow">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-yellow-100 text-yellow-600">
              <Clock className="h-4 w-4" />
            </div>
            <div className="mt-2 font-display text-xl font-black text-slate-900">{data.pending}</div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">EN ATTENTE</div>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-orange-400 to-orange-600 p-3 shadow text-white">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-white/20">
              <TrendingUp className="h-4 w-4" />
            </div>
            <div className="mt-2 font-display text-xl font-black">{data.validated + data.pending}</div>
            <div className="text-[10px] font-bold uppercase tracking-wider opacity-90">TOTAL</div>
          </div>
        </div>

        {/* Actions rapides (dépôt / retrait / transfert) */}
        <div className="grid grid-cols-3 gap-3">
          <Link to="/depot" className="rounded-2xl bg-gradient-to-br from-orange-500 to-orange-700 text-white px-3 py-3 text-xs font-bold text-center shadow-lg">
            💰 Déposer
          </Link>
          <Link to="/retrait" className="rounded-2xl bg-slate-800 text-white px-3 py-3 text-xs font-bold text-center shadow-lg">
            💸 Retirer
          </Link>
          <Link to="/transfert" className="rounded-2xl bg-slate-800 text-white px-3 py-3 text-xs font-bold text-center shadow-lg">
            🔄 Transférer
          </Link>
        </div>

        {/* MES SERVICES */}
        <div>
          <div className="flex items-center gap-2 mt-2 mb-3">
            <span className="h-4 w-1 rounded-full bg-orange-500" />
            <h2 className="font-display text-sm font-black text-white uppercase tracking-wider">
              Mes services {prenom}
            </h2>
          </div>
          <StaggerGrid className="grid grid-cols-4 gap-3">
            {[
              <Service key="formations" to="/formations" icon={<GraduationCap className="h-5 w-5" />} bg="bg-blue-500" label="Formations" />,
              <Service key="cours" to="/formations" icon={<PlayCircle className="h-5 w-5" />} bg="bg-sky-500" label="Cours en ligne" />,
              <Service key="store" to="/store" icon={<Store className="h-5 w-5" />} bg="bg-orange-500" label="Store" />,
              <Service key="wallet" to="/wallet" icon={<WalletIcon className="h-5 w-5" />} bg="bg-blue-600" label="Wallet" />,
              <Service key="carte" to="/carte" icon={<CreditCard className="h-5 w-5" />} bg="bg-orange-500" label="Ma carte" />,
              <Service key="depot" to="/depot" icon={<ArrowDownCircle className="h-5 w-5" />} bg="bg-emerald-500" label="Dépôt" />,
              <Service key="suivi" to="/suivi" icon={<BarChart3 className="h-5 w-5" />} bg="bg-indigo-700" label="Suivi" />,
              <Service key="livraison" to="/livraison" icon={<Truck className="h-5 w-5" />} bg="bg-emerald-600" label="Livraison" />,
              <Service key="services" to="/services" icon={<Wrench className="h-5 w-5" />} bg="bg-orange-600" label="Services" />,
              <Service key="monet" to="/monetisation" icon={<Coins className="h-5 w-5" />} bg="bg-yellow-500" label="Monétisation" />,
              <Service key="createurs" to="/createurs" icon={<Users className="h-5 w-5" />} bg="bg-purple-600" label="Créateurs" />,
              <Service key="connect" to="/connect" icon={<LinkIcon className="h-5 w-5" />} bg="bg-emerald-500" label="Connect" />,
              <Service key="email" to="/email" icon={<Mail className="h-5 w-5" />} bg="bg-red-500" label="Email" />,
            ]}
          </StaggerGrid>
        </div>

        {/* Stats rapides */}
        <div>
          <div className="flex items-center gap-2 mt-2 mb-3">
            <span className="h-4 w-1 rounded-full bg-emerald-500" />
            <h2 className="font-display text-sm font-black text-white uppercase tracking-wider">
              Statistiques rapides
            </h2>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <MiniStat label="VENTES" value={data.total_sales} tint="orange" />
            <MiniStat label="FILLEULS" value={data.active_referrals} tint="blue" />
            <MiniStat label="NIVEAU" value={data.level} tint="purple" small />
          </div>
        </div>

        <div className="text-center text-[11px] text-slate-500 pt-2">
          <span className="font-mono">{memberId}</span> · Total gagné{" "}
          <span className="font-bold text-emerald-400">{hide(fmt(data.total_earned))}</span>
        </div>
      </div>

      {/* BOTTOM NAV */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-slate-900/95 backdrop-blur border-t border-slate-800">
        <div className="grid grid-cols-5 max-w-md mx-auto">
          <NavItem to="/dashboard" icon={<Home className="h-5 w-5" />} label="Accueil" active />
          <NavItem to="/formations" icon={<GraduationCap className="h-5 w-5" />} label="Formations" />
          <NavItem to="/store" icon={<Store className="h-5 w-5" />} label="Store" />
          <NavItem to="/carte" icon={<CreditCard className="h-5 w-5" />} label="Carte" />
          <NavItem to="/parrainage" icon={<User className="h-5 w-5" />} label="Profil" />
        </div>
      </nav>

      {/* Popup QR */}
      {showQr && refLink && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 backdrop-blur-sm p-4" onClick={() => setShowQr(false)}>
          <div className="relative bg-white rounded-2xl p-6 max-w-xs w-full text-center" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setShowQr(false)} className="absolute top-2 right-2 text-gray-500 hover:text-black">
              <X className="h-5 w-5" />
            </button>
            <QRCodeSVG value={refLink} size={240} level="H" />
            <div className="mt-3 font-mono text-lg font-bold text-gray-900">{data.referral_code}</div>
            <div className="mt-1 text-xs text-gray-600 break-all">{refLink}</div>
            <div className="mt-4 flex gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Rejoins-moi sur ADS avec mon code ${data.referral_code} 👉 ${refLink}`)}`}
                target="_blank" rel="noreferrer"
                className="flex-1 rounded-lg bg-emerald-600 text-white text-xs font-bold py-2"
              >Partager WhatsApp</a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Service({ to, icon, label, bg }: { to: string; icon: React.ReactNode; label: string; bg: string }) {
  return (
    <Link to={to} className="flex flex-col items-center gap-1.5 group">
      <div className={`grid h-14 w-14 place-items-center rounded-2xl ${bg} text-white shadow-lg group-active:scale-95 transition`}>
        {icon}
      </div>
      <div className="text-[10px] font-semibold text-center text-slate-300 leading-tight">{label}</div>
    </Link>
  );
}

function MiniStat({ label, value, tint, small }: { label: string; value: string | number; tint: "orange" | "blue" | "purple"; small?: boolean }) {
  const map = {
    orange: "bg-orange-500/10 text-orange-400 border-orange-500/30",
    blue: "bg-blue-500/10 text-blue-400 border-blue-500/30",
    purple: "bg-purple-500/10 text-purple-400 border-purple-500/30",
  };
  return (
    <div className={`rounded-2xl border p-3 ${map[tint]}`}>
      <div className="text-[10px] font-bold uppercase tracking-widest opacity-80">{label}</div>
      <div className={`mt-1 font-display font-black text-white ${small ? "text-sm" : "text-xl"}`}>{value}</div>
    </div>
  );
}

function NavItem({ to, icon, label, active }: { to: string; icon: React.ReactNode; label: string; active?: boolean }) {
  return (
    <Link
      to={to}
      className={`flex flex-col items-center gap-0.5 py-2.5 ${active ? "text-orange-500" : "text-slate-400 hover:text-white"}`}
    >
      {icon}
      <span className="text-[10px] font-semibold">{label}</span>
    </Link>
  );
}
