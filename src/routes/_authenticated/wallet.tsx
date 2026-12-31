import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { generateReceipt } from "@/lib/receipt";
import { BackArrow } from "@/components/BackArrow";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Loader2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/wallet")({
  head: () => ({
    meta: [{ title: "Mon portefeuille — ADS Niger" }, { name: "robots", content: "noindex" }],
  }),
  component: WalletPage,
});

interface Wallet {
  balance: number;
  total_earned: number;
  total_withdrawn: number;
  currency: string;
}
interface Tx {
  id: string;
  type: string;
  status: string;
  amount: number;
  description: string | null;
  created_at: string;
}

/** Types d'opération traduits en français (repli : libellé brut). */
const TYPE_LABELS: Record<string, string> = {
  deposit: "Dépôt",
  withdrawal: "Retrait",
  transfer: "Transfert",
  transfert: "Transfert",
  transfert_recu: "Transfert reçu",
  sale: "Vente",
  purchase: "Achat",
  formation: "Achat formation",
  formation_sale: "Vente formation",
  commission: "Commission",
  referral: "Parrainage",
  parrainage: "Parrainage",
  bonus: "Bonus",
  adjustment: "Ajustement",
  fee: "Frais",
  refund: "Remboursement",
};

/** Statuts traduits en français. */
const STATUS_LABELS: Record<string, string> = {
  pending: "En attente",
  completed: "Terminé",
  failed: "Échoué",
  reversed: "Annulé",
};

function statusTone(status: string): string {
  if (status === "completed") return "text-success";
  if (status === "pending") return "text-amber-400";
  if (status === "failed") return "text-destructive";
  if (status === "reversed") return "text-muted-foreground";
  return "text-muted-foreground";
}

function WalletPage() {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [tx, setTx] = useState<Tx[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const [{ data: w }, { data: t }] = await Promise.all([
      supabase
        .from("wallets")
        .select("balance,total_earned,total_withdrawn,currency")
        .eq("user_id", u.user.id)
        .maybeSingle(),
      supabase
        .from("wallet_transactions")
        .select("id,type,status,amount,description,created_at")
        .eq("user_id", u.user.id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    setWallet(w as Wallet | null);
    setTx((t ?? []) as Tx[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const fmt = (n: number) => `${Number(n).toLocaleString("fr-FR")} FCFA`;

  return (
    <div className="min-h-screen bg-background pb-24 text-foreground">
      <div className="mx-auto max-w-4xl px-4 py-8">
        <div className="mb-6 flex items-center gap-1">
          <BackArrow />
          <h1 className="font-display text-2xl font-extrabold">Mon portefeuille</h1>
        </div>

        {/* Soldes */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Stat label="Solde" value={loading ? "…" : fmt(wallet?.balance ?? 0)} accent />
          <Stat label="Total gagné" value={loading ? "…" : fmt(wallet?.total_earned ?? 0)} />
          <Stat label="Total retiré" value={loading ? "…" : fmt(wallet?.total_withdrawn ?? 0)} />
        </div>

        {/* Actions directes vers les circuits dédiés (dépôt, retrait, transfert) */}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Link
            to="/depot"
            className="flex items-center justify-center gap-2 rounded-lg bg-wallet-deposit px-5 py-3 text-sm font-bold text-wallet-deposit-foreground shadow-elegant transition hover:opacity-90 active:scale-95"
          >
            <ArrowDownLeft className="h-4 w-4" />
            Recharger mon solde
          </Link>
          <Link
            to="/retrait"
            className="flex items-center justify-center gap-2 rounded-lg bg-hero px-5 py-3 text-sm font-bold text-primary-foreground shadow-elegant transition hover:opacity-90 active:scale-95"
          >
            <ArrowUpRight className="h-4 w-4" />
            Demander un retrait
          </Link>
          <Link
            to="/transfert"
            search={{ to: undefined }}
            className="flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-5 py-3 text-sm font-bold text-foreground transition hover:border-primary/60 active:scale-95"
          >
            <ArrowLeftRight className="h-4 w-4" />
            Transférer à un membre
          </Link>
        </div>

        <h2 className="mb-3 mt-10 font-display text-lg font-bold">Historique</h2>
        {loading ? (
          <div className="flex items-center justify-center rounded-xl border border-dashed border-border p-10 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Chargement de l'historique…
          </div>
        ) : tx.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Aucune transaction pour le moment. Rechargez votre portefeuille pour commencer.
          </div>
        ) : (
          <div className="divide-y divide-border/60 rounded-xl border border-border bg-card/60">
            {tx.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">
                    {t.description ?? TYPE_LABELS[t.type?.toLowerCase()] ?? t.type}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(t.created_at).toLocaleString("fr-FR")} ·{" "}
                    <span className={statusTone(t.status)}>
                      {STATUS_LABELS[t.status] ?? t.status}
                    </span>
                  </div>
                </div>
                <div
                  className={`whitespace-nowrap font-semibold tabular-nums ${Number(t.amount) >= 0 ? "text-success" : "text-destructive"}`}
                >
                  {Number(t.amount) >= 0 ? "+" : ""}
                  {Number(t.amount).toLocaleString("fr-FR")} FCFA
                </div>
                <button
                  onClick={() =>
                    generateReceipt({
                      kind:
                        t.type === "deposit"
                          ? "deposit"
                          : t.type === "withdrawal"
                            ? "withdrawal"
                            : "transaction",
                      id: t.id,
                      date: t.created_at,
                      amount: Math.abs(Number(t.amount)),
                      status: STATUS_LABELS[t.status] ?? t.status,
                      description: t.description,
                      method: t.type,
                    })
                  }
                  title="Télécharger le reçu PDF"
                  className="shrink-0 rounded-md border border-border px-2.5 py-1 text-xs font-semibold transition hover:bg-muted active:scale-95"
                >
                  Reçu
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div
      className={`rounded-xl border border-border p-5 ${accent ? "bg-hero text-primary-foreground" : "bg-background/60"}`}
    >
      <div
        className={`text-[11px] uppercase tracking-widest ${accent ? "text-primary-foreground/80" : "text-muted-foreground"}`}
      >
        {label}
      </div>
      <div className="mt-2 font-display text-2xl font-extrabold tabular-nums">{value}</div>
    </div>
  );
}
