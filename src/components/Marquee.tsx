const messages = [
  "Transformez votre téléphone en source de revenus !",
  "Gagnez facilement sur ADS",
  "Vendez, parrainez, créez, transférez → toutes les actions rapportent",
  "Rejoignez l'opportunité !",
];

// Chaque série est répétée pour que le bandeau remplisse aussi les grands écrans
const loop = [...messages, ...messages];

export function Marquee() {
  return (
    <section
      aria-label="Annonces ADS"
      className="ads-marquee relative overflow-hidden border-y border-border bg-primary py-3 text-primary-foreground"
    >
      <style>{`
        @keyframes ads-marquee-scroll {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }
        .ads-marquee-track { animation: ads-marquee-scroll 45s linear infinite; }
        .ads-marquee:hover .ads-marquee-track { animation-play-state: paused; }
        @media (prefers-reduced-motion: reduce) {
          .ads-marquee-track { animation: none; }
        }
      `}</style>

      {/* Bords qui s'estompent */}
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-gradient-to-r from-primary to-transparent sm:w-24" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-12 bg-gradient-to-l from-primary to-transparent sm:w-24" />

      <div className="ads-marquee-track flex w-max will-change-transform">
        {[0, 1].map((copy) => (
          <ul key={copy} aria-hidden={copy === 1} className="flex shrink-0 items-center">
            {loop.map((m, i) => (
              <li
                key={i}
                className="flex items-center gap-4 pr-10 text-xs font-semibold uppercase tracking-wider sm:gap-5 sm:pr-14 sm:text-sm"
              >
                <span className="text-gold" aria-hidden="true">✦</span>
                {m}
              </li>
            ))}
          </ul>
        ))}
      </div>
    </section>
  );
}
