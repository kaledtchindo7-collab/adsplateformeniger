import { useEffect, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import heroImg from "@/assets/hero-emploi-opportunite.jpg";
import bannerImg from "@/assets/banner-business-ads.jpg";

type Slide = {
  img: string;
  alt: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  cta: { label: string; href: string };
};

const slides: Slide[] = [
  {
    img: heroImg,
    alt: "Emploi vs Opportunité — Osez l'opportunité",
    eyebrow: "Votre choix d'aujourd'hui définit votre avenir",
    title: "Emploi ou Opportunité ?",
    subtitle:
      "La sécurité vous maintient où vous êtes. L'opportunité vous propulse là où vous voulez aller.",
    cta: { label: "Osez l'opportunité", href: "https://pay.yelen.co/pay/NJYJ-4SP7" },
  },
  {
    img: bannerImg,
    alt: "Business ADS — Démarrer l'e-commerce en 2026",
    eyebrow: "Bien Business ADS présente",
    title: "Boostez votre business",
    subtitle:
      "Chaque samedi 13h30 — Salle de conférence de Niamey, Quartier Koira Kano. Inscrivez-vous au prochain événement.",
    cta: { label: "Voir les événements", href: "/evenements" },
  },
];

export function HeroCarousel() {
  const [emblaRef, embla] = useEmblaCarousel({ loop: true, align: "start" });
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    if (!embla) return;
    const onSelect = () => setSelected(embla.selectedScrollSnap());
    embla.on("select", onSelect);
    const id = setInterval(() => embla.scrollNext(), 6000);
    return () => {
      embla.off("select", onSelect);
      clearInterval(id);
    };
  }, [embla]);

  return (
    <section className="relative overflow-hidden bg-primary">
      <div className="pointer-events-none absolute inset-0 bg-gradient-radial-gold" />
      <div className="overflow-hidden" ref={emblaRef}>
        <div className="flex">
          {slides.map((s, i) => (
            <div key={i} className="relative min-w-0 flex-[0_0_100%]">
              <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-2 md:items-center md:py-20">
                <div className="text-primary-foreground">
                  <span className="inline-flex items-center rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-gold">
                    {s.eyebrow}
                  </span>
                  <h1 className="mt-5 font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl md:text-6xl">
                    <span className="text-gradient-gold">{s.title}</span>
                  </h1>
                  <p className="mt-5 max-w-xl text-base leading-relaxed text-primary-foreground/80 sm:text-lg">
                    {s.subtitle}
                  </p>
                  <div className="mt-7 flex flex-wrap gap-3">
                    <a
                      href={s.cta.href}
                      target={s.cta.href.startsWith("http") ? "_blank" : undefined}
                      rel="noreferrer"
                      className="inline-flex items-center justify-center rounded-xl bg-gold-gradient px-6 py-3 text-sm font-bold text-primary shadow-gold transition-transform hover:scale-[1.04]"
                    >
                      {s.cta.label} →
                    </a>
                    <a
                      href="https://wa.me/22787379715"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center rounded-xl border border-primary-foreground/30 px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-foreground/10"
                    >
                      Nous écrire
                    </a>
                  </div>
                </div>

                <div className="relative">
                  <div className="overflow-hidden rounded-3xl border border-gold/30 shadow-gold">
                    <img
                      src={s.img}
                      alt={s.alt}
                      width={1536}
                      height={1024}
                      loading={i === 0 ? "eager" : "lazy"}
                      className="h-auto w-full"
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-4 z-10 flex items-center justify-center gap-2">
        {slides.map((_, i) => (
          <button
            key={i}
            aria-label={`Aller à la slide ${i + 1}`}
            onClick={() => embla?.scrollTo(i)}
            className={`h-2 rounded-full transition-all ${
              selected === i ? "w-8 bg-gold" : "w-2 bg-primary-foreground/40"
            }`}
          />
        ))}
      </div>

      <button
        aria-label="Précédent"
        onClick={() => embla?.scrollPrev()}
        className="absolute left-2 top-1/2 z-10 hidden -translate-y-1/2 rounded-full border border-primary-foreground/20 bg-primary/60 p-2 text-primary-foreground backdrop-blur md:block"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button
        aria-label="Suivant"
        onClick={() => embla?.scrollNext()}
        className="absolute right-2 top-1/2 z-10 hidden -translate-y-1/2 rounded-full border border-primary-foreground/20 bg-primary/60 p-2 text-primary-foreground backdrop-blur md:block"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </section>
  );
}
