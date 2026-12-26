import { createFileRoute } from "@tanstack/react-router";
import { Calendar, MapPin, Phone, CheckCircle2 } from "lucide-react";
import bannerImg from "@/assets/banner-business-ads.jpg";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/evenements")({
  head: () => ({
    meta: [
      { title: "Événements — Bien Business ADS · ADS Platform" },
      {
        name: "description",
        content:
          "Chaque samedi 13h30 à Niamey, rejoignez les conférences Bien Business ADS pour démarrer l'e-commerce en 2026.",
      },
      { property: "og:title", content: "Bien Business ADS — Boostez votre business" },
      {
        property: "og:description",
        content: "Démarrer l'e-commerce en 2026 — Salle de conférence de Niamey, Quartier Koira Kano.",
      },
    ],
  }),
  component: Evenements,
});

const learnings = [
  "Attirer vos premiers clients",
  "Trouver des produits gagnants",
  "Créer une boutique en ligne",
  "Lancer des publicités efficaces",
  "Fidéliser et augmenter vos ventes",
];

function Evenements() {
  return (
    <>
      <section className="bg-hero">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-24">
          <BackArrow className="mb-4 -ml-2 text-primary-foreground" />
          <span className="inline-flex items-center rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-gold">
            Bien Business ADS présente
          </span>
          <h1 className="mt-4 font-display text-4xl font-extrabold tracking-tight text-primary-foreground sm:text-5xl md:text-6xl">
            <span className="text-gradient-gold">Boostez votre business,</span>
            <br /> atteignez vos objectifs !
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-primary-foreground/80">
            Démarrer l'e-commerce en 2026 — chaque samedi 13h30, à Niamey.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="overflow-hidden rounded-3xl border border-gold/30 shadow-gold">
          <img
            src={bannerImg}
            alt="Bien Business ADS — Démarrer l'e-commerce en 2026"
            width={1536}
            height={1024}
            className="h-auto w-full"
          />
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          <InfoCard icon={Calendar} title="13H30 chaque samedi" subtitle="Rendez-vous hebdomadaire" />
          <InfoCard
            icon={MapPin}
            title="Salle de conférence de Niamey"
            subtitle="Quartier Koira Kano"
          />
          <InfoCard
            icon={Phone}
            title="+227 87 37 97 15"
            subtitle="Contact / Inscription"
            href="https://wa.me/22787379715"
          />
        </div>

        <div className="mt-12 rounded-3xl border border-border bg-card p-8 shadow-card md:p-10">
          <h2 className="font-display text-2xl font-extrabold text-foreground sm:text-3xl">
            Vous allez apprendre à :
          </h2>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {learnings.map((l) => (
              <li
                key={l}
                className="flex items-start gap-3 rounded-xl bg-secondary/60 px-4 py-3 text-sm font-medium text-foreground"
              >
                <CheckCircle2 className="mt-0.5 h-5 w-5 flex-none text-gold-deep" />
                {l}
              </li>
            ))}
          </ul>

          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href="https://wa.me/22787379715"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center rounded-xl bg-gold-gradient px-6 py-3 text-sm font-bold text-primary shadow-gold transition-transform hover:scale-[1.04]"
            >
              S'inscrire via WhatsApp →
            </a>
            <a
              href="tel:+22787379715"
              className="inline-flex items-center justify-center rounded-xl border border-border bg-card px-6 py-3 text-sm font-semibold text-foreground hover:bg-accent"
            >
              Appeler maintenant
            </a>
          </div>

          <p className="mt-8 text-center font-display text-sm font-bold uppercase tracking-wider text-gold-deep">
            ✦ Bien Business ADS — Votre réussite, notre priorité ✦
          </p>
        </div>
      </section>
    </>
  );
}

function InfoCard({
  icon: Icon,
  title,
  subtitle,
  href,
}: {
  icon: typeof Calendar;
  title: string;
  subtitle: string;
  href?: string;
}) {
  const content = (
    <div className="flex items-start gap-4 rounded-2xl border border-border bg-card p-6 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-elegant">
      <div className="grid h-12 w-12 flex-none place-items-center rounded-xl bg-hero text-gold">
        <Icon className="h-6 w-6" />
      </div>
      <div>
        <div className="font-display text-base font-bold text-foreground">{title}</div>
        <div className="mt-1 text-sm text-muted-foreground">{subtitle}</div>
      </div>
    </div>
  );
  return href ? (
    <a href={href} target="_blank" rel="noreferrer">
      {content}
    </a>
  ) : (
    content
  );
}
