import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Smartphone } from "lucide-react";
import { startSaspayDeposit, checkSaspayDeposit } from "@/lib/saspay.functions";

const QUICK = [1500, 5000, 10000, 25000];

export function SaspayCard() {
  const start = useServerFn(startSaspayDeposit);
  const check = useServerFn(checkSaspayDeposit);
  const [amount, setAmount] = useState(5000);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const pay = async () => {
    if (amount < 1500) return toast.error("Minimum 1 500 FCFA");
    if (!/^\d{8}$/.test(phone)) return toast.error("Numéro Airtel Niger à 8 chiffres");
    setBusy(true);
    try {
      const r = await start({ data: { amount, phone } });
      if (!r.ok) return toast.error(r.error);
      setPendingId(r.id);
      if (r.checkoutUrl) window.location.href = r.checkoutUrl;
      else toast.success("Validez le paiement sur votre téléphone Airtel, puis touchez « Vérifier ».");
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
      const r: any = await check({ data: { id: pendingId } });
      const s = String(r?.status ?? "").toUpperCase();
      if (s === "SUCCESS") { toast.success("Dépôt confirmé, solde crédité !"); setPendingId(null); setTimeout(() => location.reload(), 800); }
      else if (s === "FAILED") { toast.error("Paiement échoué"); setPendingId(null); }
      else toast.info("Paiement encore en attente, réessayez dans un instant.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Vérification impossible");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-6 rounded-2xl border border-primary/40 bg-card p-5">
      <div className="flex items-center gap-2 font-bold"><Smartphone className="h-5 w-5 text-primary" /> Dépôt automatique · Airtel Money Niger 🇳🇪</div>
      <div className="mt-4 grid grid-cols-4 gap-2">
        {QUICK.map((q) => (
          <button key={q} type="button" onClick={() => setAmount(q)}
            className={`rounded-xl border px-2 py-2 text-sm font-bold ${amount === q ? "border-primary bg-primary/15 text-primary" : "border-border"}`}>
            {q.toLocaleString("fr-FR")}
          </button>
        ))}
      </div>
      <input type="number" inputMode="numeric" min={1500} value={amount} onChange={(e) => setAmount(Number(e.target.value))}
        className="mt-3 w-full rounded-xl border border-border bg-background px-4 py-3 text-lg font-bold" />
      <input type="tel" inputMode="numeric" maxLength={8} placeholder="Numéro Airtel (8 chiffres)" value={phone}
        onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
        className="mt-3 w-full rounded-xl border border-border bg-background px-4 py-3" />
      <button type="button" disabled={busy} onClick={pay}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 font-bold text-primary-foreground disabled:opacity-60">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} Payer {amount.toLocaleString("fr-FR")} FCFA
      </button>
      {pendingId && (
        <button type="button" disabled={busy} onClick={verify}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-primary py-3 font-bold text-primary disabled:opacity-60">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Vérifier mon paiement
        </button>
      )}
    </div>
  );
}
