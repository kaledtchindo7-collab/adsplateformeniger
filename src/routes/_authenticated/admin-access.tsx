import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, ShieldCheck, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SubmitButton } from "@/components/SubmitButton";
import { adminAccessDecision } from "@/lib/admin-access";
import { useQueryClient } from "@tanstack/react-query";

export const Route = createFileRoute("/_authenticated/admin-access")({
  beforeLoad: async () => {
    const { data: user, error } = await supabase.auth.getUser();
    if (error || !user.user) throw redirect({ to: "/auth" });
    const { data: roles, error: roleError } = await supabase.from("user_roles").select("role").eq("user_id", user.user.id);
    if (roleError) throw new Error("Vérification de l’accès impossible. Réessayez.");
    const { data: aal, error: aalError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aalError) throw new Error("Vérification de la sécurité impossible. Réessayez.");
    const decision = adminAccessDecision((roles ?? []).some((r) => r.role === "admin" || r.role === "super_admin"), aal?.currentLevel ?? null);
    if (decision === "denied") throw redirect({ to: "/dashboard" });
    if (decision === "allowed") throw redirect({ to: "/admin" });
  },
  head: () => ({ meta: [
    { title: "Accès administrateur sécurisé — ADS" },
    { name: "description", content: "Configurez et vérifiez votre application d’authentification pour accéder à l’administration ADS." },
    { name: "robots", content: "noindex, nofollow" },
    { property: "og:title", content: "Accès administrateur sécurisé — ADS" },
    { property: "og:description", content: "Vérification de sécurité de l’administration ADS." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AdminAccess,
});

function AdminAccess() {
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [setup, setSetup] = useState<{ qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadFailed(false);
    void supabase.auth.mfa.listFactors().then(({ data, error: err }) => {
      if (cancelled) return;
      if (err) { setError("Impossible de charger votre sécurité. Réessayez."); setLoadFailed(true); }
      else { setFactorId(data.totp.find((f) => f.status === "verified")?.id ?? null); setError(null); }
      setLoading(false);
    }).catch(() => { if (!cancelled) { setError("Connexion indisponible. Réessayez."); setLoadFailed(true); setLoading(false); } });
    return () => { cancelled = true; };
  }, [reload]);

  async function enroll() {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
      if (listError) throw listError;
      // Ne jamais supprimer un facteur déjà vérifié.
      for (const factor of factors.all.filter((f) => f.factor_type === "totp" && f.status === "unverified")) {
        const { error: removeError } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
        if (removeError) throw removeError;
      }
      const { data, error: err } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "ADS Administration", issuer: "ADS Niger" });
      if (err) throw err;
      setFactorId(data.id);
      setSetup({ qr: data.totp.qr_code, secret: data.totp.secret });
    } catch { setError("Configuration impossible. Réessayez ou contactez le support ADS."); }
    finally { setBusy(false); }
  }

  async function verify(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !factorId || !/^\d{6}$/.test(code)) return;
    setBusy(true); setError(null);
    try {
      const { error: err } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
      if (err) { setCode(""); setError("Code incorrect ou expiré. Saisissez le code actuel de votre application. Si les tentatives sont limitées, patientez avant de réessayer."); return; }
      const { data: allowed, error: accessError } = await supabase.rpc("is_admin", { _user_id: (await supabase.auth.getUser()).data.user?.id ?? "" });
      if (accessError || allowed !== true) throw new Error("Access denied");
      setSetup(null); setCode("");
      await queryClient.cancelQueries();
      queryClient.clear();
      await router.invalidate();
      await navigate({ to: "/admin", replace: true });
    } catch { setError("Vérification de l’accès impossible. Réessayez."); }
    finally { setBusy(false); }
  }

  return <div className="min-h-screen bg-background px-4 py-6 sm:py-12">
    <div className="mx-auto max-w-md">
      <Link to="/dashboard" className="mb-5 inline-flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="h-5 w-5" /> Retour au tableau de bord</Link>
      <section className="rounded-2xl border border-border bg-card p-6 shadow-elegant sm:p-8">
        <ShieldCheck className="mb-4 h-10 w-10 text-primary" />
        <h1 className="font-display text-xl font-bold">Accès administrateur sécurisé</h1>
        <p className="mt-2 text-sm text-muted-foreground">Votre mot de passe ne suffit pas : confirmez votre identité avec votre application d’authentification.</p>
        {error && <p role="alert" className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
        {loading ? <p role="status" className="mt-6 flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" /> Vérification de votre sécurité…</p>
          : loadFailed ? <button onClick={() => setReload((n) => n + 1)} className="mt-5 rounded-lg border border-input px-4 py-2 text-sm">Réessayer</button>
          : !factorId ? <div className="mt-6 space-y-4">
            <p className="text-sm">Installez Google Authenticator, Microsoft Authenticator ou une autre application compatible. Vous pourrez scanner le QR code ou saisir la clé manuellement sur ce téléphone.</p>
            <SubmitButton type="button" busy={busy} onClick={() => void enroll()} className="w-full">Configurer mon application</SubmitButton>
          </div> : <form onSubmit={verify} className="mt-6 space-y-4">
            {setup && <div className="space-y-3">
              <p className="text-sm">Scannez ce QR code dans votre application, puis saisissez son code à 6 chiffres.</p>
              <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(setup.qr)}`} alt="QR code de configuration de votre application d’authentification" width={224} height={224} className="mx-auto rounded-lg bg-white p-2" />
              <details className="rounded-lg border border-border p-3 text-sm"><summary className="cursor-pointer font-medium">Sur le même téléphone : afficher la clé</summary><p className="mt-2 break-all font-mono select-all">{setup.secret}</p><p className="mt-2 text-muted-foreground">Ajoutez un compte avec une clé de configuration, basée sur le temps. Gardez cette clé privée, ne l’envoyez jamais.</p></details>
            </div>}
            <label htmlFor="admin-code" className="block text-sm font-semibold">Code à 6 chiffres</label>
            <input id="admin-code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} required className="w-full rounded-lg border border-input bg-background px-4 py-3 text-center text-xl tracking-widest" />
            <SubmitButton busy={busy} disabled={busy || code.length !== 6} className="w-full">Vérifier et accéder à l’administration</SubmitButton>
            <p className="text-xs text-muted-foreground">Vous n’avez plus votre application ? Contactez le support ADS pour une récupération après vérification de votre identité. Aucun contournement n’est autorisé.</p>
          </form>}
      </section>
    </div>
  </div>;
}