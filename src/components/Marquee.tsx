const messages = [
  "Transformez votre téléphone en source de revenus !",
  "Gagnez facilement sur ADS",
  "Vendez, parrainez, créez, transférez → toutes les actions rapportent",
  "Rejoignez l'opportunité !",
];

export function Marquee() {
  return (
    <div className="overflow-hidden border-y border-border bg-primary py-3 text-primary-foreground">
      <div className="flex animate-[shimmer_25s_linear_infinite] gap-12 whitespace-nowrap">
        {[...messages, ...messages, ...messages].map((m, i) => (
          <span key={i} className="flex items-center gap-12 text-sm font-semibold tracking-wide">
            <span className="text-gold">✦</span>
            {m}
          </span>
        ))}
      </div>
    </div>
  );
}
