import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Eye, EyeOff, X, LogOut, RefreshCw, Wallet, Check, Clock, TrendingUp,
  GraduationCap, Store, Truck, Briefcase, Plus, Settings,
  BadgeCheck, ArrowDownLeft, ArrowUpRight, ArrowLeftRight, QrCode, Download, ArrowRight,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { BroadcastBanner } from "@/components/BroadcastBanner";
import { Button } from "@/components/ui/button";
import { NotificationsBell } from "@/components/NotificationsBell";
import { QrScanner } from "@/components/QrScanner";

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
  badge_verified: boolean;
}

interface Operation {
  type: string;
  amount: number;
  created_at: string;
}

const OPERATION_LABELS: Record<string, string> = {
  depot: "Dépôt",
  retrait: "Retrait",
  transfert: "Transfert",
  transfert_recu: "Transfert reçu",
  vente: "Vente",
  sale: "Vente",
  commission: "Commission",
  parrainage: "Parrainage",
  referral: "Parrainage",
  bonus: "Bonus",
};

function firstName(full?: string | null, email?: string | null) {
  if (full && full.trim()) return full.trim().split(/\s+/)[0];
  if (email) return email.split("@")[0];
  return "membre";
}

function greeting(): string {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return "Bonjour";
  if (h < 18) return "Bon après-midi";
  return "Bonsoir";
}

