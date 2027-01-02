import { createFileRoute, useNavigate, useRouter, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { Eye, EyeOff, ArrowLeft, MessageCircle, Mail, AlertCircle, BadgeCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { AuthHero } from "@/components/AuthHero";
import { SubmitButton } from "@/components/SubmitButton";
import { COUNTRIES, getCountry } from "@/components/Flags";
import { sendWelcomeEmail } from "@/lib/member-emails.functions";
import { passwordLogin } from "@/lib/login.functions";
import { cleanReferralCode, initialAuthView, referralFromSearch } from "@/lib/referral";
import { normalizePhoneE164 } from "@/lib/phone";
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

const SUPPORT_URL = "https://wa.me/22787379715";

const loginSchema = z.object({
  email: z.string().trim().email("Email invalide").max(200),
  password: z.string().min(1, "Saisissez votre mot de passe").max(72),
});

const signupBase = z.object({
  prenom: z.string().trim().min(2, "Prénom trop court").max(60),
  nom: z.string().trim().min(2, "Nom trop court").max(60),
  email: z.string().trim().email("Email invalide").max(200),
  password: z.string().min(8, "Mot de passe : 8 caractères minimum").max(72),
});

function frenchAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "Email ou mot de passe incorrect.";
  if (m.includes("email not confirmed"))
    return "Confirmez d'abord votre email (lien reçu par email).";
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

/** Bandeau d'alerte clair, en français. */
function ErrorBand({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-lg border border-destructive/50 bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 break-words">{message}</span>
    </div>
  );
}

function passwordScore(pw: string): number {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 14) score++;
  return score;
}

function StrengthMeter({ password }: { password: string }) {
  if (!password) return null;
  const score = passwordScore(password);
  const label = score <= 1 ? "Faible" : score === 2 ? "Moyen" : score === 3 ? "Bon" : "Fort";
  const color = score <= 1 ? "bg-destructive" : score === 2 ? "bg-amber-500" : "bg-success";
  return (
    <div className="mt-1.5" aria-live="polite">
      <div className="flex items-center gap-1.5">
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className={`h-1.5 flex-1 rounded-full ${i <= score ? color : "bg-muted"}`}
          />
        ))}
        <span className="ml-1 text-[11px] font-semibold text-muted-foreground">{label}</span>
      </div>
    </div>
  );
}

type View = "login" | "signup" | "forgot";

