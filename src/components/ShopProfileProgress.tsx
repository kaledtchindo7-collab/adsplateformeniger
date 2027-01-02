import { ArrowRight, BadgeCheck, CheckCircle2, ChevronDown, Circle } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

type Shop = {
  name?: string | null;
  description?: string | null;
  logo_url?: string | null;
  banner_url?: string | null;
  city?: string | null;
  delivery_policy?: string | null;
  verified?: boolean | null;
};

type Step = { key: string; label: string; hint: string; done: boolean };

const DESCRIPTION_MIN = 40;

export function ShopProfileProgress({
  shop,
  productCount,
  editTo = "/dashboard",
}: {
  shop: Shop;
  /** Nombre de produits publiés par la boutique (critère de complétion). */
  productCount?: number | null;
  editTo?: string;
}) {
  const descriptionLength = (shop.description ?? "").trim().length;

  const steps: Step[] = [
    {
      key: "name",
      label: "Nom de la boutique",
      hint: "Choisissez un nom simple, que vos clients retiennent facilement.",
      done: !!shop.name?.trim(),
    },
    {
      key: "description",
      label: "Description",
      hint:
        descriptionLength > 0
          ? `Encore ${DESCRIPTION_MIN - descriptionLength} caractères pour expliquer ce que vous vendez.`
          : `Expliquez ce que vous vendez en quelques phrases (${DESCRIPTION_MIN} caractères minimum).`,
      done: descriptionLength >= DESCRIPTION_MIN,
    },
    {
      key: "logo",
      label: "Logo",
      hint: "Un logo net rassure les acheteurs et rend votre boutique reconnaissable.",
      done: !!shop.logo_url,
    },
    {
      key: "product",
      label: "Premier produit publié",
      hint:
        "Publiez au moins un produit : vos clients commandent ensuite via la messagerie interne ADS, sans exposer votre numéro.",
      done: (productCount ?? 0) > 0,
    },
    {
      key: "city",
      label: "Ville",
      hint: "Indiquez où vous êtes, pour que les acheteurs sachent où commander.",
      done: !!shop.city?.trim(),
    },
    {
      key: "banner",
      label: "Bannière de couverture",
      hint: "Une image large qui présente votre univers en haut de la page de la boutique.",
      done: !!shop.banner_url,
    },
    {
      key: "delivery",
      label: "Livraison et retours",
      hint: "Précisez vos délais, vos zones de livraison et vos conditions de retour.",
      done: !!shop.delivery_policy?.trim(),
    },
  ];

  const todo = steps.filter((s) => !s.done);
  const finished = steps.filter((s) => s.done);
  const percent = Math.round((finished.length / steps.length) * 100);
  const next = todo[0];
  const rest = todo.slice(1);

  return (
    <section aria-label="Profil de la boutique" className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">Profil de la boutique</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {todo.length === 0
              ? "Votre profil est complet."
              : `${todo.length} étape${todo.length > 1 ? "s" : ""} restante${todo.length > 1 ? "s" : ""}`}
          </p>
        </div>
        <span className="font-display text-2xl font-extrabold tabular-nums text-primary">{percent}%</span>
      </div>

      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-secondary"
        role="progressbar"
        aria-label="Complétion du profil"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={`${percent} pour cent complété`}
      >
        <div className="h-full rounded-full bg-primary transition-all duration-500 motion-reduce:transition-none" style={{ width: `${percent}%` }} />
      </div>

      {next && (
        <div className="mt-5 rounded-lg border border-primary/30 bg-primary/5 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Prochaine étape</p>
          <p className="mt-1 font-medium">{next.label}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{next.hint}</p>
          <Button size="sm" className="mt-3" asChild>
            <Link to={editTo as never}>
              Compléter maintenant
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      )}

      {rest.length > 0 && (
        <ul className="mt-4 space-y-2">
          {rest.map((s) => (
            <li key={s.key} className="flex items-center gap-2 text-sm">
              <Circle className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span>{s.label}</span>
            </li>
          ))}
        </ul>
      )}

      {finished.length > 0 && (
        <details className="group mt-4">
          <summary className="flex cursor-pointer list-none items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
            Étapes terminées ({finished.length})
          </summary>
          <ul className="mt-3 space-y-2">
            {finished.map((s) => (
              <li key={s.key} className="flex items-center gap-2 text-sm text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                <span>{s.label}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {/* Le badge est attribué par ADS : il ne dépend pas du vendeur et n'entre pas dans le pourcentage */}
      <div className="mt-5 flex items-start gap-2 border-t border-border pt-4 text-sm">
        <BadgeCheck className={`mt-0.5 h-4 w-4 shrink-0 ${shop.verified ? "text-success" : "text-muted-foreground"}`} aria-hidden="true" />
        {shop.verified ? (
          <span className="font-medium text-success">Vendeur vérifié</span>
        ) : (
          <span className="text-muted-foreground">Le badge « Vendeur vérifié » est attribué par ADS après vérification de votre profil.</span>
        )}
      </div>
    </section>
  );
}
