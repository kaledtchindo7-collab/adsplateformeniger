import { Link } from "@tanstack/react-router";
import adsLogo from "@/assets/ads-logo.jpg.asset.json";

export function Footer() {
  return (
    <footer className="ads-surface border-t border-border bg-background text-foreground">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="flex items-center gap-2.5">
            <img
              src={adsLogo.url}
              alt="Logo ADS"
              className="h-10 w-10 rounded-md object-cover"
            />
            <div className="leading-tight">
              <div className="font-display text-lg font-extrabold">ADS</div>
              <div className="text-[10px] font-medium uppercase text-muted-foreground">
                Apprendre · Entreprendre · Gagner · Réussir
              </div>
            </div>
          </div>
          <p className="mt-5 max-w-md text-sm leading-relaxed text-muted-foreground">
            Les boutiques, les produits et les créations des membres ADS Niger. Un espace pour les commerçants et les entrepreneurs.
          </p>
        </div>

        <div>
          <h4 className="mb-4 font-display text-sm font-bold uppercase  text-success">
            Plateforme
          </h4>
          <ul className="space-y-2.5 text-sm text-muted-foreground">
            <li><Link to="/" className="hover:text-success">Accueil</Link></li>
            <li><Link to="/evenements" className="hover:text-success">Événements</Link></li>
            <li><Link to="/store" className="hover:text-success">Les boutiques</Link></li>
            <li><Link to="/ma-boutique" className="hover:text-success">Ma Boutique</Link></li>
            <li><Link to="/auth" className="hover:text-success">Créer un compte</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="mb-4 font-display text-sm font-bold uppercase  text-success">
            Nous contacter
          </h4>
          <ul className="space-y-2.5 text-sm text-muted-foreground">
            <li>
              <a href="https://wa.me/22787379715" target="_blank" rel="noreferrer" className="hover:text-success">
                WhatsApp · +227 87 37 97 15
              </a>
            </li>
            <li>
              <a href="https://t.me/boost?c=8006874817" target="_blank" rel="noreferrer" className="hover:text-success">
                Telegram
              </a>
            </li>
            <li>
              <a
                href="https://www.facebook.com/profile.php?id=100076013965467"
                target="_blank"
                rel="noreferrer"
                className="hover:text-success"
              >
                Facebook
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <p>© {new Date().getFullYear()} ADS Niger. Tous droits réservés.</p>
          <p>Niamey · Niger</p>
        </div>
      </div>
    </footer>
  );
}
