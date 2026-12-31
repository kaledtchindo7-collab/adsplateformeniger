import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, ShieldCheck, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";

// À RENSEIGNER (laisser vide = l'élément n'apparaît pas)
const LOGIN_URL = "/";
const APK_URL = "";
const PLAY_STORE_URL = "";
const WHATSAPP_NUMBER = ""; // format international sans +, ex : 227XXXXXXXX
const CONTACT_EMAIL = "";

// Captures réelles de l'application, à déposer dans public/screenshots/
const SHOTS = [
  "/screenshots/accueil.png",
  "/screenshots/boutique.png",
  "/screenshots/formations.png",
];

export const Route = createFileRoute("/app")({
  head: () => ({
    meta: [
      { title: "Application ADS — Formations et boutique en ligne" },
      {
        name: "description",
        content:
          "ADS réunit des formations et une boutique en ligne pour les entrepreneurs. Installez l'application sur votre téléphone.",
      },
      { property: "og:title", content: "Application ADS" },
      {
        property: "og:description",
        content: "Formations et boutique en ligne pour entrepreneurs, depuis votre téléphone.",
      },
      { property: "og:type", content: "website" },
      { property: "og:image", content: "/icon-512.png" },
    ],
  }),
  component: AppPage,
});

const features = [
  {
    title: "Formations",
    text: "Des cours en ligne que vous suivez à votre rythme, depuis votre téléphone.",
  },
  {
    title: "Boutique en ligne",
    text: "Créez votre boutique, ajoutez vos produits et recevez les commandes via la messagerie interne ADS.",
  },
  {
    title: "Espace personnel",
    text: "Un compte pour suivre vos achats, vos ventes et vos retraits au même endroit.",
  },
  {
    title: "Parrainage",
    text: "Invitez d'autres personnes et recevez une commission sur leurs inscriptions.",
  },
];

const steps = [
  {
    title: "Installez l'application",
    text: "Depuis le navigateur de votre téléphone, sans passer par un magasin d'applications.",
  },
  { title: "Créez votre compte", text: "L'inscription est gratuite." },
  { title: "Utilisez les services", text: "Suivez une formation ou ouvrez votre boutique." },
];

const faqs = [
  {
    q: "L'installation est-elle payante ?",
    a: "Non. L'application et l'inscription sont gratuites. Certaines formations ou options peuvent être payantes, le prix est toujours affiché avant l'achat.",
  },
  {
    q: "Faut-il passer par Google Play ?",
    a: "Non. Vous pouvez installer ADS directement depuis votre navigateur. Les liens Google Play et APK sont ajoutés ici dès qu'ils sont disponibles.",
  },
  {
    q: "Combien de place l'application prend-elle ?",
    a: "Très peu. C'est une application web installable, bien plus légère qu'une application classique.",
  },
  {
    q: "Mes revenus sont-ils garantis ?",
    a: "Non. Vos résultats dépendent de votre activité, de vos produits et de vos clients. ADS fournit les outils, pas une promesse de gain.",
  },
  {
    q: "Comment sont protégés mes paiements et mes données ?",
    a: "Les paiements passent par des prestataires de paiement agréés, et l'accès à votre compte est protégé par votre mot de passe.",
  },
];

function useInstall() {
  const [prompt, setPrompt] = useState<any>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  useEffect(() => {
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e);
    };
    const onDone = () => {
      setInstalled(true);
      setPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onDone);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onDone);
    };
  }, []);
  const install = async () => {
    if (!prompt) return;
    prompt.prompt();
    await prompt.userChoice;
    setPrompt(null);
  };
  return { canInstall: !!prompt, installed, ios, install };
}

function Phone({ src }: { src: string }) {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return (
    <div className="w-40 shrink-0 rounded-[1.75rem] border-[6px] border-foreground/90 bg-foreground/90 shadow-xl sm:w-48">
      <div className="aspect-[9/19] overflow-hidden rounded-[1.25rem] bg-muted">
        <img
          src={src}
          alt="Capture de l'application ADS"
          loading="lazy"
          onError={() => setOk(false)}
          className="h-full w-full object-cover object-top"
        />
      </div>
    </div>
  );
}

