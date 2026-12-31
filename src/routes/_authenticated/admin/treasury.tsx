import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BackArrow } from "@/components/BackArrow";
import { Loader2, RefreshCw, Wallet } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/treasury")({
  head: () => ({
    meta: [{ title: "Trésorerie — Admin ADS Niger" }, { name: "robots", content: "noindex" }],
  }),
  component: TreasuryPage,
});

type Summary = {
  total_user_balances: number;
  total_deposits: number;
  total_withdrawals: number;
  pending_payments: number;
  pending_withdrawals: number;
  total_users: number;
  commission_withdrawals: number;
  commission_transfers: number;
  commission_formations: number;
  commission_products: number;
  commission_activations: number;
  commission_merchants: number;
  commission_total: number;
};

type JournalRow = {
  created_at: string;
  source: string;
  brut: number;
  ads_share: number;
  member_id: string;
  member_label: string;
};

/** Seuil minimal de retrait admin (vers +227 87 37 97 15). */
const ADMIN_WITHDRAWAL_MIN = 10000;
const ADMIN_WITHDRAWAL_WHATSAPP = "+227 87 37 97 15";

const fmt = (n: number) => new Intl.NumberFormat("fr-FR").format(Math.round(n || 0)) + " FCFA";

function TreasuryPage() {
  const [s, setS] = useState<Summary | null>(null);
  const [journal, setJournal] = useState<JournalRow[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    const [summary, journalRpc] = await Promise.all([
      supabase.from("treasury_summary").select("*").maybeSingle(),
      supabase.rpc("get_commission_journal", { _limit: 100 }),
    ]);
    setS((summary.data ?? null) as Summary | null);
    setJournal(((journalRpc.data ?? []) as JournalRow[]).slice(0, 100));
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void load();
    // Rafraîchissement temps réel : tout mouvement financier met la vue à jour.
    const channel = supabase
      .channel("admin-treasury-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "wallet_transactions" },
        () => void load(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "withdrawal_requests" },
        () => void load(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payment_requests" },
        () => void load(),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => void load())
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "formation_orders" },
        () => void load(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "activation_payments" },
        () => void load(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  /** Trésorerie nette ADS : cash reçus (dépôts + activations) - cash sortis (retraits) - dettes aux membres. */
  const adsTreasury = s
    ? Number(s.total_deposits) +
      Number(s.commission_activations) -
      Number(s.total_withdrawals) -
      Number(s.total_user_balances)
    : 0;
  const canWithdraw = adsTreasury >= ADMIN_WITHDRAWAL_MIN;

  const cards = s
    ? [
        {
          label: "Soldes utilisateurs",
          value: fmt(s.total_user_balances),
          tint: "border-primary/30 bg-primary/10 text-primary",
        },
        {
          label: "Dépôts totaux",
          value: fmt(s.total_deposits),
          tint: "border-success/30 bg-success/10 text-success",
        },
        {
          label: "Retraits totaux",
          value: fmt(s.total_withdrawals),
          tint: "border-destructive/30 bg-destructive/10 text-destructive",
        },
        {
          label: "Commissions ADS",
          value: fmt(s.commission_total),
          tint: "border-amber-500/30 bg-amber-500/10 text-amber-500",
        },
        {
          label: "Paiements en attente",
          value: String(s.pending_payments),
          tint: "border-border bg-secondary/50 text-foreground",
        },
        {
          label: "Retraits en attente",
          value: String(s.pending_withdrawals),
          tint: "border-border bg-secondary/50 text-foreground",
        },
      ]
    : [];

  const commissionRows = s
    ? [
        { label: "Retraits (3 %)", value: s.commission_withdrawals },
        { label: "Transferts (1 %)", value: s.commission_transfers },
        { label: "Formations (20 %)", value: s.commission_formations },
        { label: "Ventes de produits", value: s.commission_products },
        { label: "Activations (2 000 FCFA)", value: s.commission_activations },
        { label: "ADS Pay marchands externes (3 %)", value: s.commission_merchants },
      ]
    : [];

  return (
    <div className="min-h-screen p-4 pb-24 sm:p-6">
      <div className="mb-6 flex items-center gap-1">
        <BackArrow fallback="/admin" />
        <h1 className="font-display text-2xl font-extrabold">Trésorerie</h1>
        <button
          type="button"
          onClick={() => void load()}
          disabled={refreshing}
          aria-label="Rafraîchir la trésorerie"
          className="ml-auto grid h-10 w-10 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground active:scale-95 disabled:opacity-50"
        >
          {refreshing ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <RefreshCw className="h-5 w-5" />
          )}
        </button>
      </div>

      <div className="space-y-6">
        {/* Jauge de trésorerie ADS + retrait admin */}
        <section
          aria-label="Trésorerie ADS"
          className="rounded-xl border border-border bg-card/60 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <Wallet className="h-4 w-4 text-primary" />
              Trésorerie nette ADS
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Dépôts + activations − retraits − soldes membres
            </p>
          </div>
          <p className="mt-3 font-display text-3xl font-extrabold tabular-nums text-foreground">
            {s ? fmt(adsTreasury) : "…"}
          </p>
          <div className="mt-4">
            <div
              className="h-3 overflow-hidden rounded-full bg-secondary"
              role="meter"
              aria-valuemin={0}
              aria-valuenow={Math.max(0, Math.min(adsTreasury, ADMIN_WITHDRAWAL_MIN))}
              aria-valuemax={ADMIN_WITHDRAWAL_MIN}
              aria-label="Progression vers le seuil de retrait admin"
            >
              <div
                className={`h-full rounded-full transition-all ${canWithdraw ? "bg-success" : "bg-primary"}`}
                style={{
                  width: `${Math.max(2, Math.min(100, (Math.max(0, adsTreasury) / ADMIN_WITHDRAWAL_MIN) * 100))}%`,
                }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
              <span>0 FCFA</span>
              <span>Seuil de retrait admin : {fmt(ADMIN_WITHDRAWAL_MIN)}</span>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <a
              href={`https://wa.me/22787379715?text=${encodeURIComponent(
                `Demande de retrait de trésorerie ADS : ${fmt(adsTreasury)} (minimum ${fmt(ADMIN_WITHDRAWAL_MIN)}).`,
              )}`}
              target="_blank"
              rel="noreferrer"
              aria-disabled={!canWithdraw}
              onClick={(e) => {
                if (!canWithdraw) e.preventDefault();
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold transition active:scale-95 ${
                canWithdraw
                  ? "bg-primary text-primary-foreground hover:bg-primary/90"
                  : "cursor-not-allowed border border-border bg-secondary text-muted-foreground"
              }`}
            >
              Retirer vers {ADMIN_WITHDRAWAL_WHATSAPP}
            </a>
            <p className="text-[11px] text-muted-foreground">
              {canWithdraw
                ? "Seuil atteint : le retrait administrateur est possible."
                : `Retrait admin possible à partir de ${fmt(ADMIN_WITHDRAWAL_MIN)}.`}
            </p>
          </div>
        </section>

        {/* Vue d'ensemble */}
        {!s ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((c) => (
              <div key={c.label} className={`rounded-xl border p-5 ${c.tint}`}>
                <p className="text-sm opacity-90">{c.label}</p>
                <p className="mt-2 text-2xl font-bold tabular-nums">{c.value}</p>
              </div>
            ))}
          </div>
        )}

        {/* Commissions ADS par source */}
        {s && (
          <section
            aria-label="Commissions ADS par source"
            className="rounded-xl border border-border bg-card/60 p-5"
          >
            <h2 className="text-sm font-bold">Commissions ADS par source</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="pb-2 pr-4">Source</th>
                    <th className="pb-2 pr-4">Taux</th>
                    <th className="pb-2 text-right">Part ADS cumulée</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {commissionRows.map((r) => (
                    <tr key={r.label}>
                      <td className="py-2.5 pr-4 font-medium">{r.label.split(" (")[0]}</td>
                      <td className="py-2.5 pr-4 text-muted-foreground">
                        {r.label.includes("(") ? r.label.slice(r.label.indexOf("(")) : "—"}
                      </td>
                      <td className="py-2.5 text-right font-semibold tabular-nums text-foreground">
                        {fmt(Number(r.value))}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-border">
                    <td className="py-2.5 pr-4 font-bold" colSpan={2}>
                      Total commissions ADS
                    </td>
                    <td className="py-2.5 text-right font-display text-lg font-extrabold tabular-nums text-primary">
                      {fmt(s.commission_total)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
              ADS Pay marchands externes (3 %) : la ligne s'alimentera dès l'activation des
              paiements chez les marchands partenaires.
            </p>
          </section>
        )}

        {/* Journal détaillé des commissions */}
        <section
          aria-label="Journal des commissions"
          className="rounded-xl border border-border bg-card/60 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold">Journal détaillé des commissions</h2>
            <span className="text-[11px] text-muted-foreground">
              Temps réel · 100 dernières lignes
            </span>
          </div>
          {journal === null ? (
            <p className="mt-4 text-sm text-muted-foreground">Chargement du journal…</p>
          ) : journal.length === 0 ? (
            <p className="mt-4 rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Aucune commission enregistrée pour le moment.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="pb-2 pr-4">Date</th>
                    <th className="pb-2 pr-4">Source</th>
                    <th className="pb-2 pr-4 text-right">Montant brut</th>
                    <th className="pb-2 pr-4 text-right">Part ADS</th>
                    <th className="pb-2">Membre</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {journal.map((j, i) => (
                    <tr key={`${j.member_id}-${i}`}>
                      <td className="py-2.5 pr-4 whitespace-nowrap text-muted-foreground">
                        {new Date(j.created_at).toLocaleString("fr-FR", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </td>
                      <td className="py-2.5 pr-4 font-medium">{j.source}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">{fmt(Number(j.brut))}</td>
                      <td className="py-2.5 pr-4 text-right font-semibold tabular-nums text-primary">
                        {fmt(Number(j.ads_share))}
                      </td>
                      <td className="py-2.5 truncate">{j.member_label}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
