import { useState } from "react";
import { Copy, Share2, MessageCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export function ProductShare({ id, title, price }: { id: string; title: string; price: number }) {
  const [busy, setBusy] = useState(false);
  const getUrl = () => `https://adsplateformeniger.lovable.app/produits/${encodeURIComponent(id)}`;
  async function share(copy = false) {
    if (busy) return;
    setBusy(true);
    try {
      const url = getUrl();
      if (!copy && navigator.share) await navigator.share({ title, text: `${title} · ${Number(price).toLocaleString("fr-FR")} FCFA`, url });
      else { await navigator.clipboard.writeText(url); toast.success("Lien du produit copié"); }
    } catch (error) { if (!(error instanceof DOMException && error.name === "AbortError")) toast.error("Impossible de partager le lien"); }
    finally { setBusy(false); }
  }
  return <div className="flex flex-wrap gap-2">
    <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => share()}>{busy ? <Loader2 className="animate-spin" /> : <Share2 />}Partager</Button>
    <Button type="button" variant="ghost" size="icon" title="Copier le lien du produit" aria-label="Copier le lien du produit" disabled={busy} onClick={() => share(true)}><Copy /></Button>
    <Button type="button" variant="outline" size="sm" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${title} · ${Number(price).toLocaleString("fr-FR")} FCFA\n${getUrl()}`)}`, "_blank", "noopener,noreferrer")}><MessageCircle />WhatsApp</Button>
  </div>;
}