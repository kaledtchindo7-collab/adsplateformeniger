import { Smartphone, ShoppingBag, Users, Wallet, GraduationCap, Sparkles } from "lucide-react";

const features = [
  {
    icon: Smartphone,
    title: "Téléphone = revenus",
    desc: "Transformez votre téléphone en source de revenus. Toutes les actions rapportent.",
  },
  {
    icon: ShoppingBag,
    title: "4 boutiques",
    desc: "Khaled Shop 227, Afrique Shop, AfriMonetize, Phone & Access Shop.",
  },
  {
    icon: GraduationCap,
    title: "Formations",
    desc: "Accès illimité aux formations dès votre inscription. Aperçu gratuit 30%.",
  },
  {
    icon: Users,
    title: "Parrainage",
    desc: "Gagnez 1 000 FCFA par filleul (1 500 en VIP). Réduction filleul 500 FCFA.",
  },
  {
    icon: Wallet,
    title: "Transferts",
    desc: "Transférez entre utilisateurs avec un code unique. Frais réduits.",
  },
  {
    icon: Sparkles,
    title: "VIP 👑",
    desc: "Badge VIP, frais dépôt à 2%, webinaires privés, groupe WhatsApp exclusif.",
  },
];

export function FeaturesGrid() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
      <div className="mx-auto max-w-2xl text-center">
        <span className="inline-flex items-center rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-gold-deep">
          Ce que vous gagnez
        </span>
        <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
          Gagnez facilement sur <span className="text-gradient-gold">ADS</span>
        </h2>
        <p className="mt-3 text-muted-foreground">
          Vendez, parrainez, créez, transférez. Chaque action rapporte. Rejoignez l'opportunité.
        </p>
      </div>

      <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((f) => (
          <div
            key={f.title}
            className="group relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-card transition-all hover:-translate-y-1 hover:shadow-elegant"
          >
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-hero text-gold">
              <f.icon className="h-6 w-6" />
            </div>
            <h3 className="mt-5 font-display text-lg font-bold text-foreground">{f.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
            <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-gold/10 opacity-0 blur-2xl transition-opacity group-hover:opacity-100" />
          </div>
        ))}
      </div>
    </section>
  );
}
