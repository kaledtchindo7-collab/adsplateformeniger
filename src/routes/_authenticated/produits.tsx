import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { ArrowLeft, ChevronLeft, ChevronRight, X, Truck } from "lucide-react";

export const Route = createFileRoute("/_authenticated/produits")({
  component: MyProductsPage,
});

const MAX_PHOTOS = 8;

interface Boutique { id: string; name: string; }
interface Product {
  id: string; title: string; price: number; status: string;
  boutique_id: string; sales_count: number; image_url: string | null;
  images: string[] | null;
}

// Compresse une photo côté téléphone avant l'envoi (max 1600px, JPEG ~80%)
async function compressImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("compression"))), "image/jpeg", 0.8),
  );
}

function MyProductsPage() {
  const { user } = useAuth();
  const [boutiques, setBoutiques] = useState<Boutique[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", price: "", category: "Autre", delegated_commission_pct: "10", product_type: "digital" });
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    const [{ data: b }, { data: p }] = await Promise.all([
      supabase.from("boutiques").select("id,name").eq("active", true).order("sort_order"),
      supabase.from("products").select("id,title,price,status,boutique_id,sales_count,image_url,images").eq("seller_id", user.id).order("created_at", { ascending: false }),
    ]);
    setBoutiques((b ?? []) as Boutique[]);
    setProducts((p ?? []) as Product[]);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  async function uploadImages(files: FileList | File[]) {
    if (!user) return;
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (list.length === 0) return toast.error("Choisissez des images");
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) return toast.error(`Maximum ${MAX_PHOTOS} photos par produit`);
    const toSend = list.slice(0, room);
    if (list.length > room) toast.info(`${room} photo(s) ajoutée(s), maximum ${MAX_PHOTOS}`);
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const file of toSend) {
        if (file.size > 10 * 1024 * 1024) {
          toast.error(`« ${file.name} » trop lourde (max 10 Mo), ignorée`);
          continue;
        }
        const blob = await compressImage(file);
        const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const { error } = await supabase.storage.from("product-images").upload(path, blob, { contentType: "image/jpeg" });
        if (error) throw error;
        const { data, error: e2 } = await supabase.storage.from("product-images").createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
        if (e2 || !data) throw e2 ?? new Error("URL indisponible");
        urls.push(data.signedUrl);
      }
      setPhotos((prev) => [...prev, ...urls]);
      if (urls.length > 0) toast.success(urls.length > 1 ? `${urls.length} photos ajoutées` : "Photo ajoutée");
    } catch (err) {
      toast.error("Échec de l'envoi : " + (err instanceof Error ? err.message : "erreur"));
    } finally {
      setUploading(false);
    }
  }

  function movePhoto(index: number, dir: -1 | 1) {
    setPhotos((prev) => {
      const next = [...prev];
      const j = index + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });
  }

  function removePhoto(index: number) {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!form.title || !form.price) return toast.error("Champs requis");
    setSaving(true);
    const { data: bid, error: be } = await supabase.rpc("ensure_my_boutique");
    if (be) { setSaving(false); return toast.error(be.message); }
    const { error } = await supabase.from("products").insert({
      seller_id: user.id,
      boutique_id: bid as string,
      category: form.category,
      title: form.title,
      description: form.description,
      price: Number(form.price),
      image_url: photos[0] ?? null,
      images: photos,
      delegated_commission_pct: Number(form.delegated_commission_pct) || 10,
      status: "pending",
      product_type: form.product_type,
    });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Produit publié dans votre boutique");
    setForm({ title: "", description: "", price: "", category: "Autre", delegated_commission_pct: "10", product_type: "digital" });
    setPhotos([]);
    setShowForm(false);
    load();
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between gap-2 mb-6">
        <div className="flex items-center gap-2">
          <button onClick={() => (window.history.length > 1 ? window.history.back() : (window.location.href = "/dashboard"))} aria-label="Retour"
            className="grid h-10 w-10 place-items-center rounded-full border border-border bg-card"><ArrowLeft className="h-5 w-5" /></button>
          <h1 className="font-display text-2xl font-extrabold">Mes produits</h1>
        </div>
        <button onClick={() => setShowForm((v) => !v)} className="rounded-lg bg-hero px-4 py-2 text-sm font-semibold text-primary-foreground shadow-elegant">
          {showForm ? "Fermer" : "+ Créer un produit"}
        </button>
      </div>

      <Link to="/commandes-vendeur" className="mb-4 flex items-center justify-center gap-2 rounded-lg border border-border bg-card/60 py-2.5 text-sm font-semibold">
        <Truck className="h-4 w-4" /> Mes commandes à livrer
      </Link>
      {showForm && (
        <form onSubmit={submit} className="mb-8 rounded-xl border border-border bg-card/60 p-5 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2 grid grid-cols-2 gap-2">
            {[["digital", "💾 Numérique", "Fichier à télécharger"], ["physical", "📦 Physique / Service", "Livraison au client"]].map(([v, l, d]) => (
              <button type="button" key={v} onClick={() => setForm({ ...form, product_type: v })}
                className={`rounded-lg border p-3 text-left ${form.product_type === v ? "border-primary bg-primary/10" : "border-border"}`}>
                <div className="text-sm font-bold">{l}</div><div className="text-[11px] text-muted-foreground">{d}</div>
              </button>
            ))}
          </div>
          {form.product_type === "physical" && (
            <p className="sm:col-span-2 text-[11px] text-muted-foreground">Frais de livraison ajoutés automatiquement au client : Niamey 1 000 FCFA · Régions 2 500 FCFA (reversés à vous).</p>
          )}
          <input required placeholder="Titre" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="rounded-md border border-input bg-background px-3 py-2 text-sm sm:col-span-2" />
          <textarea placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="rounded-md border border-input bg-background px-3 py-2 text-sm sm:col-span-2 min-h-20" />
          <input required type="number" min="0" placeholder="Prix (FCFA)" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })}
            className="rounded-md border border-input bg-background px-3 py-2 text-sm" />
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="rounded-md border border-input bg-background px-3 py-2 text-sm">
            {["Mode & Beauté","Téléphones & Électronique","Alimentation","Maison","Formations & E-books","Services","Artisanat","Autre"].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>

          <div className="sm:col-span-2">
            <label className="text-xs text-muted-foreground">
              Photos du produit ({photos.length}/{MAX_PHOTOS}) — la première est la couverture
            </label>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {photos.map((url, i) => (
                <div key={url} className="relative aspect-square overflow-hidden rounded-lg border border-border bg-muted/40">
                  <img src={url} alt="" className="h-full w-full object-cover" />
                  {i === 0 && (
                    <span className="absolute left-1 top-1 rounded bg-gold px-1.5 py-0.5 text-[9px] font-bold text-primary">
                      Couverture
                    </span>
                  )}
                  <div className="absolute bottom-1 left-1 right-1 flex justify-between">
                    <button type="button" onClick={() => movePhoto(i, -1)} disabled={i === 0}
                      className="grid h-6 w-6 place-items-center rounded bg-black/60 text-white disabled:opacity-30">
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => movePhoto(i, 1)} disabled={i === photos.length - 1}
                      className="grid h-6 w-6 place-items-center rounded bg-black/60 text-white disabled:opacity-30">
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <button type="button" onClick={() => removePhoto(i)}
                    className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-input bg-background text-muted-foreground">
                  <span className="text-2xl">{uploading ? "⏳" : "📷"}</span>
                  <span className="px-1 text-center text-[10px] leading-tight">
                    {uploading ? "Envoi en cours..." : "Galerie ou appareil photo"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => { if (e.target.files?.length) uploadImages(e.target.files); e.target.value = ""; }}
                  />
                </label>
              )}
            </div>
          </div>

          {Number(form.price) > 0 && (
            <div className="sm:col-span-2 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-lg bg-emerald-500/10 p-2"><div className="text-[11px] text-muted-foreground">Vous recevez (80 %)</div><div className="font-bold text-emerald-400">{Math.round(Number(form.price) * 0.8).toLocaleString("fr-FR")} FCFA</div></div>
              <div className="rounded-lg bg-muted/30 p-2"><div className="text-[11px] text-muted-foreground">Commission ADS (20 %)</div><div className="font-bold">{Math.round(Number(form.price) * 0.2).toLocaleString("fr-FR")} FCFA</div></div>
            </div>
          )}
          <div className="sm:col-span-2">
            <label className="text-xs text-muted-foreground">Commission vente déléguée (%)</label>
            <input type="number" min="0" max="30" value={form.delegated_commission_pct} onChange={(e) => setForm({ ...form, delegated_commission_pct: e.target.value })}
              className="mt-1 w-32 rounded-md border border-input bg-background px-3 py-2 text-sm" />
          </div>
          <button disabled={uploading || saving} className="rounded-lg bg-hero px-5 py-2.5 text-sm font-bold text-primary-foreground sm:col-span-2 disabled:opacity-60 inline-flex items-center justify-center gap-2">
            {saving && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
            {saving ? "Publication..." : "Publier"}
          </button>
        </form>
      )}

      {products.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center text-sm text-muted-foreground">
          Aucun produit. Créez-en un !
        </div>
      ) : (
        <div className="grid gap-3">
          {products.map((p) => (
            <div key={p.id} className="flex items-center gap-4 rounded-xl border border-border bg-card/60 p-3">
              <div className="h-16 w-16 rounded-lg bg-muted/40 grid place-items-center overflow-hidden shrink-0">
                {p.image_url ? <img src={p.image_url} alt="" className="h-full w-full object-cover" /> : <span>📦</span>}
              </div>
              <div className="flex-1">
                <div className="font-medium">{p.title}</div>
                <div className="text-xs text-muted-foreground">
                  {Number(p.price).toLocaleString("fr-FR")} FCFA · {p.sales_count} ventes
                  {p.images && p.images.length > 1 ? ` · ${p.images.length} photos` : ""}
                </div>
              </div>
              <StatusBadge status={p.status} />
            </div>
          ))}
        </div>
      )}
      {!showForm && (
        <button onClick={() => { setShowForm(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          className="mt-6 w-full rounded-lg bg-hero py-3 text-sm font-bold text-primary-foreground shadow-elegant">+ Publier un autre produit</button>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    active: "bg-emerald-500/15 text-emerald-400",
    pending: "bg-orange-500/15 text-orange-400",
    rejected: "bg-red-500/15 text-red-400",
    suspended: "bg-gray-500/15 text-gray-400",
  };
  const label: Record<string, string> = { active: "Actif", pending: "En attente", rejected: "Rejeté", suspended: "Suspendu" };
  return <span className={`text-xs px-2 py-1 rounded-full font-semibold ${map[status] ?? ""}`}>{label[status] ?? status}</span>;
}
