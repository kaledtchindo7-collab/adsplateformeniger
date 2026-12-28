import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, refreshAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { celebrate } from "@/components/motion";
import {
  BadgeCheck, Check, ChevronRight, Clock, CreditCard, Loader2,
  RefreshCw, ShieldCheck, Wallet,
} from "lucide-react";
import { startAccountActivation, checkAccountActivation } from "@/lib/activation.functions";

export const Route = createFileRoute("/_authenticated/activer")({
  validateSearch: (search: Record<string, unknown>): { retour?: string } => ({
    retour: typeof search.retour === "string" ? search.retour : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Activer mon compte — ADS Niger" },
      { name: "description", content: "Activez votre compte ADS pour 2 000 FCFA via SasPay : mobile money ou carte bancaire." },
    ],
  }),
  component: ActivatePage,
});

const FRAIS_LABEL = "2 000 FCFA — paiement unique";
type Phase = "idle" | "pending" | "success" | "failed";

function ActivatePage() {
  const { user, status, loading } = useAuth();
  const navigate = useNavigate();
  const { retour } = Route.useSearch();
  const [phase, setPhase] = useState<Phase>(retour === "paiement" ? "pending" : "idle");
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mounted = useRef(true);

  // ---- Un compte déjà actif ne repaie jamais : direction le tableau de bord.
  useEffect(() => {
    if (loading) return;
    if (status === "active") {
      navigate({ to: "/dashboard" });
      return;
    }
    if (status && status !== "pending") {
      // refusé ou banni : ni paiement ni activation possible
      return;
    }
  }, [status, loading, navigate]);

  // ---- État initial : dernier paiement d'activation du membre
  const loadLatest = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from("activation_payments")
      .select("id,status,activated_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const row = data as { id: string; status: string; activated_at: string | null } | null;
    if (!mounted.current) return;
    if (!row) return;
    setPaymentId(row.id);
    if (row.activated_at || row.status === "SUCCESS") {
      setPhase("success");
      refreshAuth();
    } else if (phase !== "pending" && ["FAILED", "VERIFICATION_FAILED", "CANCELLED", "EXPIRED"].includes(row.status)) {
      setPhase("failed");
    }
  }, [user, phase]);

  useEffect(() => {
    mounted.current = true;
    void loadLatest();
    return () => {
      mounted.current = false;
      if (pollRef.current) clearInterval(pollRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // ---- Interrogation serveur : seule une relecture chez SasPay active le compte
  const poll = useCallback(async () => {
    if (!user) return;
    const res = await checkAccountActivation({ data: paymentId ? { id: paymentId } : {} });
    if (!mounted.current) return;
    if (res.id) setPaymentId(res.id);
    if (res.status === "SUCCESS") {
      if (pollRef.current) clearInterval(pollRef.current);
      setPhase("success");
      setReason(null);
      refreshAuth();
      celebrate();
    } else if (["FAILED", "VERIFICATION_FAILED", "CANCELLED", "EXPIRED"].includes(res.status)) {
      if (pollRef.current) clearInterval(pollRef.current);
      setPhase("failed");
      setReason(
        res.status === "VERIFICATION_FAILED"
          ? "Le paiement n'a pas pu être confirmé (contrôle du montant ou de la devise)."
          : null,
      );
    }
  }, [user, paymentId]);

  // ---- Écran « en attente » : sondage + temps réel
  useEffect(() => {
    if (phase !== "pending" || !user) return;
    void poll();
    pollRef.current = setInterval(() => void poll(), 6000);
    let ch: ReturnType<typeof supabase.channel> | null = null;
    if (user) {
      ch = supabase
        .channel(`activation-${user.id}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "activation_payments", filter: `user_id=eq.${user.id}` },
          () => void poll(),
        )
        .subscribe();
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
      if (ch) supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, user]);

  async function pay() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await startAccountActivation();
      if (!mounted.current) return;
      if (res.ok && "alreadyActive" in res) {
        refreshAuth();
        toast.success("Votre compte est déjà actif");
        navigate({ to: "/dashboard" });
        return;
      }
      if (res.ok) {
        if (res.checkoutUrl) {
          window.location.href = res.checkoutUrl;
          return;
        }
        toast.error("La page de paiement SasPay n'est pas disponible. Réessayez.");
        return;
      }
      toast.error(res.error || "Le paiement n'a pas pu être créé. Réessayez.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  if (loading || !user) {
    return (
      <div className="grid min-h-screen place-items-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />
      </div>
    );
  }

  // Compte refusé ou banni : pas de paiement possible
  if (status === "rejected" || status === "banned") {
    return (
      <div className="grid min-h-screen place-items-center bg-background px-4">
        <div className="w-full max-w-md rounded-2xl border border-destructive/40 bg-card p-8 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-destructive/15 text-destructive">
            <ShieldCheck className="h-7 w-7" />
          </span>
          <h1 className="mt-4 font-display text-xl font-extrabold">Inscription refusée</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Votre inscription n'a pas pu être validée. Contactez le support pour en savoir plus.
          </p>
          <a
            href="https://wa.me/22787379715"
            target="_blank"
            rel="noreferrer"
            className="mt-6 inline-flex items-center justify-center rounded-xl bg-success px-5 py-3 text-sm font-bold text-success-foreground"
          >
            Contacter le support WhatsApp
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-6 pb-24">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-primary">Inscription</p>
          <h1 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">Activer mon compte</h1>
        </div>
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-[16px] bg-[#1C2947] text-white">
          <Wallet className="h-6 w-6" />
        </div>
      </div>

      {/* ── Écran : paiement à effectuer ─────────────────────────────── */}
      {phase === "idle" && (
        <section className="mt-5 space-y-5 rounded-[24px] border border-border bg-card p-5">
          <div className="rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 p-5 text-center">
            <div className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Frais d'inscription</div>
            <div className="mt-1 font-display text-4xl font-black tabular-nums text-foreground">2 000 FCFA</div>
            <div className="mt-1 text-xs text-muted-foreground">{FRAIS_LABEL}</div>
          </div>

          <ul className="space-y-2.5 text-sm">
            {[
              "Publier et vendre vos produits dans votre boutique",
              "Envoyer et recevoir de l'argent entre membres",
              "Accéder aux formations et à la monétisation",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <span className="text-foreground">{item}</span>
              </li>
            ))}
          </ul>

          <div className="flex items-start gap-2 rounded-xl bg-muted p-3 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
            <span>
              Paiement sécurisé par SasPay — Mobile Money ou carte bancaire. Votre compte est activé
              automatiquement dès que le paiement est confirmé.
            </span>
          </div>

          <button
            type="button"
            onClick={() => void pay()}
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-4 text-base font-extrabold text-primary-foreground transition active:scale-[0.99] disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <CreditCard className="h-5 w-5" />}
            {busy ? "Création du paiement…" : "Payer 2 000 FCFA"}
          </button>
          <button
            type="button"
            onClick={() => supabase.auth.signOut().then(() => navigate({ to: "/auth" }))}
            className="w-full text-center text-xs text-muted-foreground hover:underline"
          >
            Se déconnecter
          </button>
        </section>
      )}

      {/* ── Écran : en attente ───────────────────────────────────────── */}
      {phase === "pending" && (
        <section className="mt-5 space-y-5 rounded-[24px] border border-border bg-card p-6 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-primary/15 text-primary">
            <Clock className="h-8 w-8" />
          </span>
          <div>
            <h2 className="font-display text-xl font-extrabold">Paiement en cours de vérification</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Votre compte reste « en attente » tant que le paiement des 2 000 FCFA n'est pas confirmé.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Vérification automatique du paiement…
          </div>
          <button
            type="button"
            onClick={() => void poll()}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-input bg-background px-4 py-2.5 text-sm font-semibold"
          >
            <RefreshCw className="h-4 w-4" />
            Rafraîchir maintenant
          </button>
          <button
            type="button"
            onClick={() => {
              if (pollRef.current) clearInterval(pollRef.current);
              setPhase("idle");
            }}
            className="w-full text-xs text-muted-foreground hover:underline"
          >
            Revenir au paiement
          </button>
        </section>
      )}

      {/* ── Écran : réussi ───────────────────────────────────────────── */}
      {phase === "success" && (
        <section className="mt-5 space-y-5 rounded-[24px] border border-success/40 bg-success/10 p-6 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-success text-success-foreground">
            <BadgeCheck className="h-8 w-8" />
          </span>
          <div>
            <h2 className="font-display text-xl font-extrabold text-success">Compte activé</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Le paiement de 2 000 FCFA a été confirmé par SasPay. Bienvenue sur ADS !
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              refreshAuth();
              navigate({ to: "/dashboard" });
            }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-4 text-base font-extrabold text-primary-foreground"
          >
            Aller à mon tableau de bord <ChevronRight className="h-5 w-5" />
          </button>
        </section>
      )}

      {/* ── Écran : échoué, avec « Réessayer » ───────────────────────── */}
      {phase === "failed" && (
        <section className="mt-5 space-y-5 rounded-[24px] border border-destructive/40 bg-card p-6 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-destructive/15 text-destructive">
            <ShieldCheck className="h-8 w-8" />
          </span>
          <div>
            <h2 className="font-display text-xl font-extrabold">Paiement échoué</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {reason || "Le paiement n'a pas abouti. Aucun montant n'a été débité."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPhase("idle")}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-4 text-base font-extrabold text-primary-foreground"
          >
            <RefreshCw className="h-5 w-5" /> Réessayer
          </button>
        </section>
      )}
    </div>
  );
}
