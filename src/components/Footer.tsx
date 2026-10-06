import { Link } from "@tanstack/react-router";
import adsLogo from "@/assets/ads-logo.jpg.asset.json";

export function Footer() {
  return (
    <footer className="mt-24 border-t border-border bg-primary text-primary-foreground">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="flex items-center gap-2.5">
            <img
              src={adsLogo.url}
              alt="Logo ADS"
              className="h-10 w-10 rounded-xl object-cover"
            />
            <div className="leading-tight">
              <div className="font-display text-lg font-extrabold">ADS</div>
              <div className="text-[10px] font-medium uppercase tracking-[0.2em] text-primary-foreground/60">
                Apprendre · Entreprendre · Gagner · Réussir
              </div>
            </div>
          </div>
          <p className="mt-5 max-w-md text-sm leading-relaxed text-primary-foreground/70">
            La plateforme africaine qui transforme votre téléphone en source de revenus. Vendez, parrainez,
            apprenez, transférez — chaque action rapporte.
          </p>
        </div>

        <div>
          <h4 className="mb-4 font-display text-sm font-bold uppercase tracking-wider text-gold">
            Plateforme
          </h4>
          <ul className="space-y-2.5 text-sm text-primary-foreground/75">
            <li><Link to="/" className="hover:text-gold">Accueil</Link></li>
            <li><Link to="/evenements" className="hover:text-gold">Événements</Link></li>
            <li>
              <a href="https://pay.yelen.co/pay/NJYJ-4SP7" target="_blank" rel="noreferrer" className="hover:text-gold">
                Inscription Classique
              </a>
            </li>
            <li>
              <a href="https://pay.yelen.co/pay/V5ZV-9DDU" target="_blank" rel="noreferrer" className="hover:text-gold">
                Inscription VIP 👑
              </a>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="mb-4 font-display text-sm font-bold uppercase tracking-wider text-gold">
            Nous contacter
          </h4>
          <ul className="space-y-2.5 text-sm text-primary-foreground/75">
            <li>
              <a href="https://wa.me/22787379715" target="_blank" rel="noreferrer" className="hover:text-gold">
                WhatsApp · +227 87 37 97 15
              </a>
            </li>
            <li>
              <a href="https://t.me/boost?c=8006874817" target="_blank" rel="noreferrer" className="hover:text-gold">
                Telegram
              </a>
            </li>
            <li>
              <a
                href="https://www.facebook.com/profile.php?id=100076013965467"
                target="_blank"
                rel="noreferrer"
                className="hover:text-gold"
              >
                Facebook
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-primary-foreground/10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-primary-foreground/60 sm:flex-row sm:px-6">
          <p>© {new Date().getFullYear()} ADS Platform. Tous droits réservés.</p>
          <p>Niamey · Niger · 🇳🇪</p>
        </div>
      </div>
    </footer>
  );
}
