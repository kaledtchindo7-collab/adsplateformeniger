import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Store, UtensilsCrossed, BookOpen, QrCode, Sparkles } from "lucide-react";

/**
 * Animation d'accueil /auth : jeune entrepreneur moderne en SVG léger + Framer Motion.
 * Hauteur maîtrisée (max 160 px) pour ne jamais gêner le clavier mobile sur 3G.
 * Halo orange #FF6B35 à 12 %.
 */
function EntrepreneurSvg() {
  return (
    <svg
      viewBox="0 0 300 150"
      className="h-[150px] w-full max-w-[300px]"
      role="img"
      aria-label="Illustration d'un jeune entrepreneur sur ADS"
    >
      {/* Halo orange 12 % */}
      <circle cx="150" cy="80" r="72" fill="#FF6B35" opacity="0.12" />
      <circle cx="150" cy="80" r="52" fill="#FF6B35" opacity="0.08" />

      {/* Courbe de croissance */}
      <motion.path
        d="M208 96 L222 82 L232 90 L248 66"
        fill="none"
        stroke="#00D4AA"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 1.6, ease: "easeInOut" }}
      />
      <circle cx="248" cy="66" r="4" fill="#00D4AA" />

      {/* Personnage */}
      <motion.g
        animate={{ y: [0, -4, 0] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
      >
        {/* jambes */}
        <path d="M138 108 L136 134 L146 134 L148 108 Z" fill="#1E293B" />
        <path d="M154 108 L154 134 L164 134 L164 108 Z" fill="#1E293B" />
        {/* torse (veste orange) */}
        <path d="M130 74 Q150 62 172 74 L176 110 Q150 118 126 110 Z" fill="#FF6B35" />
        {/* col */}
        <path d="M144 72 Q150 68 156 72 L154 78 L146 78 Z" fill="#111827" />
        {/* tête */}
        <circle cx="150" cy="56" r="13" fill="#D9A066" />
        {/* cheveux */}
        <path d="M137 52 Q138 40 150 40 Q163 40 163 52 Q163 46 158 45 Q152 43 146 45 Q139 46 137 52 Z" fill="#1E293B" />
        {/* bras tenant un téléphone */}
        <path d="M168 80 L186 92 L182 99 L164 88 Z" fill="#FF6B35" />
        <rect x="184" y="88" width="11" height="17" rx="2" fill="#111827" stroke="#FF6B35" strokeWidth="1.5" transform="rotate(10 189 96)" />
        {/* autre bras */}
        <path d="M132 80 L118 92 L122 99 L138 88 Z" fill="#FF6B35" />
      </motion.g>

      {/* Pièces flottantes */}
      <motion.circle
        cx="94" cy="60" r="7" fill="none" stroke="#FF6B35" strokeWidth="2"
        animate={{ y: [0, -6, 0], opacity: [0.5, 1, 0.5] }}
        transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.circle
        cx="206" cy="48" r="5" fill="none" stroke="#00D4AA" strokeWidth="2"
        animate={{ y: [0, -5, 0], opacity: [0.4, 1, 0.4] }}
        transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* Sol */}
      <ellipse cx="150" cy="140" rx="64" ry="6" fill="#FF6B35" opacity="0.10" />
    </svg>
  );
}

interface Sector {
  icon: typeof Store;
  title: string;
  text: string;
}

const WELCOME = {
  title: "Y a wo ni ! Bienvenue sur ADS",
  text: "La plateforme panafricaine pour apprendre, entreprendre, gagner et réussir.",
  icon: Sparkles,
};

const SECTORS: Sector[] = [
  {
    icon: Store,
    title: "Boutiques & Mode",
    text: "Vendez à Niamey, Bamako, Abidjan, Cotonou ou Lomé, encaissez par Mobile Money et livrez partout.",
  },
  {
    icon: UtensilsCrossed,
    title: "Restaurants & Fast-food",
    text: "Menu digital par QR Code sur chaque table et commandes en direct.",
  },
  {
    icon: BookOpen,
    title: "Produits Digitaux & Formations",
    text: "Vendez e-books et cours 24h/24 en Afrique de l'Ouest et recevez 80 % de chaque vente.",
  },
  {
    icon: QrCode,
    title: "Services & ADS Pay",
    text: "Encaissez par scan QR et retirez sur Airtel Money et Moov Africa.",
  },
];

const SLIDES = [WELCOME, ...SECTORS];
const INTERVAL_MS = 4500;

/** Bulle élégante : message d'accueil panafricain puis rotation des 4 secteurs, pastilles cliquables. */
export function AuthHero() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const t = window.setInterval(() => setIndex((i) => (i + 1) % SLIDES.length), INTERVAL_MS);
    return () => window.clearInterval(t);
  }, [index]);

  const slide = SLIDES[index];
  const Icon = slide.icon;

  return (
    <div aria-hidden={false} className="w-full select-none">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="flex justify-center"
      >
        <EntrepreneurSvg />
      </motion.div>

      <div
        role="status"
        aria-live="polite"
        className="mt-1 rounded-xl border border-primary/60 bg-card px-4 py-3"
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={index}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.25 }}
            className="flex items-start gap-3"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary">
              <Icon className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-bold uppercase tracking-wider text-primary">
                {slide.title}
              </span>
              <span className="mt-0.5 block text-sm leading-snug text-card-foreground">
                {slide.text}
              </span>
            </span>
          </motion.div>
        </AnimatePresence>

        <div className="mt-2.5 flex items-center justify-center gap-2">
          {SLIDES.map((s, i) => (
            <button
              key={s.title}
              type="button"
              aria-label={`Afficher : ${s.title}`}
              aria-current={i === index}
              onClick={() => setIndex(i)}
              className={`h-2 rounded-full transition-all ${
                i === index ? "w-5 bg-primary" : "w-2 bg-muted-foreground/40 hover:bg-muted-foreground/70"
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