function Dashboard() {
  const { user, status, loading } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<DashData | null>(null);
  const [ops, setOps] = useState<Operation[]>([]);
  const [masked, setMasked] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("ads_mask_balance") === "1";
  });
  const [showQr, setShowQr] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setRefreshing(true);
    const [{ data: w }, { data: prof }, { data: stats }, { count: validated }, { count: pending }, { data: badgeRow }, { data: tx }] = await Promise.all([
      supabase.from("wallets").select("balance,total_earned").eq("user_id", user.id).maybeSingle(),
      supabase.from("profiles").select("full_name,referral_code,member_number").eq("id", user.id).maybeSingle(),
      supabase.from("user_stats").select("active_referrals,total_sales,level").eq("user_id", user.id).maybeSingle(),
      supabase.from("payment_requests").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "approved"),
      supabase.from("payment_requests").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "pending"),
      // Tolérant : la colonne n'existe pas avant la migration → badge simplement absent
      supabase.from("profiles").select("badge_verified").eq("id", user.id).maybeSingle(),
      supabase.from("wallet_transactions").select("type,amount,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(3),
    ]);
    const p = prof as { full_name?: string; referral_code?: string; member_number?: number } | null;
    const s = stats as { active_referrals?: number; total_sales?: number; level?: string } | null;
    setData({
      balance: Number(w?.balance ?? 0),
      total_earned: Number(w?.total_earned ?? 0),
      active_referrals: s?.active_referrals ?? 0,
      total_sales: s?.total_sales ?? 0,
      member_number: p?.member_number ?? null,
      referral_code: p?.referral_code ?? null,
      full_name: p?.full_name ?? null,
      level: s?.level ?? "Débutant",
      validated: validated ?? 0,
      pending: pending ?? 0,
      badge_verified: Boolean((badgeRow as { badge_verified?: boolean } | null)?.badge_verified),
    });
    setOps((tx as Operation[] | null) ?? []);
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
      <div className="min-h-screen bg-background px-4 pt-6 space-y-4">
        <div className="h-16 animate-pulse rounded-2xl bg-muted" />
        <div className="h-40 animate-pulse rounded-3xl bg-muted" />
        <div className="grid grid-cols-2 gap-3">
          <div className="h-24 animate-pulse rounded-2xl bg-muted" />
          <div className="h-24 animate-pulse rounded-2xl bg-muted" />
          <div className="h-24 animate-pulse rounded-2xl bg-muted" />
          <div className="h-24 animate-pulse rounded-2xl bg-muted" />
        </div>
        <p className="pt-2 text-center text-xs text-muted-foreground">Chargement de votre tableau de bord…</p>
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
    <div className="min-h-screen bg-background pb-6">
      {/* BLOC 1 — En-tête compact : salutation + badge Vérifié + cloche */}
      <header className="border-b border-border bg-card/60 px-4 py-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/15 font-display text-base font-black text-primary">
              {prenom.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-display text-base font-extrabold text-foreground">
                  {greeting()}, {prenom}
                </span>
                {data.badge_verified && (
                  <span
                    title="Compte vérifié par ADS"
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-bold text-success"
                  >
                    <BadgeCheck className="h-3.5 w-3.5" /> Vérifié
                  </span>
                )}
              </div>
              <div className="truncate text-[11px] text-muted-foreground">
                <span className="font-mono">{memberId}</span> · {status === "active" ? "Compte actif" : "En attente"}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <NotificationsBell />
            <button
              onClick={signOut}
              aria-label="Déconnexion"
              className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-4 px-4 pt-4">
        <BroadcastBanner />

        <div className="grid gap-2 sm:grid-cols-2">
          <Button asChild className="h-11 bg-primary text-primary-foreground hover:bg-primary/90">
            <Link to="/produits"><Plus className="h-4 w-4" />Publier un produit</Link>
          </Button>
          <Button asChild variant="secondary" className="h-11">
            <Link to="/parametres"><Settings className="h-4 w-4" />Paramètres</Link>
          </Button>
        </div>

        {/* BLOC 2 — Carte Portefeuille */}
        <section aria-label="Portefeuille" className="rounded-3xl border border-border bg-card p-5 shadow-card">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/15 text-primary">
                <Wallet className="h-4 w-4" />
              </span>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Solde Wallet ADS
                </div>
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span className={`h-1.5 w-1.5 rounded-full ${status === "active" ? "bg-success" : "bg-amber-400"}`} />
                  Disponible
                </div>
              </div>
            </div>
            <button
              onClick={load}
              aria-label="Rafraîchir le solde"
              className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            </button>
          </div>

          <div className="mt-4 flex items-center justify-center gap-3">
            <div className="font-display text-3xl font-black tabular-nums text-foreground">
              {hide(fmt(data.balance))}
            </div>
            <button
              onClick={toggleMask}
              aria-label={masked ? "Afficher le solde" : "Masquer le solde"}
              className="text-muted-foreground transition hover:text-foreground"
            >
              {masked ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <Link to="/depot" className="flex items-center justify-center gap-1.5 rounded-xl bg-primary px-2 py-3 text-xs font-bold text-primary-foreground shadow transition hover:bg-primary/90">
              <ArrowDownLeft className="h-4 w-4 shrink-0" />Déposer
            </Link>
            <Link to="/retrait" className="flex items-center justify-center gap-1.5 rounded-xl bg-secondary px-2 py-3 text-xs font-bold text-secondary-foreground shadow transition hover:bg-secondary/80">
              <ArrowUpRight className="h-4 w-4 shrink-0" />Retirer
            </Link>
            <Link to="/transfert" className="flex items-center justify-center gap-1.5 rounded-xl bg-secondary px-2 py-3 text-xs font-bold text-secondary-foreground shadow transition hover:bg-secondary/80">
              <ArrowLeftRight className="h-4 w-4 shrink-0" />Transférer
            </Link>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setShowScanner(true)}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-2 py-2.5 text-xs font-semibold text-foreground transition hover:border-primary/60"
            >
              <QrCode className="h-4 w-4 shrink-0 text-primary" />Scanner QR
            </button>
            <button
              type="button"
              onClick={() => refLink && setShowQr(true)}
              disabled={!refLink}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-2 py-2.5 text-xs font-semibold text-foreground transition hover:border-primary/60 disabled:opacity-50"
            >
              <Download className="h-4 w-4 shrink-0 text-primary" />Recevoir
            </button>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1"><Check className="h-3.5 w-3.5 text-success" />{data.validated} validés</span>
            <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-amber-400" />{data.pending} en attente</span>
            <span className="inline-flex items-center gap-1"><TrendingUp className="h-3.5 w-3.5 text-primary" />Total gagné {hide(fmt(data.total_earned))}</span>
          </div>
        </section>

        {/* BLOC 3 — Grille 2×2 des 4 pôles */}
        <section aria-label="Pôles ADS">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Vos pôles</h2>
            <Link to="/services" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
              Tout voir <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <PoleLink to="/ma-boutique" icon={<Store className="h-6 w-6" />} label="Boutiques" desc="Ma boutique, produits, commandes" />
            <PoleLink to="/formations" icon={<GraduationCap className="h-6 w-6" />} label="Formations" desc="Apprendre et vendre des cours" />
            <PoleLink to="/monetisation" icon={<Briefcase className="h-6 w-6" />} label="Monétisation" desc="Ventes, parrainage, créateurs" />
            <PoleLink to="/livraison" icon={<Truck className="h-6 w-6" />} label="Livraison" desc="Livrer vos commandes partout" />
          </div>
        </section>

        {/* Statistiques rapides */}
        <div className="grid grid-cols-3 gap-3">
          <MiniStat label="VENTES" value={data.total_sales} />
          <MiniStat label="FILLEULS" value={data.active_referrals} />
          <MiniStat label="NIVEAU" value={data.level} small />
        </div>

        {/* BLOC 4 — Dernières opérations */}
        <section aria-label="Dernières opérations" className="rounded-2xl border border-border bg-card p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Dernières opérations</h2>
            <Link to="/suivi" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
              Historique complet <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {ops.length === 0 ? (
            <p className="py-3 text-center text-xs text-muted-foreground">Aucune opération pour le moment.</p>
          ) : (
            <ul className="divide-y divide-border/60">
              {ops.map((op, i) => (
                <li key={i} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-foreground">
                      {OPERATION_LABELS[op.type?.toLowerCase()] ?? op.type}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {new Date(op.created_at).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </div>
                  </div>
                  <div className={`shrink-0 text-sm font-bold tabular-nums ${Number(op.amount) >= 0 ? "text-success" : "text-destructive"}`}>
                    {Number(op.amount) >= 0 ? "+" : ""}{Number(op.amount).toLocaleString("fr-FR")}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Popup QR : recevoir / parrainage */}
      {showQr && refLink && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setShowQr(false)}>
          <div className="relative w-full max-w-xs rounded-2xl border border-border bg-card p-6 text-center" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setShowQr(false)} aria-label="Fermer" className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:text-foreground">
              <X className="h-5 w-5" />
            </button>
            <div className="grid place-items-center rounded-xl bg-white p-3"><QRCodeSVG value={refLink} size={200} level="H" /></div>
            <div className="mt-3 font-mono text-lg font-bold text-foreground">{data.referral_code}</div>
            <div className="mt-1 break-all text-xs text-muted-foreground">{refLink}</div>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`Rejoins-moi sur ADS avec mon code ${data.referral_code} : ${refLink}`)}`}
              target="_blank"
              rel="noreferrer"
              className="mt-4 block rounded-lg bg-success py-2.5 text-xs font-bold text-success-foreground"
            >
              Partager sur WhatsApp
            </a>
          </div>
        </div>
      )}

      {/* Scanner QR */}
      {showScanner && <QrScanner onClose={() => setShowScanner(false)} />}
    </div>
  );
}

function PoleLink({ to, icon, label, desc }: { to: string; icon: React.ReactNode; label: string; desc: string }) {
  return (
    <Link
      to={to}
      className="flex flex-col items-start gap-2 rounded-2xl border border-border bg-card p-4 transition hover:border-primary/60 hover:bg-accent/40"
    >
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/15 text-primary">{icon}</span>
      <span className="text-sm font-bold text-foreground">{label}</span>
      <span className="text-[11px] leading-tight text-muted-foreground">{desc}</span>
    </Link>
  );
}

function MiniStat({ label, value, small }: { label: string; value: string | number; small?: boolean }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-3">
      <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground opacity-80">{label}</div>
      <div className={`mt-1 truncate font-display font-black text-foreground ${small ? "text-sm" : "text-xl tabular-nums"}`}>{value}</div>
    </div>
  );
}
