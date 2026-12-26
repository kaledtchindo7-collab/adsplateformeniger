import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Loader2 } from "lucide-react";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AdminHome,
});

interface Stats {
  users: number;
  deposits: number;
  withdrawals: number;
  gmv: number;
  series: { date: string; deposits: number; withdrawals: number; users: number }[];
}

interface PendingRow {
  user_id: string;
  requested_at: string;
  deadline_at: string;
  profile: { full_name: string | null; phone: string | null; country: string | null } | null;
}

function AdminHome() {
  const [pending, setPending] = useState<PendingRow[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    const since = new Date(Date.now() - 14 * 86400_000).toISOString();
    const [{ count: users }, { data: pays }, { data: wds }, { data: ords }] = await Promise.all([
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase.from("payment_requests").select("amount,created_at,status").gte("created_at", since),
      supabase.from("withdrawal_requests").select("amount,created_at,status").gte("created_at", since),
      supabase.from("orders").select("amount,created_at").gte("created_at", since),
    ]);
    const dayKey = (d: string) => new Date(d).toISOString().slice(0, 10);
    const map = new Map<string, { date: string; deposits: number; withdrawals: number; users: number }>();
    for (let i = 13; i >= 0; i--) {
      const k = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
      map.set(k, { date: k.slice(5), deposits: 0, withdrawals: 0, users: 0 });
    }
    (pays ?? []).filter((p) => p.status === "approved").forEach((p) => {
      const k = dayKey(p.created_at); const e = map.get(k); if (e) e.deposits += Number(p.amount);
    });
    (wds ?? []).filter((w) => w.status === "approved").forEach((w) => {
      const k = dayKey(w.created_at); const e = map.get(k); if (e) e.withdrawals += Number(w.amount);
    });
    const gmv = (ords ?? []).reduce((s, o) => s + Number(o.amount), 0);
    setStats({
      users: users ?? 0,
      deposits: (pays ?? []).filter((p) => p.status === "approved").reduce((s, p) => s + Number(p.amount), 0),
      withdrawals: (wds ?? []).filter((w) => w.status === "approved").reduce((s, w) => s + Number(w.amount), 0),
      gmv,
      series: Array.from(map.values()),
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
    let profiles: Record<string, { full_name: string | null; phone: string | null; country: string | null }> = {};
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

  useEffect(() => {
    load();
    loadStats();
    const ch = supabase
      .channel("admin-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "account_validations" }, () => load())
      .on("postgres_changes", { event: "*", schema: "public", table: "payment_requests" }, () => loadStats())
      .on("postgres_changes", { event: "*", schema: "public", table: "withdrawal_requests" }, () => loadStats())
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => loadStats())
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => loadStats())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [load, loadStats]);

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
    if (e1 || e2) { toast.error((e1 ?? e2)!.message); return; }
    await supabase.from("admin_audit_log").insert({
      admin_id: (await supabase.auth.getUser()).data.user!.id,
      action: "approve_user",
      target_id: userId,
    });
    toast.success("Compte approuvé");
    load();
    } finally { setBusy(null); }
  }

  async function reject(userId: string) {
    if (busy) return;
    const reason = prompt("Motif du refus (visible par l'utilisateur) :");
    if (!reason) return;
    setBusy(userId);
    try {
    const { error: e1 } = await supabase
      .from("profiles")
      .update({ status: "rejected", rejection_reason: reason })
      .eq("id", userId);
    const { error: e2 } = await supabase
      .from("account_validations")
      .update({ status: "rejected", decided_at: new Date().toISOString(), reason })
      .eq("user_id", userId);
    if (e1 || e2) { toast.error((e1 ?? e2)!.message); return; }
    await supabase.from("admin_audit_log").insert({
      admin_id: (await supabase.auth.getUser()).data.user!.id,
      action: "reject_user",
      target_id: userId,
      payload: { reason },
    });
    toast.success("Compte rejeté");
    load();
    } finally { setBusy(null); }
  }

  const fmt = (n: number) => `${n.toLocaleString("fr-FR")} F`;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      <div>
        <div className="flex items-center gap-1"><BackArrow fallback="/dashboard" /><h1 className="font-display text-2xl font-extrabold">Tableau de bord admin</h1></div>
        <p className="text-sm text-muted-foreground">Suivi en temps réel · SLA validations 24h.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Utilisateurs" value={stats?.users ?? 0} tint="blue" />
        <Stat label="Dépôts (14j)" value={stats ? fmt(stats.deposits) : "—"} tint="emerald" />
        <Stat label="Retraits (14j)" value={stats ? fmt(stats.withdrawals) : "—"} tint="orange" />
        <Stat label="GMV Ventes (14j)" value={stats ? fmt(stats.gmv) : "—"} tint="purple" />
      </div>

      {stats && (
        <div className="rounded-xl border border-border bg-card/60 p-4">
          <div className="text-sm font-semibold mb-3">Flux financiers · 14 derniers jours</div>
          <div className="h-64 w-full">
            <ResponsiveContainer>
              <AreaChart data={stats.series}>
                <defs>
                  <linearGradient id="dep" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="wd" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f97316" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#f97316" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                <Area type="monotone" dataKey="deposits" stroke="#10b981" fill="url(#dep)" name="Dépôts" />
                <Area type="monotone" dataKey="withdrawals" stroke="#f97316" fill="url(#wd)" name="Retraits" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-extrabold">Inscriptions en attente</h2>
          <p className="text-xs text-muted-foreground">Validez ou refusez les nouveaux comptes.</p>
        </div>
        <button onClick={load} className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-accent">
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
                      <button onClick={() => approve(row.user_id)} disabled={busy === row.user_id}
                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                        {busy === row.user_id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Approuver
                      </button>
                      <button onClick={() => reject(row.user_id)} disabled={busy === row.user_id}
                        className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50">
                        {busy === row.user_id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Rejeter
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tint }: { label: string; value: string | number; tint: "blue" | "emerald" | "orange" | "purple" }) {
  const map = {
    blue: "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400",
    emerald: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    orange: "border-orange-500/30 bg-orange-500/10 text-orange-600 dark:text-orange-400",
    purple: "border-purple-500/30 bg-purple-500/10 text-purple-600 dark:text-purple-400",
  } as const;
  return (
    <div className={`rounded-xl border p-4 ${map[tint]}`}>
      <div className="text-[10px] font-bold uppercase tracking-widest opacity-80">{label}</div>
      <div className="mt-1 font-display text-xl font-black text-foreground">{value}</div>
    </div>
  );
}
