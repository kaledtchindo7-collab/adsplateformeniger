import { BadgeCheck, CalendarDays, ShoppingBag, MapPin } from "lucide-react";

export function ShopTrustBar({ verified, since, sales, city }: { verified?: boolean; since?: string; sales?: number; city?: string | null }) {
  const items = [
    verified && { icon: BadgeCheck, text: "Vendeur vérifié", highlight: true },
    since && { icon: CalendarDays, text: `Membre depuis ${new Date(since).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}` },
    typeof sales === "number" && sales > 0 && { icon: ShoppingBag, text: `${sales} vente${sales > 1 ? "s" : ""}` },
    city && { icon: MapPin, text: city },
  ].filter(Boolean) as { icon: typeof BadgeCheck; text: string; highlight?: boolean }[];

  return (
    <div className="flex flex-wrap gap-2">
      {items.map(({ icon: Icon, text, highlight }) => (
        <span key={text} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${highlight ? "bg-success/15 text-success" : "bg-secondary"}`}>
          <Icon className="h-3.5 w-3.5" />{text}
        </span>
      ))}
    </div>
  );
}
