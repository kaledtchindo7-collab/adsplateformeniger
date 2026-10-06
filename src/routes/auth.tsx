import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import adsLogo from "@/assets/ads-logo.jpg.asset.json";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Connexion / Inscription — ADS" },
      { name: "description", content: "Rejoignez la plateforme ADS." },
    ],
  }),
  component: AuthPage,
});

const signupSchema = z.object({
  full_name: z.string().trim().min(2, "Nom trop court").max(80),
  email: z.string().trim().email("Email invalide").max(200),
  phone: z
    .string()
    .trim()
    .regex(/^\+?227\d{8}$/, "Numéro WhatsApp Niger requis (ex : +22787000000)"),
  country: z.string().trim().min(2).max(60),
  password: z.string().min(8, "Mot de passe : 8 caractères minimum").max(72),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(1).max(72),
});

function frenchAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "Email ou mot de passe incorrect.";
  if (m.includes("email not confirmed")) return "Confirmez d'abord votre email (lien reçu par email).";
  if (m.includes("already registered") || m.includes("already been registered"))
    return "Un compte existe déjà avec cet email. Connectez-vous.";
  if (m.includes("rate limit") || m.includes("too many"))
    return "Trop de tentatives. Patientez quelques minutes.";
  if (m.includes("weak") || m.includes("easy to guess"))
    return "Mot de passe trop facile à deviner. Choisissez-en un plus original.";
  if (m.includes("password")) return "Mot de passe invalide (8 caractères minimum).";
  if (m.includes("network") || m.includes("fetch"))
    return "Connexion internet instable. Réessayez.";
  return "Une erreur est survenue. Réessayez ou contactez le support.";
}

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [busy, setBusy] = useState(false);
  const [signedUpEmail, setSignedUpEmail] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const form = new FormData(e.currentTarget);
    const parsed = loginSchema.safeParse(Object.fromEntries(form));
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      setBusy(false);
      return;
    }
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    setBusy(false);
    if (error) {
      toast.error(frenchAuthError(error.message));
      return;
    }
    navigate({ to: "/dashboard" });
  }

  async function handleSignup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const form = new FormData(e.currentTarget);
    const parsed = signupSchema.safeParse(Object.fromEntries(form));
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      setBusy(false);
      return;
    }
    const { email, password, full_name, phone, country } = parsed.data;
    const refCode = typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("ref") ?? undefined
      : undefined;
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: { full_name, phone, country, referral_code: refCode?.toUpperCase() },
      },
    });
    setBusy(false);
    if (error) {
      toast.error(frenchAuthError(error.message));
      return;
    }
    if (data.session) {
      toast.success("Compte créé ! Bienvenue sur ADS.");
      navigate({ to: "/dashboard" });
      return;
    }
    toast.success("Compte créé. Confirmez votre email pour continuer.");
    setSignedUpEmail(email);
  }

  async function handleForgot() {
    const email = prompt("Votre email :");
    if (!email) return;
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) toast.error(frenchAuthError(error.message));
    else toast.success("Email envoyé. Vérifiez votre boîte.");
  }

  if (signedUpEmail) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-border/60 bg-card/80 p-8 text-center shadow-elegant">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-500/15 text-3xl">
            ✉️
          </div>
          <h1 className="mt-4 font-display text-xl font-extrabold">Compte créé !</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Un email de confirmation a été envoyé à <b>{signedUpEmail}</b>. Cliquez sur le lien pour
            activer votre compte, puis connectez-vous. Un administrateur validera ensuite votre
            accès sous 24 h.
          </p>
          <div className="mt-6 grid gap-2">
            <a
              href="https://wa.me/22787379715"
              target="_blank"
              rel="noreferrer"
              className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white"
            >
              Prévenir le support WhatsApp
            </a>
            <button
              onClick={() => {
                setSignedUpEmail(null);
                setMode("login");
              }}
              className="rounded-lg border border-input px-5 py-2.5 text-sm font-semibold"
            >
              J'ai confirmé — me connecter
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 bg-gradient-to-br from-background via-background to-accent/20">
      <div className="w-full max-w-md rounded-2xl border border-border/60 bg-card/80 backdrop-blur p-8 shadow-elegant">
        <img
          src={adsLogo.url}
          alt="Logo ADS"
          className="mx-auto mb-4 h-16 w-16 rounded-2xl object-cover shadow-elegant"
        />
        <h1 className="font-display text-2xl font-extrabold text-foreground text-center">
          {mode === "login" ? "Connexion" : "Créer un compte ADS"}
        </h1>
        <p className="mt-1 text-center text-sm text-muted-foreground">
          Apprendre · Entreprendre · Gagner · Réussir
        </p>

        <div className="mt-6 grid grid-cols-2 rounded-lg bg-muted p-1 text-sm">
          <button
            onClick={() => setMode("login")}
            className={`rounded-md py-2 font-medium transition ${mode === "login" ? "bg-background shadow" : ""}`}
          >
            Connexion
          </button>
          <button
            onClick={() => setMode("signup")}
            className={`rounded-md py-2 font-medium transition ${mode === "signup" ? "bg-background shadow" : ""}`}
          >
            Inscription
          </button>
        </div>

        {mode === "login" ? (
          <form onSubmit={handleLogin} className="mt-6 space-y-3">
            <input name="email" type="email" required placeholder="Email"
              className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm" />
            <input name="password" type="password" required placeholder="Mot de passe"
              className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm" />
            <button disabled={busy} className="w-full rounded-lg bg-hero py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
              {busy ? "Connexion..." : "Se connecter"}
            </button>
            <button type="button" onClick={handleForgot}
              className="w-full text-xs text-muted-foreground underline-offset-2 hover:underline">
              Mot de passe oublié ?
            </button>
          </form>
        ) : (
          <form onSubmit={handleSignup} className="mt-6 space-y-3">
            <input name="full_name" required placeholder="Nom complet" maxLength={80}
              className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm" />
            <input name="email" type="email" required placeholder="Email" maxLength={200}
              className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm" />
            <div className="grid grid-cols-[auto_1fr] gap-2">
              <div className="flex items-center justify-center rounded-lg border border-input bg-muted px-3 text-sm font-semibold">🇳🇪 +227</div>
              <input
                name="phone"
                required
                placeholder="WhatsApp (8 chiffres) ex : 87000000"
                maxLength={30}
                defaultValue="+227"
                pattern="\+?227\d{8}"
                title="Format Niger : +227 suivi de 8 chiffres"
                className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm"
              />
            </div>
            <input name="country" type="hidden" value="Niger" />
            <input name="password" type="password" required placeholder="Mot de passe (8+ caractères)" minLength={8} maxLength={72}
              className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm" />
            <button disabled={busy} className="w-full rounded-lg bg-hero py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
              {busy ? "Création..." : "Créer mon compte"}
            </button>
            <p className="text-[11px] text-center text-muted-foreground">
              Votre compte sera validé par un admin sous 24h.
            </p>
          </form>
        )}

        <div className="mt-6 text-center">
          <Link to="/" className="text-xs text-muted-foreground hover:underline">← Retour à l'accueil</Link>
        </div>
      </div>
    </div>
  );
}
