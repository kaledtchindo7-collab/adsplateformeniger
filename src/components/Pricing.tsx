import { Check, Crown } from "lucide-react";

const plans = [
  {
    name: "Classique",
    price: "1 600",
    href: "https://pay.yelen.co/pay/NJYJ-4SP7",
    features: [
      "Accès à toutes les formations",
      "Boutiques & marketplace",
      "Parrainage 1 000 FCFA / filleul",
      "Frais dépôt 4%",
      "Transferts entre utilisateurs",
    ],
    highlight: false,
  },
  {
    name: "VIP",
    price: "2 600",
    href: "https://pay.yelen.co/pay/V5ZV-9DDU",
    features: [
      "Tout le plan Classique",
      "Badge 👑 VIP",
      "Frais dépôt réduit à 2%",
      "Parrainage 1 500 FCFA / filleul",
      "Webinaires privés + groupe WhatsApp VIP",
      "Certificat VIP",
    ],
    highlight: true,
  },
];

export function Pricing() {
  return (
    <section className="bg-secondary/40 py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-gold-deep">
            Tarifs
          </span>
          <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            Choisissez votre plan
          </h2>
          <p className="mt-3 text-muted-foreground">
            Inscription unique. Tous les comptes sont validés manuellement par l'administration.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2">
          {plans.map((p) => (
            <div
              key={p.name}
              className={`relative overflow-hidden rounded-3xl border p-8 shadow-card ${
                p.highlight
                  ? "border-gold bg-primary text-primary-foreground shadow-gold"
                  : "border-border bg-card"
              }`}
            >
              {p.highlight && (
                <div className="absolute right-6 top-6 inline-flex items-center gap-1.5 rounded-full bg-gold-gradient px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-primary">
                  <Crown className="h-3.5 w-3.5" /> Recommandé
                </div>
              )}
              <h3 className={`font-display text-xl font-extrabold ${p.highlight ? "text-gold" : "text-foreground"}`}>
                {p.name}
              </h3>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="font-display text-5xl font-extrabold">{p.price}</span>
                <span className={`text-sm font-semibold ${p.highlight ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                  FCFA
                </span>
              </div>
              <p className={`mt-1 text-xs uppercase tracking-wider ${p.highlight ? "text-primary-foreground/60" : "text-muted-foreground"}`}>
                Paiement unique · Yelen Pay
              </p>

              <ul className="mt-6 space-y-3">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-3 text-sm">
                    <span
                      className={`mt-0.5 grid h-5 w-5 flex-none place-items-center rounded-full ${
                        p.highlight ? "bg-gold text-primary" : "bg-success/15 text-success"
                      }`}
                    >
                      <Check className="h-3 w-3" />
                    </span>
                    <span className={p.highlight ? "text-primary-foreground/90" : "text-foreground/85"}>
                      {f}
                    </span>
                  </li>
                ))}
              </ul>

              <a
                href={p.href}
                target="_blank"
                rel="noreferrer"
                className={`mt-8 inline-flex w-full items-center justify-center rounded-xl px-5 py-3 text-sm font-bold transition-transform hover:scale-[1.02] ${
                  p.highlight
                    ? "bg-gold-gradient text-primary shadow-gold"
                    : "bg-primary text-primary-foreground"
                }`}
              >
                S'inscrire — {p.price} FCFA
              </a>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
