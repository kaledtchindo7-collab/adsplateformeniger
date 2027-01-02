import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Smartphone } from "lucide-react";
import { toast } from "sonner";
import {
  checkFormationPayment,
  confirmFormationPaymentOtp,
  retryFormationPayment,
  startFormationPayment,
} from "@/lib/formation-pay.functions";
import { useSaspayOptions } from "@/hooks/use-saspay-options";
import { fmtFcfa } from "@/lib/format";

interface Pending {
  id: string;
  token: string;
  checkoutUrl: string | null;
}

function key(formationId: string) {
  return `ads_formation_pay_${formationId}`;
}

/**
 * Paiement direct d'une formation par Mobile Money (SasPay) — membres
 * connectés uniquement. Le partage 20 % plateforme / 80 % créateur est
 * recalculé côté serveur à la confirmation (complete_formation_payment).
 */
export function FormationPayPanel({
  formationId,
  price,
  onPaid,
}: {
  formationId: string;
  price: number;
  onPaid: () => void;
}) {
  const start = useServerFn(startFormationPayment);
  const check = useServerFn(checkFormationPayment);
  const confirmOtp = useServerFn(confirmFormationPaymentOtp);
  const retry = useServerFn(retryFormationPayment);
  const options = useSaspayOptions();
  const [phone, setPhone] = useState("+227");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const timer = useRef<number | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem(key(formationId));
    if (raw) {
      try {
        setPending(JSON.parse(raw));
      } catch {
        /* ignore */
      }
    }
  }, [formationId]);

  useEffect(() => {
    if (!pending) return;
    check({ data: { id: pending.id, token: pending.token } }).then((r) => {
      setStatus(r.status);
      if (r.status === "SUCCESS") {
        localStorage.removeItem(key(formationId));
        setPending(null);
        toast.success("Formation débloquée. Bon apprentissage !");
        onPaid();
        return;
      }
    });
    let n = 0;
    timer.current = window.setInterval(async () => {
      if (++n > 36) {
        window.clearInterval(timer.current!);
        return;
      }
      const r = await check({ data: { id: pending.id, token: pending.token } });
      setStatus(r.status);
      if (r.status === "SUCCESS") {
        window.clearInterval(timer.current!);
        localStorage.removeItem(key(formationId));
        setPending(null);
        toast.success("Formation débloquée. Bon apprentissage !");
        onPaid();
      } else if (["FAILED", "CANCELLED", "EXPIRED", "REJECTED", "NOT_FOUND"].includes(r.status)) {
        window.clearInterval(timer.current!);
        localStorage.removeItem(key(formationId));
        setPending(null);
      }
    }, 5000);
    return () => {
      if (timer.current) window.clearInterval(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending?.id]);

  async function pay() {
    if (busy) return;
    if (!/^\+?[0-9]{8,15}$/.test(phone))
      return toast.error("Saisissez le numéro international, par exemple +227…");
    if (!options.network) return toast.error("Aucun opérateur actif n'est disponible pour ce pays");
    setBusy(true);
    try {
      const r = await start({
        data: { formationId, phone, country: options.country, network: options.network },
      });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      const p = { id: r.id, token: r.token, checkoutUrl: r.checkoutUrl ?? null };
      localStorage.setItem(key(formationId), JSON.stringify(p));
      setPending(p);
      setStatus("PENDING");
      if (p.checkoutUrl) window.location.assign(p.checkoutUrl);
      else toast.info("Validez le paiement sur votre téléphone, puis touchez « Vérifier ».");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur de paiement");
    } finally {
      setBusy(false);
    }
  }

  async function submitOtp() {
    if (!pending || !/^[0-9]{4,8}$/.test(otp)) return toast.error("Saisissez le code reçu par SMS");
    setBusy(true);
    try {
      const r = await confirmOtp({ data: { id: pending.id, token: pending.token, otp } });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setOtp("");
      toast.success("Code transmis à SasPay. La vérification va continuer.");
    } finally {
      setBusy(false);
    }
  }

  async function retryWithMethod() {
    if (!pending || !options.network) return;
    setBusy(true);
    try {
      const r = await retry({ data: { id: pending.id, token: pending.token, method: options.network } });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success("Nouvelle demande envoyée sans créer un second paiement.");
    } finally {
      setBusy(false);
    }
  }

  if (pending) {
    return (
      <div className="mt-3 space-y-3 rounded-xl border border-primary/40 bg-card p-3">
        <div className="flex items-center gap-2 text-sm font-bold">
          {busy && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
          Paiement Mobile Money en attente
          {status && <span className="text-xs font-normal text-muted-foreground">({status})</span>}
        </div>
        <div className="flex gap-2">
          <input
            aria-label="Code OTP"
            inputMode="numeric"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 8))}
            placeholder="Code SMS (si demandé)"
            className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void submitOtp()}
            className="rounded-lg border border-border px-3 text-sm font-semibold disabled:opacity-50"
          >
            Confirmer
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void retryWithMethod()}
            className="rounded-lg border border-border py-2 text-sm font-semibold disabled:opacity-50"
          >
            Réessayer avec l'opérateur sélectionné
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              localStorage.removeItem(key(formationId));
              setPending(null);
              setStatus(null);
            }}
            className="rounded-lg border border-border py-2 text-sm font-semibold text-muted-foreground disabled:opacity-50"
          >
            Annuler
          </button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Dès la confirmation SasPay, la formation se débloque automatiquement (80 % créateur /
          20 % plateforme).
        </p>
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-xl border border-border bg-card p-3">
      <div className="flex items-center gap-2 text-sm font-bold">
        <Smartphone className="h-4 w-4 text-primary" /> Payer par Mobile Money · SasPay
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold">
          Pays
          <select
            aria-label="Pays de paiement"
            value={options.country}
            onChange={(e) => options.changeCountry(e.target.value)}
            disabled={options.loading}
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm"
          >
            {options.countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name} · {c.currency}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold">
          Opérateur
          <select
            aria-label="Opérateur de paiement"
            value={options.network}
            onChange={(e) => options.setNetwork(e.target.value)}
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm"
          >
            {options.availableMethods.length === 0 && <option value="">Aucun opérateur disponible</option>}
            {options.availableMethods.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <input
        aria-label="Numéro Mobile Money"
        type="tel"
        inputMode="tel"
        maxLength={16}
        placeholder="Ex : +227 87 00 00 00"
        value={phone}
        onChange={(e) => setPhone(e.target.value.replace(/[^0-9+]/g, ""))}
        className="mt-3 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm"
      />
      <button
        type="button"
        disabled={busy || !options.network}
        onClick={() => void pay()}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-bold text-primary-foreground transition hover:bg-primary/90 active:scale-95 disabled:opacity-60"
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} Payer {fmtFcfa(price)} par SasPay
      </button>
    </div>
  );
}
