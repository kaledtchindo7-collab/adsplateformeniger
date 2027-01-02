import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Wallet, Smartphone, Download, PackageX } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import {
  startGuestProductPayment,
  startMemberProductPayment,
  checkProductPayment,
  confirmProductPaymentOtp,
  retryProductPayment,
} from "@/lib/product-pay.functions";
import { sendSaleEmails } from "@/lib/member-emails.functions";
import { getProductDownload } from "@/lib/downloads.functions";
import { useSaspayOptions } from "@/hooks/use-saspay-options";
import { ChatButton } from "@/components/ChatButton";
import { AddToCartButton } from "@/components/AddToCartButton";

interface P {
  id: string;
  title: string;
  price: number;
  seller_id: string;
  product_type?: string | null;
  stock_qty?: number | null;
}
const CITIES = ["Niamey", "Zinder", "Maradi", "Tahoua", "Agadez", "Dosso", "Tillabéri", "Diffa"];
export const deliveryFee = (city: string) => (city.trim().toLowerCase() === "niamey" ? 1000 : 2500);
type Pending = { id: string; token: string; checkoutUrl?: string | null };

const key = (id: string) => `ads_pay_${id}`;

export function BuyPanel({
  product,
  shop,
  onPaid,
}: {
  product: P;
  /** Boutique du vendeur (regroupement du panier par vendeur). */
  shop?: { id: string; name: string };
  onPaid?: () => void;
}) {
  const { user } = useAuth();
  const startGuest = useServerFn(startGuestProductPayment);
  const startMember = useServerFn(startMemberProductPayment);
  const checkPayment = useServerFn(checkProductPayment);
  const confirmOtp = useServerFn(confirmProductPaymentOtp);
  const retryPayment = useServerFn(retryProductPayment);
  const sendSaleMail = useServerFn(sendSaleEmails);
  const options = useSaspayOptions();
  const [method, setMethod] = useState<"wallet" | "momo">("momo");
  const [phone, setPhone] = useState("+227");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [owned, setOwned] = useState(false);
  const [otp, setOtp] = useState("");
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
    if (address.trim().length < 3) {
      toast.error("Indiquez votre quartier / repère");
      return false;
    }
    if (dPhone.replace(/\D/g, "").length < 8) {
      toast.error("Téléphone de livraison invalide");
      return false;
    }
    return true;
  }
  const delivery = physical
    ? { city, address: address.trim(), phone: dPhone.trim(), notes: notes.trim() || undefined }
    : null;

  useEffect(() => {
    if (user) setMethod("wallet");
  }, [user]);
  useEffect(() => {
    const raw = localStorage.getItem(key(product.id));
    if (raw) {
      try {
        setPending(JSON.parse(raw));
      } catch {
        /* ignore */
      }
    }
  }, [product.id]);
  useEffect(() => {
    if (!user) return;
    supabase
      .from("orders")
      .select("id")
      .eq("buyer_id", user.id)
      .eq("product_id", product.id)
      .in("status", ["paid", "delivered"])
      .limit(1)
      .then(({ data }) => setOwned(!!data?.length));
  }, [user, product.id]);

  async function check(p: Pending, silent = false) {
    const r = await checkPayment({ data: { id: p.id, token: p.token } });
    setStatus(r.status);
    if (r.status === "SUCCESS") {
      setFileUrl(r.url);
      setOwned(!!user);
      if (timer.current) window.clearInterval(timer.current);
      if (!silent) toast.success("Paiement confirmé");
      onPaid?.();
    } else if (["FAILED", "CANCELLED", "EXPIRED", "REJECTED", "NOT_FOUND"].includes(r.status)) {
      if (timer.current) window.clearInterval(timer.current);
      localStorage.removeItem(key(product.id));
      setPending(null);
      if (!silent) toast.error("Paiement non abouti. Réessayez.");
    } else if (r.status === "VERIFICATION_FAILED" && !silent) {
      toast.error("Contrôle de sécurité non conforme : la vente n'a pas été créditée.");
    }
  }

  useEffect(() => {
    if (!pending) return;
    check(pending, true);
    let n = 0;
    timer.current = window.setInterval(() => {
      if (++n > 36) {
        window.clearInterval(timer.current!);
        return;
      }
      check(pending, true);
    }, 5000);
    return () => {
      if (timer.current) window.clearInterval(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending?.id]);

  async function payWallet() {
    if (!deliveryOk()) return;
    if (!confirm(`Payer ${fmt(total)} FCFA avec votre solde ADS ?`)) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("record_sale", {
      _product_id: product.id,
      ...(delivery ? { _delivery: delivery } : {}),
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    if ((data as { ok?: boolean })?.ok) {
      toast.success("Achat confirmé");
      setOwned(true);
      onPaid?.();
      // Emails vendeur + acheteur — meilleure effort, jamais bloquant.
      const orderId = (data as { order_id?: string })?.order_id;
      if (orderId) void sendSaleMail({ data: { orderId } }).catch(() => {});
    }
  }

  async function payMomo() {
    if (!/^\+?[0-9]{8,15}$/.test(phone))
      return toast.error("Saisissez le numéro international, par exemple +227…");
    if (!options.network) return toast.error("Aucun opérateur actif n'est disponible pour ce pays");
    if (!user && name.trim().length < 2) return toast.error("Indiquez votre nom");
    if (!deliveryOk()) return;
    setBusy(true);
    try {
      const input = {
        productId: product.id,
        phone,
        country: options.country,
        network: options.network,
        delivery,
      };
      const r = user
        ? await startMember({ data: input })
        : await startGuest({ data: { ...input, name: name.trim() } });
      if (!r.ok) return toast.error(r.error);
      const p = { id: r.id, token: r.token, checkoutUrl: r.checkoutUrl ?? null };
      localStorage.setItem(key(product.id), JSON.stringify(p));
      setPending(p);
      setStatus("PENDING");
      toast.info("Validez le paiement sur votre téléphone, puis la page se mettra à jour.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur de paiement");
    } finally {
      setBusy(false);
    }
  }

  async function submitOtp() {
    if (!pending || !/^[0-9]{4,8}$/.test(otp)) return toast.error("Saisissez le code reçu par SMS");
    setBusy(true);
    try {
      const r = await confirmOtp({ data: { id: pending.id, token: pending.token, otp } });
      if (!r.ok) return toast.error(r.error);
      setOtp("");
      toast.success("Code transmis à SasPay. La vérification va continuer.");
      await check(pending, true);
    } finally {
      setBusy(false);
    }
  }

  async function retryWithMethod() {
    if (!pending || !options.network) return;
    setBusy(true);
    try {
      const r = await retryPayment({
        data: { id: pending.id, token: pending.token, method: options.network },
      });
      if (!r.ok) return toast.error(r.error);
      const updated = { ...pending, checkoutUrl: r.checkoutUrl };
      setPending(updated);
      localStorage.setItem(key(product.id), JSON.stringify(updated));
      toast.success("Nouvelle demande envoyée sans créer un second paiement.");
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    if (fileUrl) return window.open(fileUrl, "_blank", "noopener");
    setBusy(true);
    const r = await getProductDownload({ data: { productId: product.id } });
    setBusy(false);
    if (!r.ok) return toast.info(r.error);
    window.open(r.url, "_blank", "noopener");
  }

  if (isSeller)
    return (
      <div className="rounded-xl border border-border p-4 text-sm text-muted-foreground">
        C'est votre produit.
      </div>
    );

  // Panier intelligent : ajouter au panier / ajuster la quantité sans payer tout de suite.

  if (owned || status === "SUCCESS") {
    return (
      <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-3">
        <div className="font-bold text-emerald-500">Produit acheté</div>
        {physical ? (
          <div className="space-y-2 text-sm">
            <p className="text-muted-foreground">
              Votre commande est enregistrée. Le vendeur va vous contacter pour la livraison.
            </p>
            <ChatButton
              otherUserId={product.seller_id}
              productId={product.id}
              label="Discuter avec le vendeur"
              className="w-full py-3"
            />
          </div>
        ) : status === "SUCCESS" && !fileUrl && !user ? (
          <p className="text-sm text-muted-foreground">
            Le téléchargement sera disponible si le vendeur a joint un fichier. Sinon, contactez la
            boutique.
          </p>
        ) : (
          <button
            onClick={download}
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 py-3 text-sm font-bold text-primary-foreground disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}{" "}
            Télécharger
          </button>
        )}
      </div>
    );
  }

  if (pending) {
    return (
      <div className="rounded-xl border border-primary/40 bg-primary/5 p-4 space-y-3 text-sm">
        <div className="flex items-center gap-2 font-bold">
          <Loader2 className="h-4 w-4 animate-spin" /> Paiement en attente
        </div>
        <p className="text-muted-foreground">
          Confirmez sur votre téléphone avec le code de votre opérateur. Cette page vérifie le
          statut réel auprès de SasPay.
        </p>
        {pending.checkoutUrl && (
          <iframe
            src={pending.checkoutUrl}
            title="Paiement SasPay"
            className="h-[520px] w-full rounded-lg border border-border bg-background"
            allow="payment"
          />
        )}
        <div className="flex gap-2">
          <input
            aria-label="Code OTP de l'achat"
            inputMode="numeric"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 8))}
            placeholder="Code SMS (si demandé)"
            className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2"
          />
          <button
            onClick={submitOtp}
            disabled={busy}
            className="rounded-lg border border-border px-3 font-semibold disabled:opacity-50"
          >
            Confirmer
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <select
            aria-label="Opérateur de reprise"
            value={options.network}
            onChange={(e) => options.setNetwork(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2"
          >
            {options.availableMethods.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <button
            onClick={retryWithMethod}
            disabled={busy || !options.network}
            className="rounded-lg border border-border px-3 py-2 font-semibold disabled:opacity-50"
          >
            Réessayer ce paiement
          </button>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => check(pending)}
            disabled={busy}
            className="flex-1 rounded-lg bg-primary py-2 font-bold text-primary-foreground disabled:opacity-50"
          >
            Vérifier le statut réel
          </button>
          <button
            onClick={() => {
              localStorage.removeItem(key(product.id));
              setPending(null);
              setStatus(null);
            }}
            className="rounded-lg border border-border px-3"
          >
            Masquer
          </button>
        </div>
      </div>
    );
  }

  // Rupture de stock : aucune proposition d'achat, on invite à revenir plus tard.
  if (product.stock_qty != null && product.stock_qty <= 0) {
    return (
      <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
        <div className="flex items-center gap-2 text-sm font-bold text-amber-500">
          <PackageX className="h-4 w-4" /> Rupture de stock
        </div>
        <p className="text-sm text-muted-foreground">
          Ce produit est momentanément épuisé. Revenez plus tard ou demandez au vendeur quand il
          sera de nouveau disponible.
        </p>
        <ChatButton
          otherUserId={product.seller_id}
          productId={product.id}
          label="Demander au vendeur"
          className="w-full py-2.5"
        />
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border p-4 space-y-3">
      {/* Panier intelligent : regroupé par vendeur dans « Mon panier » */}
      <AddToCartButton
        full
        product={{
          id: product.id,
          title: product.title,
          price: Number(product.price),
          product_type: product.product_type,
          stock_qty: product.stock_qty ?? null,
          seller_id: product.seller_id,
          shop_id: shop?.id ?? null,
          shop_name: shop?.name ?? null,
        }}
      />
      {physical && (
        <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
          <div className="text-sm font-bold">Détails de livraison</div>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          >
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            maxLength={200}
            placeholder="Quartier et point de repère"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <input
            value={dPhone}
            onChange={(e) => setDPhone(e.target.value)}
            inputMode="tel"
            maxLength={20}
            placeholder="Téléphone pour le livreur"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={300}
            placeholder="Instructions (facultatif)"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm min-h-16"
          />
          <div className="text-xs space-y-0.5 pt-1">
            <div className="flex justify-between">
              <span>Produit</span>
              <span>{fmt(Number(product.price))} FCFA</span>
            </div>
            <div className="flex justify-between">
              <span>Livraison ({city === "Niamey" ? "Niamey" : "Régions"})</span>
              <span>{fmt(fee)} FCFA</span>
            </div>
            <div className="flex justify-between font-bold text-sm border-t border-border pt-1">
              <span>Total</span>
              <span>{fmt(total)} FCFA</span>
            </div>
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => setMethod("wallet")}
          className={`rounded-lg border p-3 text-xs font-bold flex flex-col items-center gap-1 ${method === "wallet" ? "border-primary bg-primary/10" : "border-border"}`}
        >
          <Wallet className="h-4 w-4" /> Solde ADS
        </button>
        <button
          onClick={() => setMethod("momo")}
          className={`rounded-lg border p-3 text-xs font-bold flex flex-col items-center gap-1 ${method === "momo" ? "border-primary bg-primary/10" : "border-border"}`}
        >
          <Smartphone className="h-4 w-4" /> Mobile Money
        </button>
      </div>

      {method === "wallet" ? (
        user ? (
          <button
            onClick={payWallet}
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Payer {fmt(total)} FCFA avec mon
            solde
          </button>
        ) : (
          <Link
            to="/auth"
            className="block w-full rounded-lg bg-primary py-3 text-center text-sm font-bold text-primary-foreground"
          >
            Se connecter pour payer avec le solde
          </Link>
        )
      ) : (
        <div className="space-y-2">
          {!user && (
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Votre nom"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <select
              aria-label="Pays de l'achat"
              value={options.country}
              onChange={(e) => options.changeCountry(e.target.value)}
              disabled={options.loading}
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
            >
              {options.countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} · {c.currency}
                </option>
              ))}
            </select>
            <select
              aria-label="Opérateur de l'achat"
              value={options.network}
              onChange={(e) => options.setNetwork(e.target.value)}
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
            >
              {options.availableMethods.length === 0 && (
                <option value="">Aucun opérateur disponible</option>
              )}
              {options.availableMethods.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <input
            aria-label="Numéro Mobile Money de l'achat"
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/[^0-9+]/g, "").slice(0, 16))}
            inputMode="tel"
            placeholder="Ex : +22787000000"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <button
            onClick={payMomo}
            disabled={busy || !options.network}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Payer {fmt(total)} FCFA
          </button>
          {!user && (
            <p className="text-[11px] text-muted-foreground">
              Sans compte : gardez cette page ouverte,{" "}
              {physical
                ? "la confirmation apparaîtra après paiement."
                : "le téléchargement apparaîtra après confirmation."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
