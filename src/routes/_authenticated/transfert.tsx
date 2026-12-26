import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { celebrate } from "@/components/motion";
import { ArrowLeft, Loader2, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/_authenticated/transfert")({ component: TransfertPage });

const FEE = 0.01;

function TransfertPage() {
  const navigate = useNavigate();
  const [balance, setBalance] = useState(0);
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: u }) => {
      if (!u.user) return;
      supabase.from("wallets").select("balance").eq("user_id", u.user.id).maybeSingle()
        .then(({ data }) => setBalance(Number(data?.balance ?? 0)));
    });
  }, []);

  const amt = Number(amount) || 0;
  const fee = Math.round(amt * FEE);
  const net = amt - fee;

  async function submit() {
    if (amt < 1000) return toast.error("Montant minimum : 1 000 FCFA");
    if (amt > balance) return toast.error("Solde insuffisant");
    if (!recipient.trim()) return toast.error("Destinataire obligatoire");
    setLoading(true);
    const { error, data } = await supabase.rpc("transfer_funds", {
      _recipient: recipient.trim(), _amount: amt,
    });
    setLoading(false);
    if (error) return toast.error(error.message);
    if ((data as { ok?: boolean })?.ok) {
      celebrate(); toast.success("Transfert envoyé");
      navigate({ to: "/wallet" });
    }
  }

  return (
    <div className="min-h-screen px-4 py-6 max-w-2xl mx-auto">
      <Link to="/dashboard" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Retour
      </Link>
      <h1 className="mt-4 font-display text-3xl font-extrabold">Transférer de l'argent</h1>

      <div className="mt-4 rounded-2xl bg-gradient-to-br from-purple-600 to-purple-800 p-5 text-white">
        <div className="text-xs uppercase tracking-widest opacity-80">Solde disponible</div>
        <div className="mt-1 text-3xl font-extrabold">{balance.toLocaleString("fr-FR")} FCFA</div>
      </div>

      <div className="mt-6 space-y-4">
        <div>
          <label className="text-sm font-semibold">Destinataire (email ou téléphone)</label>
          <input value={recipient} onChange={(e) => setRecipient(e.target.value)}
            placeholder="email@exemple.com ou +225 07 XX XX XX XX"
            className="mt-2 w-full rounded-xl border border-border bg-card px-4 py-3" />
        </div>

        <div>
          <label className="text-sm font-semibold">Montant (FCFA)</label>
          <input type="number" inputMode="numeric" min={1000} value={amount} onChange={(e) => setAmount(e.target.value)}
            placeholder="Ex: 5000" className="mt-2 w-full rounded-xl border border-border bg-card px-4 py-3 text-lg font-bold" />
          <div className="mt-1 text-xs text-muted-foreground">Minimum 1 000 FCFA</div>
        </div>

        {amt > 0 && (
          <div className="rounded-xl border border-border bg-card/60 p-4 text-sm space-y-1">
            <Row label="Montant" value={`${amt.toLocaleString("fr-FR")} FCFA`} />
            <Row label={`Frais (${FEE * 100}%)`} value={`-${fee.toLocaleString("fr-FR")} FCFA`} tone="warn" />
            <div className="border-t border-border pt-2 mt-2">
              <Row label="Reçu par le destinataire" value={`${net.toLocaleString("fr-FR")} FCFA`} tone="ok" bold />
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 text-xs text-emerald-400">
          <ShieldCheck className="h-4 w-4" /> Transfert instantané — Vérifiez le destinataire
        </div>

        <button onClick={submit} disabled={loading || amt < 1000 || amt > balance}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-700 py-4 text-base font-extrabold text-white shadow-elegant disabled:opacity-50">
          {loading ? <><Loader2 className="h-5 w-5 animate-spin" /> Envoi sécurisé en cours…</> : "Envoyer"}
        </button>
      </div>
    </div>
  );
}

function Row({ label, value, tone, bold }: { label: string; value: string; tone?: "ok" | "warn"; bold?: boolean }) {
  const color = tone === "ok" ? "text-emerald-400" : tone === "warn" ? "text-orange-400" : "";
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className={`${color} ${bold ? "font-extrabold text-base" : "font-semibold"}`}>{value}</span>
    </div>
  );
}
