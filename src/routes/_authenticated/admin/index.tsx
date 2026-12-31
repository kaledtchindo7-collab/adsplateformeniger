import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import { Loader2, RefreshCw, X } from "lucide-react";
import { BackArrow } from "@/components/BackArrow";
import { getAdsAppHealth } from "@/lib/health.functions";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => ({
    meta: [{ title: "Tableau de bord admin — ADS Niger" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminHome,
});

interface Stats {
  users: number;
  deposits: number;
  withdrawals: number;
  gmv: number;
  commissionsToday: number;
  commissions14d: number;
  series: {
    date: string;
    deposits: number;
    withdrawals: number;
    sales: number;
    commissions: number;
    users: number;
  }[];
}

interface Counters {
  pendingShops: number;
  pendingVerifications: number;
  activations: number;
  activeFormations: number;
  adminAlerts: number;
  conversations: number;
  reports: number;
}

interface PendingRow {
  user_id: string;
  requested_at: string;
  deadline_at: string;
  profile: { full_name: string | null; phone: string | null; country: string | null } | null;
}

type Health = Awaited<ReturnType<typeof getAdsAppHealth>>;

function AdminHome() {
  const [pending, setPending] = useState<PendingRow[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [counters, setCounters] = useState<Counters | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  // Modale de refus intégrée (remplace prompt()).
  const [rejectTarget, setRejectTarget] = useState<PendingRow | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const loadHealth = useServerFn(getAdsAppHealth);

  const dayKey = (d: string) => new Date(d).toISOString().slice(0, 10);

  const loadStats = useCallback(async () => {
    const since14 = new Date(Date.now() - 14 * 86400_000).toISOString();
    const today = new Date().toISOString().slice(0, 10);
    const [
      { count: users },
      { data: pays },
      { data: wds },
      { data: ords },
      { data: transfers },
      { data: formations },
      { data: activations },
    ] = await Promise.all([
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase
        .from("payment_requests")
        .select("amount,created_at,status")
        .gte("created_at", since14),
      supabase
        .from("withdrawal_requests")
        .select("amount,fee_amount,created_at,status")
        .gte("created_at", since14),
      supabase.from("orders").select("amount,platform_share,created_at").gte("created_at", since14),
      supabase
        .from("wallet_transactions")
        .select("amount,created_at")
        .gte("created_at", since14)
        .eq("type", "transfer")
        .eq("status", "completed")
        .lt("amount", 0),
      supabase
        .from("formation_orders")
        .select("amount,created_at")
        .gte("created_at", since14)
        .eq("status", "paid"),
      supabase
        .from("activation_payments")
        .select("amount,created_at")
        .gte("created_at", since14)
        .eq("status", "SUCCESS"),
    ]);

    const map = new Map<
      string,
      {
        date: string;
        deposits: number;
        withdrawals: number;
        sales: number;
        commissions: number;
        users: number;
      }
    >();
    for (let i = 13; i >= 0; i--) {
      const k = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
      map.set(k, {
        date: k.slice(5),
        deposits: 0,
        withdrawals: 0,
        sales: 0,
        commissions: 0,
        users: 0,
      });
    }
    const bump = (
      d: string,
      field: "deposits" | "withdrawals" | "sales" | "commissions" | "users",
      value: number,
    ) => {
      const e = map.get(dayKey(d));
      if (e) e[field] += value;
    };

    const approvedPays = (pays ?? []).filter((p) => p.status === "approved");
    approvedPays.forEach((p) => bump(p.created_at, "deposits", Number(p.amount)));
    const approvedWds = (wds ?? []).filter((w) => w.status === "approved");
    approvedWds.forEach((w) => {
      bump(w.created_at, "withdrawals", Number(w.amount));
      bump(
        w.created_at,
        "commissions",
        Number(w.fee_amount ?? Math.round(Number(w.amount) * 0.03)),
      );
    });
    (ords ?? []).forEach((o) => {
      bump(o.created_at, "sales", Number(o.amount));
      bump(o.created_at, "commissions", Number(o.platform_share ?? 0));
    });
    (transfers ?? []).forEach((t) =>
      bump(t.created_at, "commissions", Math.round(Math.abs(Number(t.amount)) * 0.01)),
    );
    (formations ?? []).forEach((f) =>
      bump(f.created_at, "commissions", Math.round(Number(f.amount) * 0.2)),
    );
    (activations ?? []).forEach((a) => bump(a.created_at, "commissions", Number(a.amount)));

    const series = Array.from(map.values());
    const commissionsToday = map.get(today)?.commissions ?? 0;
    const commissions14d =
      approvedWds.reduce(
        (s, w) => s + Number(w.fee_amount ?? Math.round(Number(w.amount) * 0.03)),
        0,
      ) +
      (ords ?? []).reduce((s, o) => s + Number(o.platform_share ?? 0), 0) +
      (transfers ?? []).reduce((s, t) => s + Math.round(Math.abs(Number(t.amount)) * 0.01), 0) +
      (formations ?? []).reduce((s, f) => s + Math.round(Number(f.amount) * 0.2), 0) +
      (activations ?? []).reduce((s, a) => s + Number(a.amount), 0);

    setStats({
      users: users ?? 0,
      deposits: approvedPays.reduce((s, p) => s + Number(p.amount), 0),
      withdrawals: approvedWds.reduce((s, w) => s + Number(w.amount), 0),
      gmv: (ords ?? []).reduce((s, o) => s + Number(o.amount), 0),
      commissionsToday,
      commissions14d,
      series,
    });
  }, []);

  const loadCounters = useCallback(async () => {
    const [
      { count: pendingShops },
      { count: pendingVerifications },
      { count: activations },
      { count: activeFormations },
      { count: adminAlerts },
      { count: conversations },
      { count: reports },
    ] = await Promise.all([
      supabase
        .from("boutiques")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending")
        .not("owner_id", "is", null),
      supabase
        .from("identity_verifications")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
      supabase
        .from("activation_payments")
        .select("user_id", { count: "exact", head: true })
        .eq("status", "SUCCESS"),
      supabase
        .from("formations")
        .select("id", { count: "exact", head: true })
        .eq("statut", "active"),
      supabase.from("admin_alerts").select("id", { count: "exact", head: true }),
      supabase.from("conversations").select("id", { count: "exact", head: true }),
      supabase.from("chat_reports").select("id", { count: "exact", head: true }),
    ]);
    setCounters({
      pendingShops: pendingShops ?? 0,
      pendingVerifications: pendingVerifications ?? 0,
      activations: activations ?? 0,
      activeFormations: activeFormations ?? 0,
      adminAlerts: adminAlerts ?? 0,
      conversations: conversations ?? 0,
      reports: reports ?? 0,
    });
  }, []);

  const load = useCallback(async () => {
    setPending(null);
    const { data: validations, error } = await supabase
      .from("account_validations")
      .select("user_id, requested_at, deadline_at")
      .eq("status", "pending")
      .order("requested_at", { ascending: true });
    if (error) {
      toast.error(error.message);
      setPending([]);
      return;
    }
    const ids = (validations ?? []).map((v) => v.user_id);
    let profiles: Record<
      string,
      { full_name: string | null; phone: string | null; country: string | null }
    > = {};
    if (ids.length > 0) {
      const { data: profs } = await supabase
        .from("profiles")
        .select("id, full_name, phone, country")
        .in("id", ids);
      profiles = Object.fromEntries((profs ?? []).map((p) => [p.id, p]));
    }
    setPending(
      (validations ?? []).map((v) => ({
        user_id: v.user_id,
        requested_at: v.requested_at,
        deadline_at: v.deadline_at,
        profile: profiles[v.user_id] ?? null,
      })),
    );
  }, []);

  const loadHealthState = useCallback(async () => {
    setHealthLoading(true);
    try {
      const h = await loadHealth();
      setHealth(h);
    } catch {
      setHealth(null);
    } finally {
      setHealthLoading(false);
    }
  }, [loadHealth]);

  useEffect(() => {
    load();
    loadStats();
    loadCounters();
    void loadHealthState();
    const ch = supabase
      .channel("admin-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "account_validations" }, () =>
        load(),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "payment_requests" }, () => {
        loadStats();
        loadCounters();
      })
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "withdrawal_requests" },
        () => {
          loadStats();
          loadCounters();
        },
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => {
        loadStats();
        loadCounters();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () =>
        loadStats(),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "wallet_transactions" }, () =>
        loadStats(),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "formation_orders" }, () =>
        loadStats(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "activation_payments" },
        () => {
          loadStats();
          loadCounters();
        },
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "boutiques" }, () =>
        loadCounters(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "identity_verifications" },
        () => loadCounters(),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "formations" }, () =>
        loadCounters(),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "admin_alerts" }, () =>
        loadCounters(),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_reports" }, () =>
        loadCounters(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load, loadStats, loadCounters, loadHealthState]);

  async function approve(userId: string) {
    if (busy) return;
    setBusy(userId);
    try {
      const { error: e1 } = await supabase
        .from("profiles")
        .update({ status: "active", validated_at: new Date().toISOString() })
        .eq("id", userId);
      const { error: e2 } = await supabase
        .from("account_validations")
        .update({ status: "active", decided_at: new Date().toISOString() })
        .eq("user_id", userId);
      if (e1 || e2) {
        toast.error((e1 ?? e2)!.message);
        return;
      }
      await supabase.from("admin_audit_log").insert({
        admin_id: (await supabase.auth.getUser()).data.user!.id,
        action: "approve_user",
        target_id: userId,
      });
      toast.success("Compte approuvé");
      load();
    } finally {
      setBusy(null);
    }
  }

  /** Refus via modale intégrée avec motif obligatoire (plus de prompt()). */
  async function confirmReject() {
    if (!rejectTarget || rejecting) return;
    const reason = rejectReason.trim();
    if (reason.length < 3) {
      toast.error("Indiquez un motif visible par l'utilisateur (3 caractères minimum).");
      return;
    }
    const userId = rejectTarget.user_id;
    setRejecting(true);
    try {
      const { error: e1 } = await supabase
        .from("profiles")
        .update({ status: "rejected", rejection_reason: reason })
        .eq("id", userId);
      const { error: e2 } = await supabase
        .from("account_validations")
        .update({ status: "rejected", decided_at: new Date().toISOString(), reason })
        .eq("user_id", userId);
      if (e1 || e2) {
        toast.error((e1 ?? e2)!.message);
        return;
      }
      await supabase.from("admin_audit_log").insert({
        admin_id: (await supabase.auth.getUser()).data.user!.id,
        action: "reject_user",
        target_id: userId,
        payload: { reason },
      });
      toast.success("Compte rejeté");
      setRejectTarget(null);
      setRejectReason("");
      load();
    } finally {
      setRejecting(false);
    }
  }

  const fmt = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} F`;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      <div>
        <div className="flex items-center gap-1">
          <BackArrow fallback="/dashboard" />
          <h1 className="font-display text-2xl font-extrabold">Tableau de bord admin</h1>
        </div>
        <p className="text-sm text-muted-foreground">Suivi en temps réel · SLA validations 24h.</p>
      </div>

      {/* Indicateurs financiers + commissions */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Utilisateurs" value={stats?.users ?? 0} tint="blue" />
        <Stat label="Dépôts (14j)" value={stats ? fmt(stats.deposits) : "—"} tint="emerald" />
        <Stat label="Retraits (14j)" value={stats ? fmt(stats.withdrawals) : "—"} tint="orange" />
        <Stat label="GMV Ventes (14j)" value={stats ? fmt(stats.gmv) : "—"} tint="purple" />
        <Stat
          label="Commissions ADS (jour)"
          value={stats ? fmt(stats.commissionsToday) : "—"}
          tint="gold"
        />
        <Stat
          label="Commissions ADS (14j)"
          value={stats ? fmt(stats.commissions14d) : "—"}
          tint="gold"
        />
      </div>

      {/* Compteurs opérationnels temps réel */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <CounterLink
          label="Boutiques en attente"
          value={counters?.pendingShops}
          to="/admin/validations"
        />
        <CounterLink
          label="Vérifications d'identité"
          value={counters?.pendingVerifications}
          to="/admin/verifications"
        />
        <CounterLink
          label="Activations de compte"
          value={counters?.activations}
          to="/admin/payments"
        />
        <CounterLink
          label="Formations actives"
          value={counters?.activeFormations}
          to="/admin/formations"
        />
        <CounterLink
          label="Alertes admin"
          value={counters?.adminAlerts}
          to="/admin/verifications"
        />
        <CounterLink label="Conversations" value={counters?.conversations} to="/admin/audit" />
        <CounterLink label="Signalements" value={counters?.reports} to="/admin/audit" />
      </div>

      {/* Graphique 14 jours enrichi */}
      {stats && (
        <div className="rounded-xl border border-border bg-card/60 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="text-sm font-semibold">
              Flux financiers & activité · 14 derniers jours
            </div>
            <button
              onClick={() => {
                loadStats();
                loadCounters();
              }}
              className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-accent"
            >
              Rafraîchir
            </button>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer>
              <AreaChart data={stats.series}>
                <defs>
                  <linearGradient id="dep" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="wd" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f97316" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#f97316" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="com" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#facc15" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#facc15" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: 8,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area
                  type="monotone"
                  dataKey="deposits"
                  stroke="#10b981"
                  fill="url(#dep)"
                  name="Dépôts"
                />
                <Area
                  type="monotone"
                  dataKey="withdrawals"
                  stroke="#f97316"
                  fill="url(#wd)"
                  name="Retraits"
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  stroke="#8b5cf6"
                  fillOpacity={0}
                  name="Ventes"
                />
                <Area
                  type="monotone"
                  dataKey="commissions"
                  stroke="#facc15"
                  fill="url(#com)"
                  name="Commissions ADS"
                />
                <Area
                  type="monotone"
                  dataKey="users"
                  stroke="#38bdf8"
                  fillOpacity={0}
                  name="Inscriptions"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Santé de l'application */}
      <section
        aria-label="Santé de l'application"
        className="rounded-xl border border-border bg-card/60 p-4"
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="text-sm font-semibold">Santé de l'application</div>
          <button
            onClick={() => void loadHealthState()}
            disabled={healthLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-accent disabled:opacity-50"
          >
            {healthLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Vérifier
          </button>
        </div>
        {healthLoading && !health ? (
          <p className="text-sm text-muted-foreground">Contrôle des canaux en cours…</p>
        ) : health ? (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <HealthPill
                label="Emails"
                ok={health.channels.emails}
                okText="Configurés"
                koText="Non configurés"
              />
              <HealthPill
                label="Notifications push"
                ok={health.channels.push}
                okText="Actives"
                koText="Inactives"
              />
              <HealthPill
                label="Webhooks SasPay"
                ok={health.channels.saspayWebhooks}
                okText="Configurés"
                koText="Non configurés"
              />
              <HealthPill
                label="Alertes Telegram"
                ok={health.channels.telegram}
                okText="Actives"
                koText="Inactives"
              />
              <HealthPill
                label="Webhook WhatsApp"
                ok={health.channels.whatsappWebhook}
                okText="Configuré"
                koText="Absent"
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3 text-[11px] text-muted-foreground">
              <span>File d'attente :</span>
              <span>{health.queue.pendingPayments} paiements</span>
              <span>· {health.queue.pendingWithdrawals} retraits</span>
              <span>· {health.queue.pendingShops} boutiques</span>
              <span>· {health.queue.pendingVerifications} vérifications</span>
              <span>· {health.queue.pendingValidations} inscriptions</span>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Statut indisponible.</p>
        )}
      </section>

      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-extrabold">Inscriptions en attente</h2>
          <p className="text-xs text-muted-foreground">Validez ou refusez les nouveaux comptes.</p>
        </div>
        <button
          onClick={load}
          className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-accent"
        >
          Rafraîchir
        </button>
      </div>

      {pending === null ? (
        <div className="text-sm text-muted-foreground">Chargement...</div>
      ) : pending.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          Aucune inscription en attente
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card/60">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Nom</th>
                <th className="px-4 py-3">Téléphone</th>
                <th className="px-4 py-3">Pays</th>
                <th className="px-4 py-3">Demandé</th>
                <th className="px-4 py-3">Échéance</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pending.map((row) => {
                const overdue = Date.now() > new Date(row.deadline_at).getTime();
                return (
                  <tr key={row.user_id} className="border-t border-border/60">
                    <td className="px-4 py-3 font-medium">{row.profile?.full_name ?? "—"}</td>
                    <td className="px-4 py-3">{row.profile?.phone ?? "—"}</td>
                    <td className="px-4 py-3">{row.profile?.country ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {new Date(row.requested_at).toLocaleString("fr-FR")}
                    </td>
                    <td className={`px-4 py-3 ${overdue ? "text-red-500 font-semibold" : ""}`}>
                      {new Date(row.deadline_at).toLocaleString("fr-FR")}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        onClick={() => approve(row.user_id)}
                        disabled={busy === row.user_id}
                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {busy === row.user_id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : null}{" "}
                        Approuver
                      </button>
                      <button
                        onClick={() => {
                          setRejectTarget(row);
                          setRejectReason("");
                        }}
                        disabled={busy === row.user_id}
                        className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        Rejeter
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modale de refus intégrée (motif obligatoire) */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Rejeter l'inscription"
          onClick={() => {
            if (!rejecting) setRejectTarget(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-card p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold">Rejeter cette inscription ?</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {rejectTarget.profile?.full_name ?? "Membre"} recevra le motif ci-dessous.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!rejecting) setRejectTarget(null);
                }}
                aria-label="Fermer"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <label
              htmlFor="reject-reason"
              className="mt-4 block text-xs font-semibold text-foreground"
            >
              Motif du refus (visible par l'utilisateur)
            </label>
            <textarea
              id="reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value.slice(0, 400))}
              rows={3}
              placeholder="Ex : pièce justificative illisible"
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            />
            <div className="mt-1 text-right text-[10px] text-muted-foreground">
              {rejectReason.length}/400
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!rejecting) setRejectTarget(null);
                }}
                disabled={rejecting}
                className="rounded-lg border border-border px-4 py-2.5 text-sm font-semibold hover:bg-accent disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void confirmReject()}
                disabled={rejecting || rejectReason.trim().length < 3}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-destructive px-4 py-2.5 text-sm font-bold text-white hover:bg-destructive/90 disabled:opacity-50"
              >
                {rejecting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Confirmer le refus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  tint,
}: {
  label: string;
  value: string | number;
  tint: "blue" | "emerald" | "orange" | "purple" | "gold";
}) {
  const map = {
    blue: "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400",
    emerald: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    orange: "border-orange-500/30 bg-orange-500/10 text-orange-600 dark:text-orange-400",
    purple: "border-purple-500/30 bg-purple-500/10 text-purple-600 dark:text-purple-400",
    gold: "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  } as const;
  return (
    <div className={`rounded-xl border p-4 ${map[tint]}`}>
      <div className="text-[10px] font-bold uppercase tracking-widest opacity-80">{label}</div>
      <div className="mt-1 font-display text-xl font-black text-foreground">{value}</div>
    </div>
  );
}

function CounterLink({
  label,
  value,
  to,
}: {
  label: string;
  value: number | undefined;
  to: string;
}) {
  return (
    <Link
      to={to}
      className="rounded-xl border border-border bg-card/60 p-4 transition hover:border-primary/60"
    >
      <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 font-display text-xl font-black tabular-nums text-foreground">
        {value ?? "—"}
      </div>
    </Link>
  );
}

function HealthPill({
  label,
  ok,
  okText,
  koText,
}: {
  label: string;
  ok: boolean;
  okText: string;
  koText: string;
}) {
  return (
    <div
      className={`rounded-lg border px-3 py-2 text-xs ${ok ? "border-success/40 bg-success/10" : "border-destructive/40 bg-destructive/10"}`}
    >
      <div className="font-semibold text-foreground">{label}</div>
      <div className={`mt-0.5 font-bold ${ok ? "text-success" : "text-destructive"}`}>
        {ok ? okText : koText}
      </div>
    </div>
  );
}
