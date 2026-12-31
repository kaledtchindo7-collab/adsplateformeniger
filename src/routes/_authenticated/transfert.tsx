import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { celebrate } from "@/components/motion";
import {
  ArrowLeft,
  ArrowRight,
  ScanLine,
  BadgeCheck,
  ShieldCheck,
  Loader2,
  Check,
  Download,
  ArrowLeftRight,
} from "lucide-react";
import { QrScanner } from "@/components/QrScanner";
import { generateReceipt } from "@/lib/receipt";
import { sendTransferEmails } from "@/lib/member-emails.functions";

export const Route = createFileRoute("/_authenticated/transfert")({
  validateSearch: (search: Record<string, unknown>) => ({
    to: typeof search.to === "string" ? search.to : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Transférer de l'argent — ADS Niger" },
      {
        name: "description",
        content:
          "Transfert sécurisé par identifiant ADS ou QR : confirmation du destinataire, code PIN et reçu.",
      },
    ],
  }),
  component: TransfertPage,
});

const FEE = 0.01;
const MIN = 1000;

interface Recipient {
  member_id: string;
  ads_id: string;
  full_name: string;
  avatar_url: string | null;
  phone_masked: string | null;
  badge_verified: boolean;
}

interface TransferResult {
  ok: boolean;
  id: string;
  balance: number;
  fee: number;
  net: number;
  recipient_id: string;
  recipient_name: string;
  recipient_ads_id: string;
}

type Step = 1 | 2 | 3 | 4 | 5 | 6;

