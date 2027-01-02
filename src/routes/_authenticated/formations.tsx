import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Clock, Sparkles, Lock, PlayCircle, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { PageHeader } from "@/components/PageHeader";
import { SubmitButton } from "@/components/SubmitButton";
import { FormationPayPanel } from "@/components/FormationPayPanel";
import { fmtFcfa } from "@/lib/format";
import { notifyFormationOrder } from "@/lib/telegram.functions";

export const Route = createFileRoute("/_authenticated/formations")({
  component: FormationsPage,
});

interface Formation {
  id: string;
  titre: string;
  description: string | null;
  cover_url: string | null;
  prix: number;
  prix_promo: number | null;
  countdown_end: string | null;
  niveau: string | null;
  gratuite: boolean | null;
  creator_id: string | null;
}

function Countdown({ end }: { end: string }) {
  const [t, setT] = useState(() => Math.max(0, +new Date(end) - Date.now()));
  useEffect(() => {
    const i = setInterval(() => setT(Math.max(0, +new Date(end) - Date.now())), 1000);
    return () => clearInterval(i);
  }, [end]);
  if (t <= 0) return null;
  const s = Math.floor(t / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return (
    <div className="inline-flex items-center gap-1.5 rounded-full border border-destructive/40 bg-destructive/15 px-2 py-0.5 text-[10px] font-bold text-destructive">
      <Clock className="h-3 w-3" /> {d}j {h}h {m}m {sec}s
    </div>
  );
}

function FormationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const notifyOrder = useServerFn(notifyFormationOrder);
  const [rows, setRows] = useState<Formation[] | null>(null);
  const [owned, setOwned] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [momoFor, setMomoFor] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    const [f, o] = await Promise.all([
      supabase
        .from("formations_publiques")
        .select(
          "id,titre,description,cover_url,prix,prix_promo,countdown_end,niveau,gratuite,creator_id",
        )
        .eq("statut", "active")
        .order("created_at", { ascending: false }),
      // Tolerant: the table only exists after the migration
      supabase
        .from("formation_orders")
        .select("formation_id")
        .eq("user_id", user.id)
        .eq("status", "paid"),
    ]);
    setRows((f.data ?? []) as Formation[]);
    if (!o.error && o.data) {
      setOwned(new Set((o.data as { formation_id: string }[]).map((r) => r.formation_id)));
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  async function buy(f: Formation) {
    if (busyId) return;
    setBusyId(f.id);
    try {
      const { error } = await supabase.rpc("buy_formation", { _formation_id: f.id });
      if (error) {
        // RPC absente de la base (PGRST202) : message clair au lieu du texte brut PostgREST.
        const rpcAbsente =
          error.code === "PGRST202" || /Could not find the function/i.test(error.message);
        throw new Error(
          rpcAbsente
            ? "Achat momentanément indisponible (mise à jour de la plateforme en cours). Réessayez plus tard."
            : error.message,
        );
      }
      toast.success("Formation débloquée. Bon apprentissage !");
      const price = f.prix_promo ?? f.prix;
      // Notification Telegram de la commande — meilleure effort, jamais bloquante
      if (price > 0) {
        void notifyOrder({
          data: { formation_id: f.id, titre: f.titre, prix: Number(price) },
        }).catch(() => {});
      }
      navigate({ to: "/cours/$id", params: { id: f.id } });
      void price;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Achat impossible. Réessayez.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="min-h-screen bg-background pb-24 text-foreground">
      <PageHeader
        title="Formations"
        action={
          <Link
            to="/createurs"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-primary-foreground transition hover:bg-primary/90 active:scale-95"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Espace créateur
          </Link>
        }
      />

      <div className="mx-auto max-w-5xl space-y-3 px-4 py-4">
        {rows === null ? (
          <div className="py-10 text-center text-sm text-muted-foreground">Chargement…</div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card p-8 text-center">
            <Sparkles className="mx-auto mb-2 h-8 w-8 text-primary" />
            <div className="font-bold text-foreground">Aucune formation publiée pour le moment</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Les créateurs ADS conservent 80 % de chaque vente. Publiez la première formation et
              vendez dans toute l'Afrique de l'Ouest.
            </p>
            <Link
              to="/createurs"
              className="mt-4 inline-block rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground"
            >
              Je suis créateur — publier une formation
            </Link>
          </div>
        ) : (
          <>
            {/* Rappel discret : l'espace créateur reste accessible même quand des formations existent */}
            <Link
              to="/createurs"
              className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-sm transition hover:border-primary/60"
            >
              <span className="font-semibold text-foreground">
                Vous êtes créateur ? Publiez une formation
              </span>
              <span className="text-xs font-bold text-primary">Ouvrir l'espace</span>
            </Link>
            {rows.map((f) => {
              const promo = f.prix_promo != null && f.prix_promo < f.prix;
              const price = f.prix_promo ?? f.prix;
              const isFree = f.gratuite === true || price <= 0;
              const hasAccess = isFree || owned.has(f.id) || f.creator_id === user?.id;
              return (
                <article
                  key={f.id}
                  className="overflow-hidden rounded-2xl border border-border bg-card transition hover:border-primary/50"
                >
                  {f.cover_url && (
                    <img
                      src={f.cover_url}
                      alt=""
                      className="h-32 w-full object-cover"
                      loading="lazy"
                    />
                  )}
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate font-bold text-foreground">{f.titre}</div>
                        <div className="mt-0.5 text-[11px] uppercase tracking-wider text-muted-foreground">
                          {f.niveau ?? "Tous niveaux"}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        {isFree ? (
                          <span className="rounded-full bg-success/15 px-2.5 py-1 text-[11px] font-bold text-success">
                            Gratuite
                          </span>
                        ) : promo ? (
                          <>
                            <div className="text-xs tabular-nums text-muted-foreground line-through">
                              {fmtFcfa(f.prix)}
                            </div>
                            <div className="font-black tabular-nums text-primary">
                              {fmtFcfa(price)}
                            </div>
                          </>
                        ) : (
                          <div className="font-black tabular-nums text-primary">
                            {fmtFcfa(price)}
                          </div>
                        )}
                      </div>
                    </div>
                    {f.description && (
                      <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                        {f.description}
                      </p>
                    )}
                    {f.countdown_end && (
                      <div className="mt-3">
                        <Countdown end={f.countdown_end} />
                      </div>
                    )}

                    <div className="mt-3">
                      {hasAccess ? (
                        <Link
                          to="/cours/$id"
                          params={{ id: f.id }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:bg-primary/90"
                        >
                          <PlayCircle className="h-4 w-4" />
                          {owned.has(f.id) ? "Reprendre la formation" : "Commencer"}
                        </Link>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <SubmitButton
                            busy={busyId === f.id}
                            onClick={() => void buy(f)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:bg-primary/90"
                          >
                            <Lock className="h-4 w-4" />
                            Débloquer pour {fmtFcfa(price)}
                          </SubmitButton>
                          <button
                            type="button"
                            onClick={() => setMomoFor(momoFor === f.id ? null : f.id)}
                            aria-expanded={momoFor === f.id}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-4 py-2 text-xs font-bold transition hover:bg-accent active:scale-95"
                          >
                            <Smartphone className="h-4 w-4" />
                            Mobile Money
                          </button>
                        </div>
                      )}
                      {momoFor === f.id && !hasAccess && (
                        <FormationPayPanel
                          formationId={f.id}
                          price={price}
                          onPaid={() => {
                            void load();
                            navigate({ to: "/cours/$id", params: { id: f.id } });
                          }}
                        />
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}
