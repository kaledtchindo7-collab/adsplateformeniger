import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { celebrate } from "@/components/motion";
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, ShieldCheck, Smartphone, WalletCards, ShieldAlert } from "lucide-react";
import { useSaspayOptions } from "@/hooks/use-saspay-options";
import { checkSaspayWithdrawal, startSaspayWithdrawal } from "@/lib/saspay.functions";
import { WITHDRAWAL_DAILY_CAP, WITHDRAWAL_MINIMUM, withdrawalAmounts } from "@/lib/withdrawal-rules";

export const Route = createFileRoute("/_authenticated/retrait")({
  head: () => ({ meta: [
    { title: "Retrait Mobile Money — ADS Niger" },
    { name: "description", content: "Retirez votre solde ADS avec votre PIN et suivez la confirmation réelle du payout SasPay." },
    { property: "og:title", content: "Retrait Mobile Money — ADS Niger" },
    { property: "og:description", content: "Retrait sécurisé par PIN avec plafond journalier de 90 000 FCFA." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: RetraitPage,
});

function RetraitPage() {
  const start = useServerFn(startSaspayWithdrawal);
  const check = useServerFn(checkSaspayWithdrawal);
  const options = useSaspayOptions();
  const [balance, setBalance] = useState(0);
  const [amount, setAmount] = useState("1000");
  const [destination, setDestination] = useState("+227");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [needVerify, setNeedVerify] = useState(false);
  const requestId = useRef<string | null>(null);

  const loadBalance = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return;
    const { data } = await supabase.from("wallets").select("balance").eq("user_id", auth.user.id).maybeSingle();
    setBalance(Number(data?.balance ?? 0));
  }, []);

  useEffect(() => { void loadBalance(); }, [loadBalance]);

  const amt = Number(amount) || 0;
  const { fee, net } = withdrawalAmounts(amt);

  async function submit() {
    if (busy) return;
    if (amt < WITHDRAWAL_MINIMUM) return toast.error(`Montant minimum : ${WITHDRAWAL_MINIMUM.toLocaleString("fr-FR")} FCFA`);
    if (amt > WITHDRAWAL_DAILY_CAP) return toast.error("Plafond : 90 000 FCFA par jour");
    if (amt > balance) return toast.error("Solde insuffisant");
    if (!/^\+?[0-9]{8,15}$/.test(destination)) return toast.error("Saisissez le numéro international du bénéficiaire");
    if (!options.network) return toast.error("Aucun opérateur disponible pour ce pays");
    if (!/^[0-9]{4}$/.test(pin)) return toast.error("Saisissez votre PIN à 4 chiffres");
    setBusy(true);
    requestId.current ??= crypto.randomUUID();
    try {
      const result = await start({ data: { amount: amt, destination, country: options.country, method: options.network, pin, requestId: requestId.current } });
      if (!result.ok) {
        toast.error("error" in result && result.error ? result.error : "Retrait non abouti");
        if ("error" in result && /vérification d'identité/i.test(String(result.error))) setNeedVerify(true);
        if (result.status === "FAILED" || result.status === "REJECTED") requestId.current = null;
        await loadBalance();
        return;
      }
      setPendingId(result.id);
      if (result.status === "SUCCESS") {
        setConfirmed(true);
        setPin("");
        celebrate();
        toast.success("Retrait confirmé par SasPay");
        await loadBalance();
      } else {
        toast.info("message" in result && result.message ? result.message : "Payout transmis. Vérifiez son statut réel avant toute nouvelle demande.");
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Retrait momentanément indisponible";
      toast.error(msg);
      if (/vérification d'identité/i.test(msg)) setNeedVerify(true);
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    if (!pendingId || busy) return;
    setBusy(true);
    try {
      const result = await check({ data: { id: pendingId } });
      if (result.status === "SUCCESS") {
        setConfirmed(true);
        setPin("");
        celebrate();
        toast.success("Retrait confirmé par SasPay");
        await loadBalance();
      } else if (result.status === "FAILED") {
        requestId.current = null;
        setPendingId(null);
        toast.error("error" in result && result.error ? result.error : "Retrait non abouti");
        await loadBalance();
      } else if (result.status === "VERIFICATION_FAILED") {
        toast.error("error" in result && result.error ? result.error : "Vérification non conforme");
      } else {
        toast.info("Le payout est encore en cours. Aucun doublon n’a été créé.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Vérification impossible");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 pb-24">
      <Link to="/dashboard" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Retour au tableau de bord
      </Link>
      <div className="mt-5 flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-success">Payout SasPay</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold">Retirer votre solde</h1>
        </div>
        <WalletCards className="h-8 w-8 text-primary" />
      </div>

      <div className="mt-5 rounded-2xl border border-primary/30 bg-hero p-5 text-primary-foreground shadow-elegant">
        <div className="text-xs uppercase tracking-widest opacity-80">Solde disponible</div>
        <div className="mt-1 font-display text-3xl font-extrabold">{balance.toLocaleString("fr-FR")} FCFA</div>
        <div className="mt-3 text-xs opacity-80">Plafond quotidien : {WITHDRAWAL_DAILY_CAP.toLocaleString("fr-FR")} FCFA · Frais : 3 %</div>
      </div>

      {needVerify && (
        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-400/50 bg-amber-400/10 p-4">
          <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-amber-400" />
          <div>
            <h3 className="text-sm font-bold text-amber-400">Vérification d'identité requise</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Au-delà de 50 000 FCFA retirés sur 24 heures, une vérification d'identité est
              obligatoire. Envoyez votre carte d'identité (recto et verso) et un selfie : un
              administrateur les examinera en privé sous 48 h, puis le badge Vérifié débloquera
              vos retraits.
            </p>
            <Link
              to="/verification"
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground"
            >
              Vérifier mon identité <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}

      {confirmed ? (
        <section className="mt-6 rounded-2xl border border-success/40 bg-success/10 p-6 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-success" />
          <h2 className="mt-3 text-xl font-bold">Retrait confirmé</h2>
          <p className="mt-2 text-sm text-muted-foreground">SasPay a confirmé le statut, le montant net, la devise et la référence du payout.</p>
          <button onClick={() => { setConfirmed(false); setPendingId(null); requestId.current = null; setAmount("1000"); }} className="mt-5 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground">Faire un autre retrait</button>
        </section>
      ) : (
        <div className="mt-6 space-y-4">
          <label className="block text-sm font-semibold">Montant débité (FCFA)
            <input type="number" inputMode="numeric" min={WITHDRAWAL_MINIMUM} max={WITHDRAWAL_DAILY_CAP} value={amount} disabled={!!pendingId}
              onChange={(e) => { setAmount(e.target.value); requestId.current = null; }}
              className="mt-2 w-full rounded-xl border border-border bg-card px-4 py-3 text-lg font-bold" />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">Pays du bénéficiaire
              <select aria-label="Pays du retrait" value={options.country} onChange={(e) => { options.changeCountry(e.target.value); requestId.current = null; }} disabled={options.loading || !!pendingId}
                className="mt-2 w-full rounded-xl border border-border bg-card px-3 py-3 text-sm">
                {options.countries.map((c) => <option key={c.code} value={c.code}>{c.name} · {c.currency}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold">Opérateur
              <select aria-label="Opérateur du retrait" value={options.network} onChange={(e) => { options.setNetwork(e.target.value); requestId.current = null; }} disabled={!!pendingId}
                className="mt-2 w-full rounded-xl border border-border bg-card px-3 py-3 text-sm">
                {options.availableMethods.length === 0 && <option value="">Aucun opérateur disponible</option>}
                {options.availableMethods.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </label>
          </div>

          <label className="block text-sm font-semibold">Numéro Mobile Money du bénéficiaire
            <div className="relative mt-2"><Smartphone className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
              <input value={destination} disabled={!!pendingId} onChange={(e) => { setDestination(e.target.value.replace(/[^0-9+]/g, "").slice(0, 16)); requestId.current = null; }}
                inputMode="tel" placeholder="Ex : +22787000000" className="w-full rounded-xl border border-border bg-card py-3 pl-10 pr-4" />
            </div>
          </label>

          <label className="block text-sm font-semibold">PIN de retrait
            <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} disabled={!!pendingId}
              type="password" inputMode="numeric" autoComplete="off" maxLength={4} placeholder="••••"
              className="mt-2 w-full rounded-xl border border-border bg-card px-4 py-3 text-center text-xl tracking-[0.5em]" />
          </label>
          <p className="text-xs text-muted-foreground">Le PIN n’est jamais enregistré dans le navigateur. <Link to="/parametres" className="font-semibold text-primary underline">Créer ou modifier mon PIN</Link></p>

          <div className="rounded-xl border border-border bg-card/60 p-4 text-sm">
            <Row label="Montant débité" value={`${amt.toLocaleString("fr-FR")} FCFA`} />
            <Row label="Frais ADS (3 %)" value={`-${fee.toLocaleString("fr-FR")} FCFA`} tone="warn" />
            <div className="mt-2 border-t border-border pt-2"><Row label="Montant envoyé au bénéficiaire" value={`${net.toLocaleString("fr-FR")} ${options.selectedCountry.currency}`} tone="ok" bold /></div>
          </div>

          <div className="flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
            <span>Le débit est confirmé uniquement après vérification du statut réel, du montant net, de la devise et de la référence SasPay.</span>
          </div>

          {pendingId ? (
            <button onClick={verify} disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl border border-primary py-4 font-bold text-primary disabled:opacity-50">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Vérifier le payout sans créer de doublon
            </button>
          ) : (
            <button onClick={submit} disabled={busy || options.loading || !options.network || amt < WITHDRAWAL_MINIMUM || amt > balance || pin.length !== 4}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-4 text-base font-extrabold text-primary-foreground shadow-elegant disabled:opacity-50">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} {busy ? "Traitement sécurisé…" : `Confirmer le retrait de ${amt.toLocaleString("fr-FR")} FCFA`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Row({ label, value, tone, bold }: { label: string; value: string; tone?: "ok" | "warn"; bold?: boolean }) {
  const color = tone === "ok" ? "text-success" : tone === "warn" ? "text-primary" : "";
  return <div className="flex justify-between gap-4"><span className="text-muted-foreground">{label}</span><span className={`${color} ${bold ? "font-extrabold" : "font-semibold"} text-right`}>{value}</span></div>;
}
