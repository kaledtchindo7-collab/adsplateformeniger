import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, Check, Circle, Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import adsLogo from "@/assets/ads-logo.jpg.asset.json";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Nouveau mot de passe — ADS" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

/** Évaluation simple pour guider l'utilisateur (elle ne bloque rien : seuls 8 caractères sont exigés). */
function strength(p: string) {
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p)) s++;
  const filled = p ? Math.max(1, Math.min(4, s)) : 0;
  if (filled <= 1) return { filled, label: "Faible", bar: "bg-destructive" };
  if (filled <= 3) return { filled, label: "Correct", bar: "bg-amber-500" };
  return { filled, label: "Solide", bar: "bg-success" };
}

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") && !cancelled) {
        setReady(true);
        setFailed(false);
      }
    });

    (async () => {
      const url = new URL(window.location.href);
      const code = url.searchParams.get("code");
      if (code) {
        try {
          await supabase.auth.exchangeCodeForSession(code);
        } catch {
          // la session est vérifiée juste après
        }
        // Le code ne doit pas rester dans la barre d'adresse ni dans l'historique
        url.searchParams.delete("code");
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      }
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      if (data.session) {
        setReady(true);
        return;
      }
      timer = setTimeout(async () => {
        const { data: d2 } = await supabase.auth.getSession();
        if (cancelled) return;
        if (d2.session) setReady(true);
        else setFailed(true);
      }, 2500);
    })();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      sub.subscription.unsubscribe();
    };
  }, []);

  const level = strength(password);
  const lengthOk = password.length >= 8;
  const matchOk = password.length > 0 && password === confirm;
  const canSubmit = lengthOk && matchOk && !busy;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (!lengthOk) return toast.error("Mot de passe : 8 caractères minimum");
    if (!matchOk) return toast.error("Les deux mots de passe ne correspondent pas");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error(
        error.message.toLowerCase().includes("different")
          ? "Choisissez un mot de passe différent de l'ancien."
          : "Échec. Redemandez un nouveau lien.",
      );
      return;
    }
    toast.success("Mot de passe mis à jour");
    navigate({ to: "/dashboard" });
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10 text-foreground">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <img src={adsLogo.url} alt="ADS" className="h-14 w-14 rounded-2xl object-cover shadow-lg ring-1 ring-border" />
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-muted-foreground">Apprendre · Gagner</p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-lg sm:p-8">
          {!ready && !failed && (
            <div role="status" aria-live="polite" className="flex flex-col items-center gap-4 py-6 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-primary" aria-hidden="true" />
              <div>
                <h1 className="font-display text-xl font-extrabold">Vérification du lien</h1>
                <p className="mt-1 text-sm text-muted-foreground">Un instant, nous sécurisons votre demande.</p>
              </div>
            </div>
          )}

          {failed && !ready && (
            <div role="alert" className="flex flex-col items-center gap-4 py-2 text-center">
              <div className="grid h-12 w-12 place-items-center rounded-full bg-destructive/10 text-destructive">
                <AlertTriangle className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-display text-xl font-extrabold">Lien expiré ou invalide</h1>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Pour votre sécurité, ce lien ne fonctionne qu'une seule fois et pour une durée limitée.
                  Retournez à la connexion et choisissez « Mot de passe oublié » pour en recevoir un nouveau.
                </p>
              </div>
              <Button asChild className="w-full">
                <Link to="/auth"><ArrowLeft className="h-4 w-4" />Retour à la connexion</Link>
              </Button>
            </div>
          )}

          {ready && (
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div className="text-center">
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary">
                  <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                </div>
                <h1 className="mt-4 font-display text-xl font-extrabold">Nouveau mot de passe</h1>
                <p className="mt-1 text-sm text-muted-foreground">Choisissez un mot de passe que vous n'utilisez nulle part ailleurs.</p>
              </div>

              <div className="space-y-2">
                <label htmlFor="password" className="text-sm font-medium">Nouveau mot de passe</label>
                <div className="relative">
                  <Input
                    id="password"
                    name="password"
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    autoFocus
                    required
                    maxLength={72}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-12 bg-background pr-12 text-base"
                  />
                  <button
                    type="button"
                    onClick={() => setShow((v) => !v)}
                    aria-label={show ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                    aria-pressed={show}
                    className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>

                {password && (
                  <div aria-live="polite">
                    <div className="flex gap-1" aria-hidden="true">
                      {[1, 2, 3, 4].map((n) => (
                        <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= level.filled ? level.bar : "bg-muted"}`} />
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">Robustesse : {level.label}</p>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label htmlFor="confirm" className="text-sm font-medium">Confirmer le mot de passe</label>
                <Input
                  id="confirm"
                  name="confirm"
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  maxLength={72}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="h-12 bg-background text-base"
                />
              </div>

              <ul className="space-y-1.5 text-sm" aria-label="Conditions">
                {[
                  { ok: lengthOk, text: "8 caractères minimum" },
                  { ok: matchOk, text: "Les deux mots de passe sont identiques" },
                ].map((r) => (
                  <li key={r.text} className={`flex items-center gap-2 ${r.ok ? "text-success" : "text-muted-foreground"}`}>
                    {r.ok ? <Check className="h-4 w-4" aria-hidden="true" /> : <Circle className="h-4 w-4" aria-hidden="true" />}
                    {r.text}
                  </li>
                ))}
              </ul>

              <Button type="submit" size="lg" className="h-12 w-full" disabled={!canSubmit}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {busy ? "Mise à jour…" : "Enregistrer le mot de passe"}
              </Button>
            </form>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">ADS CONCEPT SARL · Niamey, Niger</p>
      </div>
    </main>
  );
    }
