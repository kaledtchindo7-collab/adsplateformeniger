import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Loader2, Wallet, Smartphone, Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { startGuestProductPayment, startMemberProductPayment, checkProductPayment } from "@/lib/product-pay.functions";
import { getProductDownload } from "@/lib/downloads.functions";

interface P { id: string; title: string; price: number; seller_id: string; product_type?: string | null }
const CITIES = ["Niamey", "Zinder", "Maradi", "Tahoua", "Agadez", "Dosso", "Tillabéri", "Diffa"];
export const deliveryFee = (city: string) => (city.trim().toLowerCase() === "niamey" ? 1000 : 2500);
type Pending = { id: string; token: string };

const key = (id: string) => `ads_pay_${id}`;

export function BuyPanel({ product, onPaid }: { product: P; onPaid?: () => void }) {
  const { user } = useAuth();
  const [method, setMethod] = useState<"wallet" | "momo">("momo");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [owned, setOwned] = useState(false);
  const timer = useRef<number | null>(null);
  const isSeller = user?.id === product.seller_id;
  const physical = product.product_type === "physical";
  const [city, setCity] = useState("Niamey");
  const [address, setAddress] = useState("");
  const [dPhone, setDPhone] = useState("");
  const [notes, setNotes] = useState("");
  const fee = physical ? deliveryFee(city) : 0;
  const total = Number(product.price) + fee;
  const fmt = (n: number) => n.toLocaleString("fr-FR");
  function deliveryOk() {
    if (!physical) return true;
    if (address.trim().length < 3) { toast.error("Indiquez votre quartier / repère"); return false; }
    if (dPhone.replace(/\D/g, "").length < 8) { toast.error("Téléphone de livraison invalide"); return false; }
    return true;
  }
  const delivery = physical ? { city, address: address.trim(), phone: dPhone.trim(), notes: notes.trim() || undefined } : null;

  useEffect(() => { if (user) setMethod("wallet"); }, [user]);
  useEffect(() => {
    const raw = localStorage.getItem(key(product.id));
    if (raw) { try { setPending(JSON.parse(raw)); } catch { /* ignore */ } }
  }, [product.id]);
  useEffect(() => {
    if (!user) return;
    supabase.from("orders").select("id").eq("buyer_id", user.id).eq("product_id", product.id).in("status", ["paid", "delivered"]).limit(1)
      .then(({ data }) => setOwned(!!data?.length));
  }, [user, product.id]);

  async function check(p: Pending, silent = false) {
    const r = await checkProductPayment({ data: p });
    setStatus(r.status);
    if (r.status === "SUCCESS") {
      setFileUrl(r.url); setOwned(!!user);
      if (timer.current) window.clearInterval(timer.current);
      if (!silent) toast.success("Paiement confirmé 🎉");
      onPaid?.();
    } else if (["FAILED", "CANCELLED", "EXPIRED", "REJECTED", "NOT_FOUND"].includes(r.status)) {
      if (timer.current) window.clearInterval(timer.current);
      localStorage.removeItem(key(product.id)); setPending(null);
      if (!silent) toast.error("Paiement non abouti. Réessayez.");
    }
  }

  useEffect(() => {
    if (!pending) return;
    check(pending, true);
    let n = 0;
    timer.current = window.setInterval(() => { if (++n > 36) { window.clearInterval(timer.current!); return; } check(pending, true); }, 5000);
    return () => { if (timer.current) window.clearInterval(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending?.id]);

  async function payWallet() {
    if (!deliveryOk()) return;
    if (!confirm(`Payer ${fmt(total)} FCFA avec votre solde ADS ?`)) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("record_sale", { _product_id: product.id, ...(delivery ? { _delivery: delivery } : {}) });
    setBusy(false);
    if (error) return toast.error(error.message);
    if ((data as { ok?: boolean })?.ok) { toast.success("Achat confirmé 🎉"); setOwned(true); onPaid?.(); }
  }

  async function payMomo() {
    if (!/^\d{8}$/.test(phone)) return toast.error("Numéro Airtel Niger à 8 chiffres");
    if (!user && name.trim().length < 2) return toast.error("Indiquez votre nom");
    if (!deliveryOk()) return;
    setBusy(true);
    try {
      const r = user
        ? await startMemberProductPayment({ data: { productId: product.id, phone, delivery } })
        : await startGuestProductPayment({ data: { productId: product.id, phone, name: name.trim(), delivery } });
      if (!r.ok) return toast.error(r.error);
      const p = { id: r.id, token: r.token, checkoutUrl: r.checkoutUrl ?? null };
      localStorage.setItem(key(product.id), JSON.stringify(p));
      setPending(p); setStatus("PENDING");
      toast.info("Validez le paiement sur votre téléphone (code USSD Airtel).");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur de paiement");
    } finally { setBusy(false); }
  }

  async function download() {
    if (fileUrl) return window.open(fileUrl, "_blank", "noopener");
    setBusy(true);
    const r = await getProductDownload({ data: { productId: product.id } });
    setBusy(false);
    if (!r.ok) return toast.info(r.error);
    window.open(r.url, "_blank", "noopener");
  }

  if (isSeller) return <div className="rounded-xl border border-border p-4 text-sm text-muted-foreground">C'est votre produit.</div>;

  if (owned || status === "SUCCESS") {
    return (
      <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-3">
        <div className="font-bold text-emerald-500">✅ Produit acheté</div>
        {physical ? (
          <div className="space-y-2 text-sm">
            <p className="text-muted-foreground">🚚 Votre commande est enregistrée. Le vendeur va vous contacter pour la livraison.</p>
            <a href={`https://wa.me/22787379715?text=${encodeURIComponent(`Bonjour, j'ai acheté « ${product.title} » sur ADS. Merci pour la livraison.`)}`} target="_blank" rel="noopener noreferrer"
              className="block w-full rounded-lg bg-emerald-600 py-3 text-center font-bold text-primary-foreground">💬 Contacter sur WhatsApp</a>
          </div>
        ) : status === "SUCCESS" && !fileUrl && !user ? (
          <p className="text-sm text-muted-foreground">Le vendeur vous contactera pour la livraison.</p>
        ) : (
          <button onClick={download} disabled={busy} className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 py-3 text-sm font-bold text-primary-foreground disabled:opacity-50">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Télécharger
          </button>
        )}
      </div>
    );
  }

  if (pending) {
    return (
      <div className="rounded-xl border border-primary/40 bg-primary/5 p-4 space-y-3 text-sm">
        <div className="flex items-center gap-2 font-bold"><Loader2 className="h-4 w-4 animate-spin" /> Paiement en attente</div>
        <p className="text-muted-foreground">Confirmez sur votre téléphone Airtel Money avec votre code PIN. Cette page se met à jour automatiquement.</p>
        <a href="tel:*400%23" className="flex w-full items-center justify-center gap-2 rounded-lg bg-destructive py-3 font-bold text-destructive-foreground">📲 Ouvrir le code Airtel Money (*400#)</a>
        {(pending as { checkoutUrl?: string | null }).checkoutUrl && (
          <iframe src={(pending as { checkoutUrl?: string | null }).checkoutUrl!} title="Paiement SasPay" className="h-[520px] w-full rounded-lg border border-border bg-background" allow="payment" />
        )}
        <div className="flex gap-2">
          <button onClick={() => check(pending)} className="flex-1 rounded-lg bg-primary py-2 font-bold text-primary-foreground">J'ai payé, vérifier</button>
          <button onClick={() => { localStorage.removeItem(key(product.id)); setPending(null); setStatus(null); }} className="rounded-lg border border-border px-3">Annuler</button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border p-4 space-y-3">
      {physical && (
        <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
          <div className="text-sm font-bold">🚚 Détails de livraison</div>
          <select value={city} onChange={(e) => setCity(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
            {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} placeholder="Quartier et point de repère" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          <input value={dPhone} onChange={(e) => setDPhone(e.target.value)} inputMode="tel" maxLength={20} placeholder="Téléphone pour le livreur" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} placeholder="Instructions (facultatif)" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm min-h-16" />
          <div className="text-xs space-y-0.5 pt-1">
            <div className="flex justify-between"><span>Produit</span><span>{fmt(Number(product.price))} FCFA</span></div>
            <div className="flex justify-between"><span>Livraison ({city === "Niamey" ? "Niamey" : "Régions"})</span><span>{fmt(fee)} FCFA</span></div>
            <div className="flex justify-between font-bold text-sm border-t border-border pt-1"><span>Total</span><span>{fmt(total)} FCFA</span></div>
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => setMethod("wallet")} className={`rounded-lg border p-3 text-xs font-bold flex flex-col items-center gap-1 ${method === "wallet" ? "border-primary bg-primary/10" : "border-border"}`}>
          <Wallet className="h-4 w-4" /> Solde ADS
        </button>
        <button onClick={() => setMethod("momo")} className={`rounded-lg border p-3 text-xs font-bold flex flex-col items-center gap-1 ${method === "momo" ? "border-primary bg-primary/10" : "border-border"}`}>
          <Smartphone className="h-4 w-4" /> Airtel Money 🇳🇪
        </button>
      </div>

      {method === "wallet" ? (
        user ? (
          <button onClick={payWallet} disabled={busy} className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-50">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Payer {fmt(total)} FCFA avec mon solde
          </button>
        ) : (
          <Link to="/auth" className="block w-full rounded-lg bg-primary py-3 text-center text-sm font-bold text-primary-foreground">Se connecter pour payer avec le solde</Link>
        )
      ) : (
        <div className="space-y-2">
          {!user && (
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Votre nom" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          )}
          <div className="flex items-center rounded-lg border border-border bg-background">
            <span className="px-3 text-sm text-muted-foreground">+227</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 8))} inputMode="numeric" placeholder="Numéro Airtel" className="flex-1 bg-transparent py-2 pr-3 text-sm outline-none" />
          </div>
          <button onClick={payMomo} disabled={busy} className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-50">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Payer {fmt(total)} FCFA
          </button>
          {!user && <p className="text-[11px] text-muted-foreground">Sans compte : gardez cette page ouverte, {physical ? "la confirmation apparaîtra après paiement." : "le téléchargement apparaîtra après confirmation."}</p>}
        </div>
      )}
    </div>
  );
}
