import { createFileRoute } from "@tanstack/react-router";
import { HeroCarousel } from "@/components/HeroCarousel";
import { StatsBar } from "@/components/StatsBar";
import { FeaturesGrid } from "@/components/FeaturesGrid";
import { Pricing } from "@/components/Pricing";
import { Marquee } from "@/components/Marquee";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ADS — Apprendre · Entreprendre · Gagner · Réussir" },
      {
        name: "description",
        content:
          "Transformez votre téléphone en source de revenus. Vendez, parrainez, apprenez, transférez sur la plateforme ADS. +50 000 utilisateurs, +250M FCFA gagnés.",
      },
      { property: "og:title", content: "ADS — Apprendre · Entreprendre · Gagner · Réussir" },
      {
        property: "og:description",
        content: "Transformez votre téléphone en source de revenus. Vendez, parrainez, apprenez, transférez sur la plateforme ADS. +50 000 utilisateurs, +250M FCFA gagnés.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <>
      <HeroCarousel />
      <Marquee />
      <StatsBar />
      <FeaturesGrid />
      <Pricing />
    </>
  );
}
