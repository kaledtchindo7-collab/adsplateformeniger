import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Bot, GraduationCap, Store, Globe, Clapperboard, Truck, Wallet,
  ArrowDownLeft, ArrowUpRight, ArrowLeftRight, CreditCard, Coins, Users,
  Bell, UserCog, Package, BarChart3, ArrowRight, BadgeCheck, ArrowLeft,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export const Route = createFileRoute("/_authenticated/services")({
  component: ServicesPage,
});

const groups: { title: string; items: { to: string; label: string; desc: string; icon: LucideIcon }[] }[] = [
  {
    title: "Commerce",
    items: [
      { to: "/ma-boutique", label: "Ma Boutique", desc: "Créer et gérer votre boutique", icon: Store },
      { to: "/produits", label: "Mes Produits", desc: "Publier et suivre vos articles", icon: Package },
      { to: "/store", label: "ADS Store", desc: "Catalogue des produits et boutiques", icon: Globe },
      { to: "/commandes-vendeur", label: "Commandes reçues", desc: "Traiter les commandes clients", icon: Truck },
    ],
  },
  {
    title: "Argent",
    items: [
      { to: "/wallet", label: "Portefeuille", desc: "Solde et détails du compte", icon: Wallet },
      { to: "/depot", label: "Déposer", desc: "Recharger votre compte ADS", icon: ArrowDownLeft },
      { to: "/retrait", label: "Retirer", desc: "Airtel Money, Moov Africa…", icon: ArrowUpRight },
      { to: "/transfert", label: "Transférer", desc: "Envoyer à un autre membre", icon: ArrowLeftRight },
      { to: "/carte", label: "Carte virtuelle", desc: "Payer en ligne partout", icon: CreditCard },
      { to: "/monetisation", label: "Monétisation", desc: "Ventes, commissions et revenus", icon: Coins },
    ],
  },
  {
    title: "Croissance",
    items: [
      { to: "/formations", label: "Formations", desc: "Apprendre et vendre des cours", icon: GraduationCap },
      { to: "/createurs", label: "Espace créateurs", desc: "Publier et monétiser vos créations", icon: Clapperboard },
      { to: "/parrainage", label: "Parrainage", desc: "Gagner avec vos filleuls", icon: Users },
      { to: "/livraison", label: "Livraison", desc: "Faire livrer vos commandes", icon: Truck },
    ],
  },
  {
    title: "Compte & aide",
    items: [
      { to: "/assistant", label: "Assistant IA", desc: "Aide 24/7 sur toutes vos questions", icon: Bot },
      { to: "/verification", label: "Vérification d'identité", desc: "Obtenir le badge Vérifié", icon: BadgeCheck },
      { to: "/suivi", label: "Suivi & historique", desc: "Statistiques et opérations", icon: BarChart3 },
      { to: "/parametres", label: "Paramètres", desc: "Profil, notifications, sécurité", icon: UserCog },
      { to: "/connect", label: "ADS Connect", desc: "Communauté et annonces", icon: Bell },
    ],
  },
];

function ServicesPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-1 px-2 sm:px-4">
          <Link to="/dashboard" aria-label="Retour au tableau de bord" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-foreground transition hover:bg-accent active:scale-95">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="min-w-0 flex-1 truncate font-display text-base font-bold text-foreground sm:text-lg">
            Tous les services ADS
          </h1>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-4">
        {groups.map((g) => (
          <section key={g.title}>
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">{g.title}</h2>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {g.items.map((i) => {
                const Icon = i.icon;
                return (
                  <Link
                    key={i.to}
                    to={i.to}
                    className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 transition hover:border-primary/60"
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-foreground">{i.label}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">{i.desc}</span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