function AppPage() {
  const { canInstall, installed, ios, install } = useInstall();
  const wa = WHATSAPP_NUMBER ? `https://wa.me/${WHATSAPP_NUMBER}` : "";

  return (
    <main className="min-h-screen bg-background text-foreground antialiased">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <a href="/" className="font-display text-xl font-extrabold tracking-tight">
            ADS
          </a>
          <Button size="sm" variant="outline" asChild>
            <a href={LOGIN_URL}>Se connecter</a>
          </Button>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-12 lg:grid-cols-2 lg:py-20">
        <div>
          <p className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
            <ShieldCheck className="h-4 w-4 text-success" /> Application officielle d'ADS CONCEPT
            SARL
          </p>
          <h1 className="mt-4 font-display text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl">
            Formations et boutique en ligne, dans une seule application.
          </h1>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-muted-foreground">
            ADS accompagne les entrepreneurs : apprendre un métier, présenter ses produits et
            recevoir des commandes, depuis un simple téléphone.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {installed ? (
              <Button size="lg" asChild>
                <a href="/">Ouvrir l'application</a>
              </Button>
            ) : canInstall ? (
              <Button size="lg" onClick={install}>
                <Download className="h-4 w-4" />
                Installer l'application
              </Button>
            ) : (
              <Button size="lg" asChild>
                <a href={LOGIN_URL}>Créer mon compte</a>
              </Button>
            )}
            {PLAY_STORE_URL && (
              <Button size="lg" variant="outline" asChild>
                <a href={PLAY_STORE_URL}>Google Play</a>
              </Button>
            )}
            {APK_URL && !ios && (
              <Button size="lg" variant="outline" asChild>
                <a href={APK_URL} download>
                  Télécharger l'APK
                </a>
              </Button>
            )}
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            Gratuit à installer · Compatible Android et iPhone
          </p>
        </div>

        <div className="flex justify-center gap-4 lg:justify-end">
          {SHOTS.map((s, i) => (
            <div key={s} className={i === 1 ? "mt-8" : ""}>
              <Phone src={s} />
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-card/40">
        <div className="mx-auto max-w-6xl px-5 py-14">
          <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            Ce que vous trouverez dans ADS
          </h2>
          <div className="mt-8 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f) => (
              <div key={f.title} className="border-t-2 border-primary pt-4">
                <h3 className="font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-14">
        <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
          Pour commencer
        </h2>
        <ol className="mt-8 grid gap-6 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="flex gap-4">
              <span className="font-display text-3xl font-extrabold text-primary">{i + 1}</span>
              <div>
                <h3 className="font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-10 grid gap-6 rounded-xl border border-border p-6 sm:grid-cols-2">
          <div>
            <h3 className="font-semibold">Sur Android (Chrome)</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Ouvrez cette page dans Chrome, appuyez sur « Installer l'application », ou sur le menu
              à trois points puis « Ajouter à l'écran d'accueil ».
            </p>
          </div>
          <div>
            <h3 className="font-semibold">Sur iPhone (Safari)</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Ouvrez cette page dans Safari, appuyez sur le bouton Partager, puis sur « Sur l'écran
              d'accueil ».
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-5 pb-14">
        <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
          Questions fréquentes
        </h2>
        <div className="mt-6 divide-y divide-border border-y border-border">
          {faqs.map((f) => (
            <details key={f.q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {f.q}
                <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <footer className="border-t border-border bg-card/40">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium text-foreground">ADS CONCEPT SARL</p>
            <p>Niamey, Niger</p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {wa && (
              <a className="hover:text-foreground" href={wa} target="_blank" rel="noreferrer">
                WhatsApp
              </a>
            )}
            {CONTACT_EMAIL && (
              <a className="hover:text-foreground" href={`mailto:${CONTACT_EMAIL}`}>
                {CONTACT_EMAIL}
              </a>
            )}
            <a className="hover:text-foreground" href={LOGIN_URL}>
              Se connecter
            </a>
          </div>
          <p>© {new Date().getFullYear()} ADS CONCEPT SARL</p>
        </div>
      </footer>
    </main>
  );
}
