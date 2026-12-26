import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { celebrate } from "@/components/motion";
import { ArrowLeft, CircleDollarSign, CreditCard, Loader2, ShieldCheck, Smartphone, Waves } from "lucide-react";
import { SaspayCard } from "@/components/SaspayCard";

export const Route = createFileRoute("/_authenticated/depot")({ component: DepotPage });

const METHODS = [
  { id: "yelen_pay", label: "Yelen Pay", icon: CreditCard, color: "from-orange-500 to-red-600" },
  { id: "orange_money", label: "Orange Money", icon: Smartphone, color: "from-orange-400 to-orange-600" },
  { id: "mtn", label: "MTN Mobile Money", icon: Smartphone, color: "from-yellow-400 to-yellow-600" },
  { id: "wave", label: "Wave", icon: Waves, color: "from-blue-400 to-blue-600" },
  { id: "kkiapay", label: "Kkiapay", icon: CircleDollarSign, color: "from-emerald-400 to-emerald-600" },
];
const FEE = 0.04;

function DepotPage() {
  const navigate = useNavigate();
  const [balance, setBalance] = useState(0);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("yelen_pay");
  const [reference, setReference] = useState("");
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
    if (amt < 1500) return toast.error("Montant minimum : 1 500 FCFA");
    if (!reference.trim()) return toast.error("Référence obligatoire");
    setLoading(true);
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { setLoading(false); return; }
    const { error } = await supabase.from("payment_requests").insert({
      user_id: u.user.id, amount: amt, reference: reference.trim(), method,
    });
    setLoading(false);
    if (error) return toast.error(error.message);
    celebrate(); toast.success("Dépôt soumis. Validation admin sous 24h");
    navigate({ to: "/wallet" });
  }

  return (
    <div className="min-h-screen px-4 py-6 max-w-2xl mx-auto">
      <Link to="/dashboard" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Retour
      </Link>
      <h1 className="mt-4 font-display text-3xl font-extrabold">Déposer de l'argent</h1>

      <div className="mt-4 rounded-2xl bg-gradient-to-br from-orange-600 to-orange-800 p-5 text-white">
        <div className="text-xs uppercase tracking-widest opacity-80">Solde actuel</div>
        <div className="mt-1 text-3xl font-extrabold">{balance.toLocaleString("fr-FR")} FCFA</div>
      </div>

      <SaspayCard />

      <div className="mt-8 text-xs font-bold uppercase tracking-widest text-muted-foreground">Ou dépôt manuel (validation admin)</div>
      <div className="mt-3 space-y-4">
        <div>
          <label className="text-sm font-semibold">Montant (FCFA)</label>
          <input type="number" inputMode="numeric" min={1500} value={amount} onChange={(e) => setAmount(e.target.value)}
            placeholder="Ex: 5000" className="mt-2 w-full rounded-xl border border-border bg-card px-4 py-3 text-lg font-bold" />
          <div className="mt-1 text-xs text-muted-foreground">Minimum 1 500 FCFA</div>
        </div>

        <div>
          <label className="text-sm font-semibold">Moyen de paiement</label>
          <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-2">
            {METHODS.map((m) => (
              <button key={m.id} onClick={() => setMethod(m.id)}
                className={`rounded-xl p-3 text-left transition ${method === m.id ? `bg-gradient-to-br ${m.color} text-white shadow-elegant` : "border border-border bg-card/60 hover:border-gold/60"}`}>
                <div className="grid place-items-center"><m.icon className="h-6 w-6" /></div>
                <div className="text-xs font-semibold mt-1">{m.label}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-sm font-semibold">Référence de la transaction</label>
          <input value={reference} onChange={(e) => setReference(e.target.value)}
            placeholder="Numéro / ID de transaction" className="mt-2 w-full rounded-xl border border-border bg-card px-4 py-3" />
        </div>

        {amt > 0 && (
          <div className="rounded-xl border border-border bg-card/60 p-4 text-sm space-y-1">
            <Row label="Montant" value={`${amt.toLocaleString("fr-FR")} FCFA`} />
            <Row label={`Frais (${FEE * 100}%)`} value={`-${fee.toLocaleString("fr-FR")} FCFA`} tone="warn" />
            <div className="border-t border-border pt-2 mt-2">
              <Row label="Crédité au wallet" value={`${net.toLocaleString("fr-FR")} FCFA`} tone="ok" bold />
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 text-xs text-emerald-400">
          <ShieldCheck className="h-4 w-4" /> Paiement sécurisé — Transactions cryptées SSL
        </div>

        <button onClick={submit} disabled={loading || amt < 1500}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-700 py-4 text-base font-extrabold text-white shadow-elegant disabled:opacity-50">
          {loading ? <><Loader2 className="h-5 w-5 animate-spin" /> Traitement sécurisé en cours…</> : "Confirmer le dépôt"}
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
