import * as React from "react";
import { cn } from "@/lib/utils";

const css = `
@keyframes ads-shimmer { 100% { transform: translateX(100%); } }
@media (prefers-reduced-motion: reduce) { .ads-skeleton::before { animation: none !important; } }
`;

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <>
      <style>{css}</style>
      <div
        aria-hidden="true"
        className={cn(
          "ads-skeleton relative overflow-hidden rounded-md bg-muted",
          "before:absolute before:inset-0 before:-translate-x-full",
          "before:bg-gradient-to-r before:from-transparent before:via-foreground/10 before:to-transparent",
          "before:animate-[ads-shimmer_1.6s_ease-in-out_infinite]",
          className,
        )}
        {...props}
      />
    </>
  );
}

/* Carte produit : mêmes proportions que ProductTile, pour éviter les sauts de mise en page */
function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card" role="status" aria-label="Chargement du produit">
      <Skeleton className="aspect-square w-full rounded-none" />
      <div className="space-y-3 p-3 sm:p-4">
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-1/3" />
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-9 w-full rounded-lg" />
      </div>
    </div>
  );
}

/* Carte boutique : mêmes proportions que ShopTile */
function ShopCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card" role="status" aria-label="Chargement de la boutique">
      <Skeleton className="h-16 w-full rounded-none" />
      <div className="-mt-8 px-5 pb-5">
        <Skeleton className="h-16 w-16 rounded-xl border-4 border-card" />
        <Skeleton className="mt-3 h-4 w-2/3" />
        <Skeleton className="mt-2 h-3 w-1/3" />
        <Skeleton className="mt-3 h-6 w-24 rounded-full" />
      </div>
    </div>
  );
}

/* Grille prête à l'emploi */
function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}

export { Skeleton, ProductCardSkeleton, ShopCardSkeleton, ProductGridSkeleton };
