import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Clock, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_authenticated/en-attente")({
  component: WaitingPage,
});

interface Validation {
  status: "pending" | "active" | "rejected" | "banned";
  requested_at: string;
  deadline_at: string;
  reason: string | null;
}

function WaitingPage() {
  const { user, status } = useAuth();
  const navigate = useNavigate();
  const [validation, setValidation] = useState<Validation | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!user) return;
    async function load() {
      const { data } = await supabase
        .from("account_validations")
        .select("status, requested_at, deadline_at, reason")
        .eq("user_id", user!.id)
        .maybeSingle();
      setValidation(
        (data as Validation | null) ?? {
          status: "pending",
          requested_at: new Date().toISOString(),
          deadline_at: new Date(Date.now() + 86_400_000).toISOString(),
          reason: null,
        },
      );
    }
    load();
    const t = setInterval(() => setNow(Date.now()), 1000);
    const sub = supabase
      .channel("my-validation")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "account_validations", filter: `user_id=eq.${user.id}` },
        () => load(),
      )
      .subscribe();
    return () => {
      clearInterval(t);
      supabase.removeChannel(sub);
    };
  }, [user]);

  useEffect(() => {
    if (status === "active") navigate({ to: "/dashboard" });
  }, [status, navigate]);

  if (!validation) {
    return <div className="min-h-screen grid place-items-center text-muted-foreground">Chargement...</div>;
  }

  const deadline = new Date(validation.deadline_at).getTime();
  const remaining = Math.max(0, deadline - now);
  const hours = Math.floor(remaining / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  const seconds = Math.floor((remaining % 60_000) / 1000);
  const totalSpent = now - new Date(validation.requested_at).getTime();
  const hoursSpent = totalSpent / 3_600_000;

  const indicator =
    hoursSpent < 12 ? { color: "bg-emerald-500", label: "En cours — délai normal" }
    : hoursSpent < 24 ? { color: "bg-orange-500", label: "Bientôt à échéance" }
    : { color: "bg-red-500", label: "Délai dépassé — Khaled a été alerté" };

  if (validation.status === "rejected") {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="max-w-md text-center rounded-2xl border border-red-500/40 bg-card/80 p-8">
          <div className="mx-auto h-14 w-14 grid place-items-center rounded-full bg-red-500/15 text-red-500"><X className="h-7 w-7" /></div>
          <h1 className="mt-4 font-display text-xl font-bold">Inscription refusée</h1>
          {validation.reason && (
            <p className="mt-2 text-sm text-muted-foreground">Motif : {validation.reason}</p>
          )}
          <a href="https://wa.me/22787379715" target="_blank" rel="noreferrer"
            className="mt-6 inline-flex items-center justify-center rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white">
            Contacter le support WhatsApp
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg rounded-2xl border border-border/60 bg-card/80 backdrop-blur p-8 text-center shadow-elegant">
        <div className="mx-auto h-16 w-16 grid place-items-center rounded-full bg-hero text-gold"><Clock className="h-8 w-8" /></div>
        <h1 className="mt-4 font-display text-2xl font-extrabold">Compte en attente de validation</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Un administrateur va vérifier votre inscription sous <strong>24 heures</strong>.
        </p>

        <div className="mt-6 rounded-xl bg-background/60 border border-border p-5">
          <div className="text-[11px] uppercase tracking-widest text-muted-foreground">Temps restant</div>
          <div className="mt-2 font-mono text-4xl font-extrabold tabular-nums">
            {String(hours).padStart(2, "0")}:{String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")}
          </div>
          <div className="mt-4 flex items-center justify-center gap-2 text-xs">
            <span className={`h-2.5 w-2.5 rounded-full ${indicator.color} animate-pulse`} />
            <span className="text-muted-foreground">{indicator.label}</span>
          </div>
        </div>

        <a
          href={`https://wa.me/22787379715?text=${encodeURIComponent("Bonjour, je viens de m'inscrire sur ADS et j'attends la validation de mon compte.")}`}
          target="_blank"
          rel="noreferrer"
          className="mt-6 inline-flex w-full items-center justify-center rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Accélérer via WhatsApp
        </a>

        <button
          onClick={() => supabase.auth.signOut().then(() => navigate({ to: "/auth" }))}
          className="mt-4 text-xs text-muted-foreground hover:underline">
          Se déconnecter
        </button>
      </div>
    </div>
  );
}
