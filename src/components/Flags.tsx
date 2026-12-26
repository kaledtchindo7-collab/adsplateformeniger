/** Drapeaux nationaux en SVG pur (aucun emoji), 24x16, pour le sélecteur de pays. */

function Star({ cx, cy, r, fill }: { cx: number; cy: number; r: number; fill: string }) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rad = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r / 2.4;
    pts.push(`${cx + rr * Math.cos(rad)},${cy + rr * Math.sin(rad)}`);
  }
  return <polygon points={pts.join(" ")} fill={fill} />;
}

export function FlagNE({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
      <rect width="24" height="16" fill="#F2F0E6" />
      <rect width="24" height="5.34" fill="#E05206" />
      <rect y="10.66" width="24" height="5.34" fill="#0DB02B" />
      <circle cx="12" cy="8" r="2" fill="#E05206" />
    </svg>
  );
}

export function FlagBJ({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
      <rect width="10" height="16" fill="#008751" />
      <rect x="10" width="14" height="8" fill="#FCD116" />
      <rect x="10" y="8" width="14" height="8" fill="#E8112D" />
    </svg>
  );
}

export function FlagBF({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
      <rect width="24" height="8" fill="#EF2B2D" />
      <rect y="8" width="24" height="8" fill="#009E49" />
      <Star cx={12} cy={8} r={2.6} fill="#FCD116" />
    </svg>
  );
}

export function FlagCI({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
      <rect width="8" height="16" fill="#F77F00" />
      <rect x="8" width="8" height="16" fill="#FFFFFF" />
      <rect x="16" width="8" height="16" fill="#009E60" />
    </svg>
  );
}

export function FlagML({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
      <rect width="8" height="16" fill="#009E49" />
      <rect x="8" width="8" height="16" fill="#FCD116" />
      <rect x="16" width="8" height="16" fill="#EF2B2D" />
    </svg>
  );
}

export function FlagSN({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
      <rect width="8" height="16" fill="#00853F" />
      <rect x="8" width="8" height="16" fill="#FDEF42" />
      <rect x="16" width="8" height="16" fill="#E31B23" />
      <Star cx={12} cy={8} r={2.2} fill="#00853F" />
    </svg>
  );
}

export function FlagTG({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
      <rect width="24" height="16" fill="#006A4E" />
      {[1, 3, 5, 7].map((y) => (
        <rect key={y} y={(y * 16) / 9} width="24" height={16 / 9} fill="#FCD116" />
      ))}
      <rect width="10" height={16 / 9 * 5} fill="#E31B23" />
      <Star cx={5} cy={(16 / 9) * 2.5} r={2.4} fill="#FFFFFF" />
    </svg>
  );
}

export function FlagNG({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
      <rect width="8" height="16" fill="#008751" />
      <rect x="8" width="8" height="16" fill="#FFFFFF" />
      <rect x="16" width="8" height="16" fill="#008751" />
    </svg>
  );
}

export function FlagGH({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
      <rect width="24" height="5.34" fill="#CE1126" />
      <rect y="5.33" width="24" height="5.34" fill="#FCD116" />
      <rect y="10.66" width="24" height="5.34" fill="#006B3F" />
      <Star cx={12} cy={8} r={2.6} fill="#000000" />
    </svg>
  );
}

export function FlagGN({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
      <rect width="8" height="16" fill="#CE1126" />
      <rect x="8" width="8" height="16" fill="#FCD116" />
      <rect x="16" width="8" height="16" fill="#009460" />
    </svg>
  );
}

export interface Country {
  code: string;
  name: string;
  dial: string;
  digits: [number, number];
  flag: (p: { className?: string }) => React.JSX.Element;
}

/** Pays d'Afrique de l'Ouest, Niger par défaut. */
export const COUNTRIES: Country[] = [
  { code: "ne", name: "Niger", dial: "+227", digits: [8, 8], flag: FlagNE },
  { code: "bj", name: "Bénin", dial: "+229", digits: [8, 10], flag: FlagBJ },
  { code: "bf", name: "Burkina Faso", dial: "+226", digits: [8, 8], flag: FlagBF },
  { code: "ci", name: "Côte d'Ivoire", dial: "+225", digits: [10, 10], flag: FlagCI },
  { code: "ml", name: "Mali", dial: "+223", digits: [8, 8], flag: FlagML },
  { code: "sn", name: "Sénégal", dial: "+221", digits: [9, 9], flag: FlagSN },
  { code: "tg", name: "Togo", dial: "+228", digits: [8, 8], flag: FlagTG },
  { code: "ng", name: "Nigeria", dial: "+234", digits: [10, 10], flag: FlagNG },
  { code: "gh", name: "Ghana", dial: "+233", digits: [9, 9], flag: FlagGH },
  { code: "gn", name: "Guinée", dial: "+224", digits: [8, 9], flag: FlagGN },
];

export function getCountry(code: string): Country {
  return COUNTRIES.find((c) => c.code === code) ?? COUNTRIES[0];
}
