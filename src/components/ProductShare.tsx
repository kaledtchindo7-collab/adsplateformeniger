import { useState } from "react";
import { Copy, Check, Share2, MessageCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export function ProductShare({ id, title, price }: { id: string; title: string; price: number }) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const getUrl = () => `${window.location.origin}/produits/${encodeURIComponent(id)}`;
  const getText = () => `${title} · ${Number(price).toLocaleString("fr-FR")} FCFA`;

  async function share(copy = false) {
    if (busy) return;
    setBusy(true);
    try {
      const url = getUrl();
      if (!copy && navigator.share) {
        await navigator.share({ title, text: getText(), url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        toast.success("Lien du produit copié");
        setTimeout(() => setCopied(false), 2000);
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) toast.error("Impossible de partager le lien");
    } finally {
      setBusy(false);
    }
  }

  function shareWhatsApp() {
    const message = `🛍️ ${getText()}\n\nCommande sur ADS 👇\n${getUrl()}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  }

  return <div className="flex flex-wrap items-center gap-2">
    <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => share()}>{busy ? <Loader2 className="animate-spin" /> : <Share2 />}Partager</Button>
    <Button type="button" variant="ghost" size="icon" title="Copier le lien du produit" aria-label="Copier le lien du produit" disabled={busy} onClick={() => share(true)}>{copied ? <Check className="text-success" /> : <Copy />}</Button>
    <Button type="button" variant="outline" size="sm" onClick={shareWhatsApp}><MessageCircle />WhatsApp</Button>
  </div>;
}
