import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Eye,
  EyeOff,
  X,
  RefreshCw,
  Check,
  Clock,
  TrendingUp,
  GraduationCap,
  Store,
  BadgeCheck,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  ScanLine,
  Download,
  ArrowRight,
  HelpCircle,
  Camera,
  Loader2,
  Copy,
  CheckCheck,
  MessageCircle,
  PenTool,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { BroadcastBanner } from "@/components/BroadcastBanner";
import { NotificationsBell } from "@/components/NotificationsBell";
import { QrScanner } from "@/components/QrScanner";
import { useUnreadMessages } from "@/hooks/use-unread-messages";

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
  avatar_url: string | null;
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
  withdrawal: "Retrait",
  transfert: "Transfert",
  transfer: "Transfert",
  transfert_recu: "Transfert reçu",
  vente: "Vente",
  sale: "Vente",
  formation: "Achat formation",
  formation_sale: "Vente formation",
  commission: "Commission",
  parrainage: "Parrainage",
  referral: "Parrainage",
  bonus: "Bonus",
};

const PHOTO_MAX = 2 * 1024 * 1024;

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
  const { unread } = useUnreadMessages();
  const [data, setData] = useState<DashData | null>(null);
  const [ops, setOps] = useState<Operation[]>([]);
  // Solde masqué PAR DÉFAUT (confidentialité sur mobile en public)
  const [masked, setMasked] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return localStorage.getItem("ads_mask_balance") !== "0";
  });
  const [showReceive, setShowReceive] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setRefreshing(true);
    const [
      { data: w },
      { data: prof },
      { data: stats },
      { count: validated },
      { count: pending },
      { data: badgeRow },
      { data: tx },
    ] = await Promise.all([
      supabase.from("wallets").select("balance,total_earned").eq("user_id", user.id).maybeSingle(),
      supabase
        .from("profiles")
        .select("full_name,referral_code,member_number,avatar_url")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("user_stats")
        .select("active_referrals,total_sales,level")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("payment_requests")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("status", "approved"),
      supabase
        .from("payment_requests")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("status", "pending"),
      supabase.from("profiles").select("badge_verified").eq("id", user.id).maybeSingle(),
      supabase
        .from("wallet_transactions")
        .select("type,amount,created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(3),
    ]);
    const p = prof as {
      full_name?: string;
      referral_code?: string;
      member_number?: number;
      avatar_url?: string | null;
    } | null;
    const s = stats as { active_referrals?: number; total_sales?: number; level?: string } | null;
    setData({
      balance: Number(w?.balance ?? 0),
      total_earned: Number(w?.total_earned ?? 0),
      active_referrals: s?.active_referrals ?? 0,
      total_sales: s?.total_sales ?? 0,
      member_number: p?.member_number ?? null,
      referral_code: p?.referral_code ?? null,
      full_name: p?.full_name ?? null,
      avatar_url: p?.avatar_url ?? null,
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
      navigate({ to: "/activer" });
      return;
    }
    load();
    if (!user) return;
    const ch = supabase
      .channel(`wallet-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "wallets", filter: `user_id=eq.${user.id}` },
        () => load(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [status, loading, navigate, load, user]);

  function toggleMask() {
    const next = !masked;
    setMasked(next);
    if (typeof window !== "undefined") localStorage.setItem("ads_mask_balance", next ? "1" : "0");
  }

  /** Photo de profil : JPG ou PNG, 2 Mo maximum, la sienne uniquement (dossier privé par membre). */
  async function changePhoto(file: File | null) {
    if (!file || !user || uploadingPhoto) return;
    if (file.type !== "image/jpeg" && file.type !== "image/png") {
      return import("sonner").then(({ toast }) =>
        toast.error("Photo de profil : JPG ou PNG uniquement"),
      );
    }
    if (file.size > PHOTO_MAX) {
      return import("sonner").then(({ toast }) => toast.error("Photo trop lourde : 2 Mo maximum"));
    }
    setUploadingPhoto(true);
    try {
      const { toast } = await import("sonner");
      const ext = file.type === "image/png" ? "png" : "jpg";
      const path = `${user.id}/avatar-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("avatars")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (upErr) throw new Error(upErr.message);
      const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);
      const { error: profErr } = await supabase
        .from("profiles")
        .update({ avatar_url: pub.publicUrl })
        .eq("id", user.id);
      if (profErr) throw new Error(profErr.message);
      setData((d) => (d ? { ...d, avatar_url: pub.publicUrl } : d));
      toast.success("Photo de profil mise à jour");
    } catch (err) {
      const { toast } = await import("sonner");
      toast.error(err instanceof Error ? err.message : "Envoi de la photo impossible");
    } finally {
      setUploadingPhoto(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  /** Scanner un QR : identifiant ADS brut ou lien de transfert /transfert?to=ADS-xxxxx */
  function onScan(value: string) {
    let id = value.trim();
    try {
      const url = new URL(id);
      const to = url.searchParams.get("to");
      if (to) id = to;
    } catch {
      /* pas une URL : identifiant brut */
    }
    navigate({ to: "/transfert", search: { to: id } });
  }

  async function shareIdentifier() {
    if (!data) return;
    const id = `ADS-${String(data.member_number ?? 0).padStart(5, "0")}`;
    const link =
      typeof window !== "undefined" ? `${window.location.origin}/transfert?to=${id}` : id;
    const text = `Mon identifiant ADS pour me transférer de l'argent : ${id} — ${link}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Mon identifiant ADS", text });
      } else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        const { toast } = await import("sonner");
        toast.success("Identifiant copié");
      }
    } catch {
      /* partage annulé par l'utilisateur */
    }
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
        <p className="pt-2 text-center text-xs text-muted-foreground">
          Chargement de votre tableau de bord…
        </p>
      </div>
    );
  }

  const prenom = firstName(data.full_name, user.email);
  const fmt = (n: number) => `${n.toLocaleString("fr-FR")} FCFA`;
  const hide = (v: string) => (masked ? "•••••• FCFA" : v);
  const memberId = `ADS-${String(data.member_number ?? 0).padStart(5, "0")}`;
  const initials = prenom.charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-background pb-8">
      {/* En-tête bleu nuit, arrondi en bas, conforme à la maquette */}
      <header className="rounded-b-[28px] bg-[#0A1530] px-5 pb-10 pt-6 text-white">
        <div className="mx-auto max-w-3xl">
          <div className="flex items-center justify-between gap-3">
            <b className="font-display text-2xl font-extrabold">
              ADS <span className="text-[#FF6B35]">Niger</span>
            </b>
            <div className="flex items-center gap-2">
              <Link
                to="/messages"
                aria-label={unread > 0 ? `Messages, ${unread} non lus` : "Messages ADS"}
                title="Messagerie interne ADS"
                className="relative grid h-12 w-12 place-items-center rounded-[14px] bg-[#1C2947] text-white transition hover:bg-[#253354] active:scale-95"
              >
                <MessageCircle className="h-6 w-6" />
                {unread > 0 && (
                  <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#FF6B35] px-1 text-[10px] font-bold text-white">
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
              </Link>
              <Link
                to="/assistant"
                aria-label="Aide et assistance"
                title="Aide et assistance"
                className="grid h-12 w-12 place-items-center rounded-[14px] bg-[#1C2947] text-white transition hover:bg-[#253354] active:scale-95"
              >
                <HelpCircle className="h-6 w-6" />
              </Link>
              <NotificationsBell buttonClassName="h-12 w-12 rounded-[14px] border-transparent bg-[#1C2947] text-white hover:bg-[#253354] hover:text-white" />
            </div>
          </div>

          <div className="mt-6 flex items-center gap-3.5">
            <label
              htmlFor="avatar-input"
              title="Changer ma photo (JPG ou PNG, 2 Mo max)"
              className="relative block h-14 w-14 shrink-0 cursor-pointer"
            >
              {data.avatar_url ? (
                <img
                  src={data.avatar_url}
                  alt="Ma photo de profil"
                  className="h-14 w-14 rounded-full object-cover ring-2 ring-[#2A395C]"
                />
              ) : (
                <span className="grid h-14 w-14 place-items-center rounded-full bg-[#2A395C] text-lg font-extrabold text-white">
                  {initials}
                </span>
              )}
              <span className="absolute bottom-0 right-0 grid h-5 w-5 place-items-center rounded-full bg-[#FF6B35] text-white">
                {uploadingPhoto ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Camera className="h-3 w-3" />
                )}
              </span>
              <input
                ref={fileRef}
                id="avatar-input"
                type="file"
                accept="image/jpeg,image/png"
                disabled={uploadingPhoto}
                className="sr-only"
                onChange={(e) => void changePhoto(e.target.files?.[0] ?? null)}
              />
            </label>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-extrabold">
                {greeting()}, {prenom}
              </h1>
              <div className="flex items-center gap-1.5 text-[13px] text-[#C3CADB]">
                <span className="font-mono">{memberId}</span>
                {data.badge_verified && (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#00D4AA]">
                    <BadgeCheck className="h-3.5 w-3.5" /> Compte vérifié
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto -mt-5 max-w-3xl space-y-3.5 px-4">
        {/* Carte solde — masqué par défaut */}
        <section
          aria-label="Solde du portefeuille"
          className="flex items-center justify-between rounded-[24px] border border-border bg-card p-5 shadow-card"
        >
          <div className="min-w-0">
            <div className="text-sm text-muted-foreground">Solde disponible</div>
            <div className="mt-1 truncate font-display text-[28px] font-extrabold tabular-nums text-foreground">
              {hide(fmt(data.balance))}
            </div>
          </div>
          {/* Icône d'actualisation à gauche du bouton œil, sur la même ligne */}
          <div className="flex items-center gap-2">
            <button
              onClick={load}
              aria-label="Rafraîchir le solde"
              className="grid h-11 w-11 place-items-center rounded-full bg-wallet-action text-wallet-action-foreground transition hover:opacity-90 active:scale-95"
            >
              <RefreshCw className={`h-5 w-5 ${refreshing ? "animate-spin" : ""}`} />
            </button>
            <button
              onClick={toggleMask}
              aria-label={masked ? "Afficher le solde" : "Masquer le solde"}
              className="grid h-13 w-13 place-items-center rounded-full bg-wallet-action text-wallet-action-foreground transition hover:opacity-90 active:scale-95"
            >
              {masked ? <Eye className="h-6 w-6" /> : <EyeOff className="h-6 w-6" />}
            </button>
          </div>
        </section>

        {/* Actions du wallet + identifiant ADS */}
        <section
          aria-label="Actions du portefeuille"
          className="space-y-4 rounded-[24px] border border-border bg-card p-4"
        >
          <div className="grid grid-cols-5 gap-2">
            <WalletAction
              label="Déposer"
              to="/depot"
              accent
              icon={<ArrowDownLeft className="h-6 w-6" />}
            />
            <WalletAction
              label="Retirer"
              to="/retrait"
              icon={<ArrowUpRight className="h-6 w-6" />}
            />
            <WalletAction
              label="Transférer"
              to="/transfert"
              icon={<ArrowLeftRight className="h-6 w-6" />}
            />
            <WalletAction
              label="Scanner"
              onClick={() => setShowScanner(true)}
              icon={<ScanLine className="h-6 w-6" />}
            />
            <WalletAction
              label="Recevoir"
              onClick={() => setShowReceive(true)}
              icon={<Download className="h-6 w-6" />}
            />
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-muted px-3.5 py-3">
            <div className="min-w-0">
              <div className="text-[15px] font-bold text-foreground">Mon identifiant ADS</div>
              <div className="truncate font-mono text-[13px] text-muted-foreground">{memberId}</div>
            </div>
            <button
              type="button"
              onClick={() => void shareIdentifier()}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[#0A1530] px-4 text-sm font-semibold text-white transition hover:bg-[#1C2947] active:scale-95"
            >
              {copied ? <CheckCheck className="h-4 w-4" /> : null}
              {copied ? "Copié" : "Partager"}
            </button>
          </div>

          <Link
            to="/suivi"
            className="flex items-center justify-between rounded-2xl border border-border bg-background px-3.5 py-3 text-sm font-semibold text-foreground transition hover:border-primary/60"
          >
            Historique des opérations
            <ArrowRight className="h-4 w-4 text-primary" />
          </Link>
        </section>

        {/* Compteurs — accord « validé / validés » respecté */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[24px] border border-border bg-card px-4 py-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Check className="h-3.5 w-3.5 text-success" />
            {data.validated} {data.validated > 1 ? "validés" : "validé"}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-amber-400" />
            {data.pending} en attente
          </span>
          <span className="inline-flex items-center gap-1">
            <TrendingUp className="h-3.5 w-3.5 text-primary" />
            Total gagné {hide(fmt(data.total_earned))}
          </span>
        </div>

        {/* Vos pôles — 2 cartes comme la maquette */}
        <section aria-label="Pôles ADS">
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="text-base font-extrabold text-foreground">Vos pôles</h2>
            <Link
              to="/services"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Tout voir <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <PoleCard
              to="/ma-boutique"
              icon={<Store className="h-6 w-6" />}
              label="Boutique"
              desc="Vendre et acheter"
            />
            <PoleCard
              to="/formations"
              icon={<GraduationCap className="h-6 w-6" />}
              label="Formations"
              desc="Apprendre"
            />
            {/* Accès directs : portefeuille et espace créateurs sans passer par /services */}
            <PoleCard
              to="/wallet"
              icon={<Wallet className="h-6 w-6" />}
              label="Portefeuille"
              desc="Solde et historique"
            />
            <PoleCard
              to="/createurs"
              icon={<PenTool className="h-6 w-6" />}
              label="Créateurs"
              desc="Publier une formation"
            />
          </div>
        </section>

        <BroadcastBanner />

        {/* Dernières opérations */}
        <section
          aria-label="Dernières opérations"
          className="rounded-[24px] border border-border bg-card p-4"
        >
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Dernières opérations
            </h2>
            <Link
              to="/suivi"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Historique complet <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {ops.length === 0 ? (
            <p className="py-3 text-center text-xs text-muted-foreground">
              Aucune opération pour le moment.
            </p>
          ) : (
            <ul className="divide-y divide-border/60">
              {ops.map((op, i) => (
                <li key={i} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-foreground">
                      {OPERATION_LABELS[op.type?.toLowerCase()] ?? op.type}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {new Date(op.created_at).toLocaleString("fr-FR", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  </div>
                  <div
                    className={`shrink-0 text-sm font-bold tabular-nums ${Number(op.amount) >= 0 ? "text-success" : "text-destructive"}`}
                  >
                    {Number(op.amount) >= 0 ? "+" : ""}
                    {Number(op.amount).toLocaleString("fr-FR")}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Recevoir : mon QR + identifiant */}
      {showReceive && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setShowReceive(false)}
          role="dialog"
          aria-label="Recevoir de l'argent"
        >
          <div
            className="relative w-full max-w-xs rounded-2xl border border-border bg-card p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setShowReceive(false)}
              aria-label="Fermer"
              className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
            <h3 className="text-sm font-bold text-foreground">Recevoir de l'argent</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Montrez ce code au membre qui vous envoie des FCFA.
            </p>
            <div className="mx-auto mt-4 grid w-fit place-items-center rounded-xl bg-white p-3">
              <QRCodeSVG
                value={`${typeof window !== "undefined" ? window.location.origin : ""}/transfert?to=${memberId}`}
                size={190}
                level="H"
              />
            </div>
            <div className="mt-3 font-mono text-lg font-bold text-foreground">{memberId}</div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(memberId);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0A1530] py-2.5 text-xs font-bold text-white"
            >
              {copied ? <CheckCheck className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Identifiant copié" : "Copier mon identifiant"}
            </button>
          </div>
        </div>
      )}

      {/* Scanner : vise un QR de membre ADS */}
      {showScanner && (
        <QrScanner onClose={() => setShowScanner(false)} onResult={(v) => onScan(v)} />
      )}
    </div>
  );
}

function WalletAction({
  label,
  to,
  onClick,
  icon,
  accent,
}: {
  label: string;
  to?: string;
  onClick?: () => void;
  icon: React.ReactNode;
  accent?: boolean;
}) {
  const cls = "flex min-w-0 flex-col items-center gap-2 transition active:scale-95";
  const inner = (
    <>
      <span
        className={`grid h-13 w-full place-items-center rounded-[16px] ${
          accent
            ? "bg-wallet-deposit text-wallet-deposit-foreground"
            : "bg-wallet-action text-wallet-action-foreground"
        }`}
      >
        {icon}
      </span>
      <span className="whitespace-nowrap text-[12px] font-semibold leading-none text-foreground">
        {label}
      </span>
    </>
  );
  return to ? (
    <Link to={to} aria-label={label} className={cls}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onClick} aria-label={label} className={cls}>
      {inner}
    </button>
  );
}

function PoleCard({
  to,
  icon,
  label,
  desc,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  desc: string;
}) {
  return (
    <Link
      to={to}
      className="flex flex-1 flex-col items-start gap-2 rounded-[24px] border border-border bg-card p-4 text-left transition hover:border-primary/60 active:scale-95"
    >
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/15 text-primary">
        {icon}
      </span>
      <span className="text-base font-bold text-foreground">{label}</span>
      <span className="text-[13px] text-muted-foreground">{desc}</span>
    </Link>
  );
}
