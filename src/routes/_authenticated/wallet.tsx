import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { generateReceipt } from "@/lib/receipt";

export const Route = createFileRoute("/_authenticated/wallet")({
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

function WalletPage() {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [tx, setTx] = useState<Tx[]>([]);

  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const [{ data: w }, { data: t }] = await Promise.all([
      supabase.from("wallets").select("balance,total_earned,total_withdrawn,currency").eq("user_id", u.user.id).maybeSingle(),
      supabase.from("wallet_transactions").select("id,type,status,amount,description,created_at").eq("user_id", u.user.id).order("created_at", { ascending: false }).limit(50),
    ]);
    setWallet(w as Wallet | null);
    setTx((t ?? []) as Tx[]);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function requestWithdrawal() {
    const raw = prompt("Montant à retirer (FCFA) :");
    if (!raw) return;
    const amount = Number(raw);
    if (isNaN(amount) || amount <= 0) return toast.error("Montant invalide");
    const method = prompt("Méthode (mobile_money, bank, etc.) :", "mobile_money") ?? "mobile_money";
    const destination = prompt("Numéro / destination :");
    if (!destination) return;
    const { error } = await supabase.rpc("request_withdrawal", { _amount: amount, _method: method, _destination: destination });
    if (error) return toast.error(error.message);
    toast.success("Demande de retrait envoyée");
    load();
  }

  async function requestDeposit() {
    const raw = prompt("Montant déposé (FCFA) :");
    if (!raw) return;
    const amount = Number(raw);
    if (isNaN(amount) || amount <= 0) return toast.error("Montant invalide");
    const reference = prompt("Référence Yelen Pay :");
    if (!reference) return;
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const { error } = await supabase.from("payment_requests").insert({
      user_id: u.user.id, amount, reference, method: "yelen_pay",
    });
    if (error) return toast.error(error.message);
    toast.success("Paiement soumis, en attente de validation admin");
    load();
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-display text-2xl font-extrabold">Mon portefeuille</h1>
        <Link to="/dashboard" className="text-sm text-muted-foreground hover:underline">← Tableau de bord</Link>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <Stat label="Solde" value={`${Number(wallet?.balance ?? 0).toLocaleString("fr-FR")} FCFA`} accent />
        <Stat label="Total gagné" value={`${Number(wallet?.total_earned ?? 0).toLocaleString("fr-FR")} FCFA`} />
        <Stat label="Total retiré" value={`${Number(wallet?.total_withdrawn ?? 0).toLocaleString("fr-FR")} FCFA`} />
      </div>

      <div className="mt-6 flex gap-3 flex-wrap">
        <button onClick={requestDeposit} className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white">
          + Déclarer un dépôt Yelen Pay
        </button>
        <button onClick={requestWithdrawal} className="rounded-lg bg-hero px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant">
          Demander un retrait
        </button>
      </div>

      <h2 className="font-display text-lg font-bold mt-10 mb-3">Historique</h2>
      {tx.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Aucune transaction
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card/60 divide-y divide-border/60">
          {tx.map((t) => (
            <div key={t.id} className="flex items-center justify-between p-3 text-sm gap-3">
              <div className="min-w-0 flex-1">
                <div className="font-medium capitalize truncate">{t.description ?? t.type}</div>
                <div className="text-xs text-muted-foreground">
                  {new Date(t.created_at).toLocaleString("fr-FR")} · {t.status}
                </div>
              </div>
              <div className={`font-semibold whitespace-nowrap ${Number(t.amount) >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                {Number(t.amount) >= 0 ? "+" : ""}{Number(t.amount).toLocaleString("fr-FR")} FCFA
              </div>
              <button
                onClick={() => generateReceipt({
                  kind: t.type === "deposit" ? "deposit" : t.type === "withdrawal" ? "withdrawal" : "transaction",
                  id: t.id,
                  date: t.created_at,
                  amount: Math.abs(Number(t.amount)),
                  status: t.status,
                  description: t.description,
                  method: t.type,
                })}
                title="Télécharger le reçu PDF"
                className="rounded-md border border-border px-2.5 py-1 text-xs font-semibold hover:bg-muted transition"
              >
                📄 Reçu
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`rounded-xl border border-border p-5 ${accent ? "bg-hero text-primary-foreground" : "bg-background/60"}`}>
      <div className={`text-[11px] uppercase tracking-widest ${accent ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{label}</div>
      <div className="mt-2 font-display text-2xl font-extrabold">{value}</div>
    </div>
  );
}