function AuthPage() {
  const navigate = useNavigate();
  const router = useRouter();
  const sendWelcome = useServerFn(sendWelcomeEmail);
  const login = useServerFn(passwordLogin);

  // Paramètre de parrainage lu côté client (la route est ssr: false, aucun
  // risque d'erreur d'hydratation) et conservé pendant toute la visite.
  const [referralInput, setReferralInput] = useState(() =>
    typeof window === "undefined" ? "" : referralFromSearch(window.location.search),
  );
  // Un lien de parrainage (?ref=…) ouvre directement l'onglet « Créer un compte ».
  const [view, setView] = useState<View>(() => initialAuthView(referralInput));
  const [busy, setBusy] = useState(false);
  const [signedUpEmail, setSignedUpEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Champs inscription
  const [countryCode, setCountryCode] = useState("ne");
  const [phone, setPhone] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [terms, setTerms] = useState(false);

  // Mot de passe oublié
  const [forgotSent, setForgotSent] = useState(false);

  const country = getCountry(countryCode);

  function goBack() {
    if (router.history.length > 1) router.history.back();
    else router.history.push("/");
  }

  function switchView(v: View) {
    setError(null);
    setView(v);
  }

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    const parsed = loginSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setBusy(true);
    try {
      const result = await login({ data: parsed.data });
      if (!result.ok) { setError(result.message); return; }
      const { error: err } = await supabase.auth.setSession({ access_token: result.accessToken, refresh_token: result.refreshToken });
      if (err) { setError(frenchAuthError(err.message)); return; }
      await navigate({ to: "/dashboard" });
    } catch {
      setError("Connexion indisponible. Réessayez dans quelques instants.");
    } finally { setBusy(false); }
  }

  async function handleSignup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    const form = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const parsed = signupBase.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    const digits = phone.replace(/[\s.-]/g, "");
    const [minDigits, maxDigits] = country.digits;
    if (!new RegExp(`^\\d{${minDigits},${maxDigits}}$`).test(digits)) {
      setError(
        `Numéro WhatsApp invalide pour ${country.name} : ${minDigits === maxDigits ? minDigits : `${minDigits} à ${maxDigits}`} chiffres attendus (ex. : ${country.dial} ${"9".repeat(minDigits)}).`,
      );
      return;
    }
    // Normalisation E.164 systématique (indicatif + chiffres, ex. +227XXXXXXXX)
    // — identique à la fonction SQL normalize_phone de la migration 0025.
    const phoneE164 = normalizePhoneE164(`${country.dial}${digits}`);
    if (!phoneE164) {
      setError("Numéro de téléphone invalide. Utilisez uniquement des chiffres.");
      return;
    }
    if (!terms) {
      setError("Cochez la case d'acceptation des conditions pour continuer.");
      return;
    }
    setBusy(true);
    // Unicité contrôlée AVANT le signUp : la RPC ne renvoie qu'un booléen
    // (jamais l'email ni le nom du compte existant) ; l'index unique en base
    // couvre aussi le cas d'une inscription simultanée.
    const { data: taken } = await supabase.rpc("is_phone_taken", { _phone: phoneE164 });
    if (taken) {
      setBusy(false);
      setError("Ce numéro est déjà associé à un compte ADS. Connectez-vous ou utilisez un autre numéro.");
      return;
    }
    const { email, password: pw, prenom, nom } = parsed.data;
    // Code parrain nettoyé (trim + MAJUSCULES) — transmis uniquement s'il est
    // renseigné ; il est ensuite figé côté base (profiles_protect_referral).
    const referralCode = cleanReferralCode(referralInput);
    const { data, error: err } = await supabase.auth.signUp({
      email,
      password: pw,
      options: {
        emailRedirectTo: window.location.origin,
        data: {
          full_name: `${prenom} ${nom}`.trim(),
          phone: phoneE164,
          country: country.name,
          ...(referralCode ? { referral_code: referralCode } : {}),
        },
      },
    });
    setBusy(false);
    if (err) {
      const duplicatePhone = /duplicate key|unique|profiles_phone/i.test(err.message);
      setError(
        duplicatePhone
          ? "Ce numéro est déjà associé à un compte ADS. Connectez-vous ou utilisez un autre numéro."
          : frenchAuthError(err.message),
      );
      return;
    }
    if (data.session) {
      toast.success("Compte créé ! Bienvenue sur ADS.");
      // Email de bienvenue — meilleure effort, jamais bloquant.
      void sendWelcome().catch(() => {});
      navigate({ to: "/dashboard" });
      return;
    }
    toast.success("Compte créé. Confirmez votre email pour continuer.");
    setSignedUpEmail(email);
  }

  async function handleForgot(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    const parsed = z
      .object({ email: z.string().trim().email("Email invalide") })
      .safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setBusy(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (err) {
      setError(frenchAuthError(err.message));
      return;
    }
    setForgotSent(true);
  }

  if (signedUpEmail) {
    return (
      <div className="min-h-screen bg-background px-4 py-12">
        <div className="mx-auto w-full max-w-md">
          <div className="rounded-2xl border border-border bg-card p-8 text-center shadow-elegant">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-success/15 text-success">
              <Mail className="h-8 w-8" />
            </div>
            <h1 className="mt-4 font-display text-xl font-extrabold text-foreground">
              Compte créé !
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Un email de confirmation a été envoyé à{" "}
              <b className="break-all text-foreground">{signedUpEmail}</b>. Cliquez sur le lien pour
              confirmer votre adresse, puis connectez-vous : vous pourrez activer votre compte pour
              2 000 FCFA via SasPay.
            </p>
            <div className="mt-6 grid gap-2">
              <a
                href={SUPPORT_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-success px-5 py-2.5 text-sm font-semibold text-success-foreground"
              >
                <MessageCircle className="h-4 w-4" /> Prévenir le support WhatsApp
              </a>
              <button
                type="button"
                onClick={() => {
                  setSignedUpEmail(null);
                  switchView("login");
                }}
                className="rounded-lg border border-input px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-accent"
              >
                J'ai confirmé — me connecter
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background px-4 py-6 sm:py-12">
      <div className="mx-auto w-full max-w-md">
        {/* Barre haute : retour + aide */}
        <div className="mb-2 flex items-center justify-between">
          <button
            type="button"
            onClick={goBack}
            aria-label="Retour en arrière"
            className="grid h-10 w-10 place-items-center rounded-lg text-foreground transition hover:bg-accent active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <a
            href={SUPPORT_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground"
          >
            <MessageCircle className="h-4 w-4" /> Aide
          </a>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-elegant sm:p-8">
          <img
            src="/logo.png"
            alt="Logo ADS"
            className="mx-auto h-14 w-14 rounded-2xl object-cover shadow-elegant"
          />

          {/* Animation d'accueil + bulle 4 secteurs */}
          <div className="mt-4">
            <AuthHero />
          </div>

          <h1 className="mt-5 text-center font-display text-xl font-extrabold text-foreground">
            {view === "login"
              ? "Connexion"
              : view === "signup"
                ? "Créer un compte ADS"
                : "Mot de passe oublié"}
          </h1>
          <p className="mt-1 text-center text-sm text-muted-foreground">
            Apprendre · Entreprendre · Gagner
          </p>

          {error && (
            <div className="mt-4">
              <ErrorBand message={error} />
            </div>
          )}

          {view === "login" && (
            <form onSubmit={handleLogin} className="mt-5 space-y-3">
              <input
                name="email"
                aria-label="Email"
                type="email"
                required
                autoComplete="email"
                placeholder="Email"
                className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground"
              />
              <div className="relative">
                <input
                  name="password"
                  aria-label="Mot de passe"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  placeholder="Mot de passe"
                  maxLength={72}
                  className="w-full rounded-lg border border-input bg-background px-4 py-2.5 pr-11 text-sm text-foreground placeholder:text-muted-foreground"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <SubmitButton
                busy={busy}
                className="h-11 w-full rounded-lg bg-primary text-sm font-bold text-primary-foreground hover:bg-primary/90"
              >
                {busy ? "Connexion…" : "Se connecter"}
              </SubmitButton>
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => switchView("forgot")}
                  className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                >
                  Mot de passe oublié ?
                </button>
              </div>
              <div className="border-t border-border pt-4 text-center">
                <button
                  type="button"
                  onClick={() => switchView("signup")}
                  className="text-sm font-semibold text-primary hover:underline"
                >
                  Pas encore de compte ? Créer un compte
                </button>
              </div>
            </form>
          )}

          {view === "signup" && (
            <form onSubmit={handleSignup} className="mt-5 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <input
                  name="prenom"
                  required
                  maxLength={60}
                  autoComplete="given-name"
                  placeholder="Prénom"
                  className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground"
                />
                <input
                  name="nom"
                  required
                  maxLength={60}
                  autoComplete="family-name"
                  placeholder="Nom"
                  className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground"
                />
              </div>

              <div>
                <label
                  htmlFor="country"
                  className="mb-1 block text-xs font-semibold text-muted-foreground"
                >
                  Pays
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 overflow-hidden rounded-sm border border-border">
                    <country.flag className="block h-4 w-6" />
                  </span>
                  <select
                    id="country"
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="w-full appearance-none rounded-lg border border-input bg-background py-2.5 pl-12 pr-4 text-sm font-medium text-foreground"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} ({c.dial})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="phone"
                  className="mb-1 block text-xs font-semibold text-muted-foreground"
                >
                  Saisissez votre numéro WhatsApp
                </label>
                <div className="grid grid-cols-[auto_1fr] gap-2">
                  <span className="flex min-w-14 items-center justify-center rounded-lg border border-input bg-muted px-3 text-sm font-bold tabular-nums text-foreground">
                    {country.dial}
                  </span>
                  <input
                    id="phone"
                    name="phone"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={`${"9".repeat(country.digits[0]).slice(0, 4)} ${"9".repeat(Math.max(country.digits[0] - 4, 0))}`}
                    className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm tabular-nums text-foreground placeholder:text-muted-foreground"
                  />
                </div>
              </div>

              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="Email"
                maxLength={200}
                className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground"
              />

              <div>
                <label
                  htmlFor="referral"
                  className="mb-1 block text-xs font-semibold text-muted-foreground"
                >
                  Code parrain (facultatif)
                </label>
                <input
                  id="referral"
                  name="referral"
                  value={referralInput}
                  onChange={(e) => setReferralInput(cleanReferralCode(e.target.value))}
                  autoComplete="off"
                  maxLength={24}
                  placeholder="Ex. : ADS-00042"
                  aria-describedby="referral-help"
                  className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm font-semibold uppercase tracking-wide text-foreground placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-muted-foreground"
                />
                {referralInput ? (
                  <p
                    id="referral-help"
                    aria-live="polite"
                    className="mt-1.5 flex items-start gap-1.5 text-[11px] font-medium leading-4 text-success"
                  >
                    <BadgeCheck className="mt-px h-3.5 w-3.5 shrink-0" />
                    Code parrain prêt : {referralInput} — sera pris en compte à la création du
                    compte (non modifiable ensuite).
                  </p>
                ) : (
                  <p id="referral-help" className="mt-1.5 text-[11px] leading-4 text-muted-foreground">
                    Si un membre vous a invité, saisissez son code : il sera crédité du parrainage.
                  </p>
                )}
              </div>

              <div className="relative">
                <input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="new-password"
                  placeholder="Mot de passe (8+ caractères)"
                  minLength={8}
                  maxLength={72}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-input bg-background px-4 py-2.5 pr-11 text-sm text-foreground placeholder:text-muted-foreground"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <StrengthMeter password={password} />

              <label className="flex cursor-pointer items-start gap-2.5 pt-1 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={terms}
                  onChange={(e) => setTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-input bg-background accent-[#FF6B35]"
                />
                <span>
                  J'accepte les{" "}
                  <Link to="/" className="font-semibold text-primary hover:underline">
                    conditions d'utilisation
                  </Link>{" "}
                  et la politique de confidentialité d'ADS.
                </span>
              </label>

              <SubmitButton
                busy={busy}
                className="h-11 w-full rounded-lg bg-primary text-sm font-bold text-primary-foreground hover:bg-primary/90"
              >
                {busy ? "Création…" : "Créer mon compte"}
              </SubmitButton>

              <div className="border-t border-border pt-3 text-center">
                <button
                  type="button"
                  onClick={() => switchView("login")}
                  className="text-sm font-semibold text-primary hover:underline"
                >
                  J'ai déjà un compte — me connecter
                </button>
              </div>
              <p className="text-center text-[11px] text-muted-foreground">
                Après inscription, activez votre compte en ligne pour 2 000 FCFA (SasPay).
              </p>
            </form>
          )}

          {view === "forgot" &&
            (forgotSent ? (
              <div className="mt-6 space-y-4">
                <div className="flex items-start gap-2.5 rounded-lg border border-success/50 bg-success/10 px-3.5 py-3 text-sm font-medium text-success">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Si un compte existe avec cet email, le lien de récupération vient d'être envoyé.
                    Vérifiez votre boîte de réception et vos spams.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setForgotSent(false);
                    switchView("login");
                  }}
                  className="w-full rounded-lg bg-primary py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90"
                >
                  Revenir à la connexion
                </button>
              </div>
            ) : (
              <form onSubmit={handleForgot} className="mt-6 space-y-3">
                <p className="text-sm text-muted-foreground">
                  Saisissez votre email : nous vous enverrons un lien pour choisir un nouveau mot de
                  passe.
                </p>
                <input
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="Email"
                  maxLength={200}
                  className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground"
                />
                <SubmitButton
                  busy={busy}
                  className="h-11 w-full rounded-lg bg-primary text-sm font-bold text-primary-foreground hover:bg-primary/90"
                >
                  {busy ? "Envoi…" : "Envoyer le lien de récupération"}
                </SubmitButton>
                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={() => switchView("login")}
                    className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                  >
                    Retour à la connexion
                  </button>
                </div>
              </form>
            ))}
        </div>

        <div className="mt-4 text-center">
          <Link
            to="/"
            className="text-xs text-muted-foreground hover:text-foreground hover:underline"
          >
            Retour à l'accueil
          </Link>
        </div>
      </div>
    </div>
  );
}
