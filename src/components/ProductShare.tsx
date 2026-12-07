import { useEffect, useRef, useState } from "react";
import { Copy, Check, Share2, MessageCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

/** Copie le texte, avec une solution de secours pour les navigateurs sans accès au presse-papiers. */
async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // on essaie la méthode de secours
    }
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  area.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(area);
  return ok;
}

export function ProductShare({ id, title, price }: { id: string; title: string; price: number }) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const getUrl = () => `${window.location.origin}/produits/${encodeURIComponent(id)}`;
  const getText = () => `${title} · ${Number(price).toLocaleString("fr-FR")} FCFA`;

  async function share(copy = false) {
    if (busy) return;
    setBusy(true);
    try {
      const url = getUrl();
      if (!copy && typeof navigator.share === "function") {
        await navigator.share({ title, text: getText(), url });
        return;
      }
      if (await copyText(url)) {
        setCopied(true);
        toast.success("Lien du produit copié");
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 2000);
      } else {
        toast.error("Copie impossible. Ouvrez la page dans Chrome ou Safari.");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        toast.error("Impossible de partager le lien");
      }
    } finally {
      setBusy(false);
    }
  }

  function shareWhatsApp() {
    const message = `${getText()}\n\nVoir le produit sur ADS :\n${getUrl()}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => share()}>
        {busy ? <Loader2 className="animate-spin" /> : <Share2 />}Partager
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        title="Copier le lien du produit"
        aria-label="Copier le lien du produit"
        disabled={busy}
        onClick={() => share(true)}
      >
        {copied ? <Check className="text-success" /> : <Copy />}
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={shareWhatsApp}>
        <MessageCircle />WhatsApp
      </Button>
    </div>
  );
}