function TransfertPage() {
  const navigate = useNavigate();
  const { to } = useSearch({ from: "/_authenticated/transfert" });
  const [step, setStep] = useState<Step>(1);
  const [balance, setBalance] = useState(0);
  const [identifier, setIdentifier] = useState(to ?? "");
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [amount, setAmount] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [result, setResult] = useState<TransferResult | null>(null);
  const sendTransferMail = useServerFn(sendTransferEmails);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: u }) => {
      if (!u.user) return;
      supabase
        .from("wallets")
        .select("balance")
        .eq("user_id", u.user.id)
        .maybeSingle()
        .then(({ data }) => setBalance(Number(data?.balance ?? 0)));
    });
  }, []);

  const amt = Math.trunc(Number(amount) || 0);
  const fee = Math.round(amt * FEE);
  const net = amt - fee;

  async function lookup(idValue?: string) {
    const value = (idValue ?? identifier).trim();
    if (!value) return toast.error("Saisissez l'identifiant ADS du destinataire (ex. ADS-00004)");
    setBusy(true);
    try {
      // RPC présente après la migration 20261228090000 : les types générés ne la connaissent pas encore.
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-expect-error types à régénérer après application de la migration
      const { data, error } = await supabase.rpc("lookup_ads_member", { _identifier: value });
      if (error) throw new Error(error.message);
      const r = data as unknown as Recipient;
      setRecipient(r);
      setIdentifier(r.ads_id);
      setStep(2);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Recherche impossible");
    } finally {
      setBusy(false);
    }
  }

  function onScan(value: string) {
    let id = value.trim();
    try {
      const url = new URL(id);
      const param = url.searchParams.get("to");
      if (param) id = param;
    } catch {
      /* pas une URL : identifiant brut */
    }
    setIdentifier(id);
    void lookup(id);
  }

  function goAmount() {
    if (amt < MIN) return toast.error(`Montant minimum : ${MIN.toLocaleString("fr-FR")} FCFA`);
    if (amt > balance) return toast.error("Solde insuffisant");
    setStep(4);
  }

  async function submit() {
    if (!recipient || busy) return;
    if (!/^[0-9]{4}$/.test(pin)) return toast.error("Saisissez votre code PIN à 4 chiffres");
    setBusy(true);
    try {
      // RPC présente après la migration 20261228090000 : les types générés ne la connaissent pas encore.
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-expect-error types à régénérer après application de la migration
      const { data, error } = await supabase.rpc("transfer_funds_secure", {
        _to_member: recipient.ads_id,
        _amount: amt,
        _pin: pin,
      });
      if (error) throw new Error(error.message);
      const res = data as unknown as TransferResult;
      if (!res?.ok) throw new Error("Transfert refusé. Réessayez.");
      setResult(res);
      setBalance(Number(res.balance));
      setPin("");
      setStep(6);
      celebrate();
      // Emails expéditeur + destinataire — meilleure effort, jamais bloquant.
      void sendTransferMail({
        data: {
          recipientId: res.recipient_id,
          recipientName: res.recipient_name,
          amount: amt,
          fee: Number(res.fee),
        },
      }).catch(() => {});
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Transfert impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  async function downloadReceipt() {
    if (!recipient || !result) return;
    await generateReceipt({
      kind: "transfer",
      id: result.id,
      date: new Date(),
      amount: amt,
      status: "completed",
      destination: `${recipient.full_name} (${recipient.ads_id})`,
      method: "Wallet ADS",
      description: `Transfert vers ${recipient.ads_id}`,
      fees: result.fee,
      net: result.net,
      newBalance: result.balance,
    });
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-4 pb-24">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Retour à l'accueil
      </Link>

      <div className="mt-4 flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-success">Wallet ADS</p>
          <h1 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">
            Transférer de l'argent
          </h1>
        </div>
        <div className="rounded-xl border border-border bg-card px-3 py-2 text-right">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Solde</div>
          <div className="font-display text-base font-extrabold tabular-nums">
            {balance.toLocaleString("fr-FR")} FCFA
          </div>
        </div>
      </div>

      {/* Étapes 1 → 5 */}
      <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((n) => (
          <span
            key={n}
            className={`h-1.5 flex-1 rounded-full ${step > n || step === 6 ? "bg-success" : step === n ? "bg-primary" : "bg-muted"}`}
          />
        ))}
      </div>

      {/* Étape 1 : destinataire */}
      {step === 1 && (
        <section className="mt-5 space-y-4 rounded-2xl border border-border bg-card p-5">
          <div>
            <label htmlFor="dest" className="text-sm font-semibold">
              Destinataire
            </label>
            <div className="mt-2 flex gap-2">
              <div className="relative flex-1">
                <input
                  id="dest"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value.toUpperCase())}
                  placeholder="Identifiant ADS, ex. ADS-00004"
                  autoComplete="off"
                  className="w-full rounded-xl border border-border bg-background px-4 py-3 font-mono"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowScanner(true)}
                aria-label="Scanner un QR code"
                title="Scanner le QR du destinataire"
                className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-xl border border-border bg-background text-primary transition hover:border-primary/60"
              >
                <ScanLine className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Demandez l'identifiant ADS du destinataire (ADS-XXXXX) ou scannez son QR depuis son
              écran « Recevoir ».
            </p>
          </div>
          <button
            type="button"
            onClick={() => void lookup()}
            disabled={busy || !identifier.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3.5 font-bold text-primary-foreground disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {busy ? "Recherche…" : "Continuer"}
          </button>
        </section>
      )}

      {/* Étape 2 : confirmer le destinataire */}
      {step === 2 && recipient && (
        <section className="mt-5 space-y-4 rounded-2xl border border-border bg-card p-5">
          <h2 className="text-sm font-bold">Confirmez le destinataire</h2>
          <div className="flex items-center gap-3.5 rounded-xl border border-border bg-background p-3.5">
            {recipient.avatar_url ? (
              <img
                src={recipient.avatar_url}
                alt=""
                className="h-14 w-14 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#2A395C] text-lg font-extrabold text-white">
                {recipient.full_name.charAt(0).toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-bold text-foreground">{recipient.full_name}</span>
                {recipient.badge_verified && (
                  <span
                    title="Compte vérifié"
                    className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-success"
                  >
                    <BadgeCheck className="h-3.5 w-3.5" />
                    Vérifié
                  </span>
                )}
              </div>
              <div className="font-mono text-xs text-muted-foreground">{recipient.ads_id}</div>
              {recipient.phone_masked && (
                <div className="text-xs text-muted-foreground">
                  Téléphone : {recipient.phone_masked}
                </div>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setRecipient(null);
                setStep(1);
              }}
              className="rounded-xl border border-input py-3 text-sm font-semibold"
            >
              Ce n'est pas lui
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground"
            >
              Confirmer
            </button>
          </div>
        </section>
      )}

      {/* Étape 3 : montant */}
      {step === 3 && recipient && (
        <section className="mt-5 space-y-4 rounded-2xl border border-border bg-card p-5">
          <h2 className="text-sm font-bold">Montant à envoyer à {recipient.full_name}</h2>
          <input
            type="number"
            inputMode="numeric"
            min={MIN}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Ex : 5000"
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-2xl font-extrabold tabular-nums"
          />
          <div className="rounded-xl bg-muted p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Frais ({FEE * 100} %)</span>
              <span>-{fee.toLocaleString("fr-FR")} FCFA</span>
            </div>
            <div className="mt-1 flex justify-between font-bold">
              <span>Reçu par le destinataire</span>
              <span>{net.toLocaleString("fr-FR")} FCFA</span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Minimum {MIN.toLocaleString("fr-FR")} FCFA · Solde {balance.toLocaleString("fr-FR")}{" "}
            FCFA
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="rounded-xl border border-input py-3 text-sm font-semibold"
            >
              Retour
            </button>
            <button
              type="button"
              onClick={goAmount}
              className="rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground"
            >
              Continuer
            </button>
          </div>
        </section>
      )}

      {/* Étape 4 : récapitulatif */}
      {step === 4 && recipient && (
        <section className="mt-5 space-y-4 rounded-2xl border border-border bg-card p-5">
          <h2 className="text-sm font-bold">Récapitulatif</h2>
          <dl className="space-y-2 rounded-xl bg-muted p-3.5 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Destinataire</dt>
              <dd className="text-right font-semibold">
                {recipient.full_name}
                <span className="block font-mono text-xs font-normal text-muted-foreground">
                  {recipient.ads_id}
                </span>
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Montant débité</dt>
              <dd className="font-semibold">{amt.toLocaleString("fr-FR")} FCFA</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Frais ({FEE * 100} %)</dt>
              <dd className="text-primary">-{fee.toLocaleString("fr-FR")} FCFA</dd>
            </div>
            <div className="flex justify-between border-t border-border pt-2">
              <dt className="font-bold">Reçu par le destinataire</dt>
              <dd className="font-bold text-success">{net.toLocaleString("fr-FR")} FCFA</dd>
            </div>
          </dl>
          <div className="flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
            <span>Vérifiez bien l'identifiant : un transfert envoyé ne peut pas être annulé.</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="rounded-xl border border-input py-3 text-sm font-semibold"
            >
              Modifier
            </button>
            <button
              type="button"
              onClick={() => setStep(5)}
              className="rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground"
            >
              Confirmer
            </button>
          </div>
        </section>
      )}

      {/* Étape 5 : code PIN */}
      {step === 5 && recipient && (
        <section className="mt-5 space-y-4 rounded-2xl border border-border bg-card p-5">
          <h2 className="text-sm font-bold">Saisissez votre code PIN</h2>
          <input
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            placeholder="••••"
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-center text-2xl font-extrabold tracking-[0.6em]"
          />
          <p className="text-xs text-muted-foreground">
            C'est le code PIN de votre wallet. Après 3 codes faux, les transferts sont bloqués 24
            heures.
            <Link to="/parametres" className="ml-1 font-semibold text-primary underline">
              Créer ou modifier mon PIN
            </Link>
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setStep(4)}
              className="rounded-xl border border-input py-3 text-sm font-semibold"
            >
              Retour
            </button>
            <button
              type="button"
              onClick={() => void submit()}
              disabled={busy || pin.length !== 4}
              className="flex items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowLeftRight className="h-4 w-4" />
              )}
              {busy ? "Transfert en cours…" : "Valider le transfert"}
            </button>
          </div>
        </section>
      )}

      {/* Étape 6 : reçu */}
      {step === 6 && recipient && result && (
        <section className="mt-5 space-y-4 rounded-2xl border border-success/40 bg-success/10 p-5 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-success text-success-foreground">
            <Check className="h-7 w-7" />
          </span>
          <h2 className="text-lg font-bold text-success">Transfert effectué</h2>
          <dl className="mx-auto max-w-xs space-y-1.5 rounded-xl bg-card p-3.5 text-left text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Destinataire</dt>
              <dd className="font-semibold">{recipient.full_name}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Identifiant</dt>
              <dd className="font-mono">{recipient.ads_id}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Montant débité</dt>
              <dd className="font-semibold">{amt.toLocaleString("fr-FR")} FCFA</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Frais</dt>
              <dd>{result.fee.toLocaleString("fr-FR")} FCFA</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Reçu par le destinataire</dt>
              <dd className="font-semibold text-success">
                {result.net.toLocaleString("fr-FR")} FCFA
              </dd>
            </div>
            <div className="flex justify-between border-t border-border pt-1.5">
              <dt className="text-muted-foreground">Nouveau solde</dt>
              <dd className="font-bold tabular-nums">
                {Number(result.balance).toLocaleString("fr-FR")} FCFA
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Référence</dt>
              <dd className="font-mono text-xs">{String(result.id).slice(0, 8).toUpperCase()}</dd>
            </div>
          </dl>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => void downloadReceipt()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card py-3 text-sm font-semibold"
            >
              <Download className="h-4 w-4" />
              Télécharger le reçu
            </button>
            <button
              type="button"
              onClick={() => navigate({ to: "/dashboard" })}
              className="rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground"
            >
              Terminer <ArrowRight className="inline h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {showScanner && (
        <QrScanner onClose={() => setShowScanner(false)} onResult={(v) => onScan(v)} />
      )}
    </div>
  );
}
