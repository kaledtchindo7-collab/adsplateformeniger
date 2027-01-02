import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Smartphone } from "lucide-react";
import { startSaspayDeposit, checkSaspayDeposit, confirmSaspayDepositOtp, retrySaspayDeposit } from "@/lib/saspay.functions";
import { useSaspayOptions } from "@/hooks/use-saspay-options";

const QUICK = [1500, 5000, 10000, 25000];

export function SaspayCard() {
  const start = useServerFn(startSaspayDeposit);
  const check = useServerFn(checkSaspayDeposit);
  const confirmOtp = useServerFn(confirmSaspayDepositOtp);
  const retry = useServerFn(retrySaspayDeposit);
  const options = useSaspayOptions();
  const [amount, setAmount] = useState(5000);
  const [phone, setPhone] = useState("+227");
  const [busy, setBusy] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [otp, setOtp] = useState("");

  const pay = async () => {
    if (amount < 1500) return toast.error("Minimum 1 500 FCFA");
    if (!/^\+?[0-9]{8,15}$/.test(phone)) return toast.error("Saisissez le numéro international, par exemple +227…");
    if (!options.network) return toast.error("Aucun opérateur actif n'est disponible pour ce pays");
    setBusy(true);
    try {
      const r = await start({ data: { amount, phone, country: options.country, network: options.network } });
      if (!r.ok) return toast.error(r.error);
      setPendingId(r.id);
      if (r.checkoutUrl) window.location.assign(r.checkoutUrl);
      else toast.success("Validez sur votre téléphone, puis touchez « Vérifier ».");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur de paiement");
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (!pendingId) return;
    setBusy(true);
    try {
      const r = await check({ data: { id: pendingId } });
      const s = String(r.status).toUpperCase();
      if (s === "SUCCESS") { toast.success("Dépôt confirmé, solde crédité !"); setPendingId(null); setTimeout(() => location.reload(), 800); }
      else if (["FAILED", "CANCELLED", "EXPIRED", "REJECTED"].includes(s)) { toast.error("Paiement non abouti"); setPendingId(null); }
      else if (s === "VERIFICATION_FAILED") toast.error("Contrôle de sécurité non conforme : aucun crédit n'a été effectué.");
      else toast.info("Paiement encore en attente, réessayez dans un instant.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Vérification impossible");
    } finally {
      setBusy(false);
    }
  };

  const submitOtp = async () => {
    if (!pendingId || !/^[0-9]{4,8}$/.test(otp)) return toast.error("Saisissez le code reçu par SMS");
    setBusy(true);
    try {
      const r = await confirmOtp({ data: { id: pendingId, otp } });
      if (!r.ok) return toast.error(r.error);
      setOtp("");
      toast.success("Code transmis. Vous pouvez maintenant vérifier le paiement.");
    } finally { setBusy(false); }
  };

  const retryPayment = async () => {
    if (!pendingId || !options.network) return;
    setBusy(true);
    try {
      const r = await retry({ data: { id: pendingId, method: options.network } });
      if (!r.ok) return toast.error(r.error);
      if (r.checkoutUrl) window.location.assign(r.checkoutUrl);
      else toast.success("Nouvelle demande envoyée sur votre téléphone.");
    } finally { setBusy(false); }
  };

  return (
    <div className="mt-6 rounded-2xl border border-primary/40 bg-card p-5">
      <div className="flex items-center gap-2 font-bold"><Smartphone className="h-5 w-5 text-primary" /> Dépôt Mobile Money · SasPay</div>
      <p className="mt-1 text-xs text-muted-foreground">Seuls les pays et opérateurs réellement actifs sur ADS sont proposés.</p>
      <div className="mt-4 grid grid-cols-4 gap-2">
        {QUICK.map((q) => (
          <button key={q} type="button" onClick={() => setAmount(q)}
            className={`rounded-xl border px-2 py-2 text-sm font-bold ${amount === q ? "border-primary bg-primary/15 text-primary" : "border-border"}`}>
            {q.toLocaleString("fr-FR")}
          </button>
        ))}
      </div>
      <input aria-label="Montant du dépôt" type="number" inputMode="numeric" min={1500} value={amount} onChange={(e) => setAmount(Number(e.target.value))}
        className="mt-3 w-full rounded-xl border border-border bg-background px-4 py-3 text-lg font-bold" />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold">Pays
          <select aria-label="Pays de paiement" value={options.country} onChange={(e) => options.changeCountry(e.target.value)} disabled={options.loading}
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-3 text-sm">
            {options.countries.map((c) => <option key={c.code} value={c.code}>{c.name} · {c.currency}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold">Opérateur
          <select aria-label="Opérateur de paiement" value={options.network} onChange={(e) => options.setNetwork(e.target.value)}
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-3 text-sm">
            {options.availableMethods.length === 0 && <option value="">Aucun opérateur disponible</option>}
            {options.availableMethods.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </label>
      </div>
      <input aria-label="Numéro Mobile Money" type="tel" inputMode="tel" maxLength={16} placeholder="Ex : +227 87 00 00 00" value={phone}
        onChange={(e) => setPhone(e.target.value.replace(/[^0-9+]/g, ""))}
        className="mt-3 w-full rounded-xl border border-border bg-background px-4 py-3" />
      <button type="button" disabled={busy || !options.network} onClick={pay}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 font-bold text-primary-foreground disabled:opacity-60">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} Payer {amount.toLocaleString("fr-FR")} FCFA
      </button>
      {pendingId && (
        <div className="mt-4 space-y-3 rounded-xl border border-border bg-background/50 p-3">
          <div className="text-sm font-semibold">Paiement en attente</div>
          <div className="flex gap-2">
            <input aria-label="Code OTP" inputMode="numeric" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 8))} placeholder="Code SMS (si demandé)"
              className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            <button type="button" disabled={busy} onClick={submitOtp} className="rounded-lg border border-border px-3 text-sm font-semibold disabled:opacity-50">Confirmer</button>
          </div>
          <button type="button" disabled={busy} onClick={verify}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-primary py-3 font-bold text-primary disabled:opacity-60">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Vérifier mon paiement
          </button>
          <button type="button" disabled={busy || !options.network} onClick={retryPayment}
            className="w-full rounded-xl border border-border py-2 text-sm font-semibold disabled:opacity-60">Réessayer avec l'opérateur sélectionné</button>
        </div>
      )}
    </div>
  );
}
