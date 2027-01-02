import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { Store, ArrowLeft, ChevronLeft, ChevronRight, X, Truck, Plus, Upload, Loader2, Settings, Image as ImageIcon, Package } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ProductShare } from "@/components/ProductShare";
import { validateDigitalFile } from "@/lib/product-files";
import { attachDigitalFile } from "@/lib/product-upload.functions";

export const Route = createFileRoute("/_authenticated/produits")({
  head: () => ({ meta: [{ title: "Mes produits — ADS Niger" }, { name: "description", content: "Publiez et partagez vos produits physiques et numériques sur ADS Niger." }, { property: "og:title", content: "Mes produits — ADS Niger" }, { property: "og:description", content: "Gestion des produits et fichiers numériques ADS." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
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
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Compression indisponible");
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
  const [form, setForm] = useState({ title: "", description: "", price: "", stock: "", category: "Autre", delegated_commission_pct: "10", product_type: "digital" });
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [digitalFile, setDigitalFile] = useState<File | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    const [{ data: b }, { data: p }] = await Promise.all([
      supabase.from("boutiques").select("id,name").eq("owner_id", user.id).order("sort_order"),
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
    if (!user || saving || uploading) return;
    if (!form.title.trim() || !Number.isFinite(Number(form.price)) || Number(form.price) <= 0) return toast.error("Titre et prix positif requis");
    if (form.product_type === "digital" && !digitalFile) return toast.error("Importez le fichier numérique depuis votre téléphone");
    if (digitalFile && form.product_type === "digital") { const error = validateDigitalFile(digitalFile); if (error) return toast.error(error); }
    setSaving(true);
    let uploadedPath: string | null = null;
    let newProductId: string | null = null;
    try {
      if (form.product_type === "digital" && digitalFile) {
        uploadedPath = `${user.id}/${crypto.randomUUID()}.${digitalFile.name.split(".").pop()?.toLowerCase()}`;
        const { error } = await supabase.storage.from("product-files").upload(uploadedPath, digitalFile, { contentType: digitalFile.type || "application/octet-stream" });
        if (error) throw error;
      }
      const { data: bid, error: be } = await supabase.rpc("ensure_my_boutique");
      if (be || !bid) throw be ?? new Error("Boutique indisponible");
      const stockQty = form.stock.trim() === "" ? null : Math.max(0, Math.floor(Number(form.stock)));
      if (form.stock.trim() !== "" && !Number.isFinite(stockQty)) throw new Error("Stock invalide");
      const { data: created, error } = await supabase.from("products").insert({
        seller_id: user.id, boutique_id: bid, category: form.category, title: form.title.trim(),
        description: form.description, price: Number(form.price), image_url: photos[0] ?? null, images: photos,
        delegated_commission_pct: Number(form.delegated_commission_pct) || 10, status: "active", product_type: form.product_type,
        stock_qty: stockQty,
      }).select("id").single();
      if (error || !created) throw error ?? new Error("Publication impossible");
      newProductId = created.id;
      if (uploadedPath) await attachDigitalFile({ data: { productId: created.id, path: uploadedPath } });
      toast.success("Produit publié dans votre boutique");
      setForm({ title: "", description: "", price: "", stock: "", category: "Autre", delegated_commission_pct: "10", product_type: "digital" });
      setPhotos([]); setDigitalFile(null); setShowForm(false); await load();
    } catch (error) {
      if (newProductId) await supabase.from("products").delete().eq("id", newProductId).eq("seller_id", user.id);
      if (uploadedPath) await supabase.storage.from("product-files").remove([uploadedPath]);
      toast.error(error instanceof Error ? error.message : "Publication impossible, réessayez");
    } finally { setSaving(false); }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 pb-28">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <button onClick={() => (window.history.length > 1 ? window.history.back() : (window.location.href = "/dashboard"))} aria-label="Retour"
            className="grid h-10 w-10 place-items-center rounded-full border border-border bg-card"><ArrowLeft className="h-5 w-5" /></button>
          <h1 className="font-display text-2xl font-extrabold">Mes produits</h1>
        </div>
        <Button type="button" disabled={saving} onClick={() => setShowForm((v) => !v)} className="w-full sm:w-auto bg-gold text-gold-foreground hover:bg-gold/90 h-12 whitespace-normal"><Plus />{showForm ? "Fermer le formulaire" : "Publier un autre produit"}</Button>
      </div>

      <Button asChild variant="outline" className="mb-4 mr-3"><Link to="/ma-boutique"><Store />Ma Boutique</Link></Button>
      <Button asChild variant="outline" className="mb-4"><Link to="/parametres"><Settings />Paramètres et notifications</Link></Button>
      <Link to="/commandes-vendeur" className="mb-4 flex items-center justify-center gap-2 rounded-lg border border-border bg-card/60 py-2.5 text-sm font-semibold">
        <Truck className="h-4 w-4" /> Mes commandes à livrer
      </Link>
      {showForm && (
        <form onSubmit={submit} className="mb-8 rounded-xl border border-border bg-card/60 p-5 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2 grid grid-cols-2 gap-2">
            {[["digital", "Numérique", "Fichier à télécharger"], ["physical", "Physique / Service", "Livraison au client"]].map(([v, l, d]) => (
              <button type="button" key={v} onClick={() => setForm({ ...form, product_type: v })}
                className={`rounded-lg border p-3 text-left ${form.product_type === v ? "border-primary bg-primary/10" : "border-border"}`}>
                <div className="text-sm font-bold">{l}</div><div className="text-[11px] text-muted-foreground">{d}</div>
              </button>
            ))}
          </div>
          {form.product_type === "digital" && <div className="sm:col-span-2 border border-input rounded-lg p-4 space-y-2">
            <label htmlFor="digital-file" className="flex items-center gap-2 font-semibold text-sm"><Upload className="h-4 w-4" />Fichier numérique</label>
            <input id="digital-file" aria-label="Importer le fichier numérique" type="file" accept=".pdf,.epub,.zip,.mp3,.mp4,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt" disabled={saving} className="block w-full min-w-0 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-secondary-foreground" onChange={(e) => { const file = e.target.files?.[0]; if (!file) return; const error = validateDigitalFile(file); if (error) { toast.error(error); e.target.value = ""; return; } setDigitalFile(file); }} />
            {digitalFile && <p className="text-xs text-success break-all">{digitalFile.name} · {(digitalFile.size / 1024 / 1024).toFixed(1)} Mo</p>}
            <p className="text-xs text-muted-foreground">PDF, EPUB, ZIP, audio, vidéo ou Office · 100 Mo maximum</p>
          </div>}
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
          <div>
            <input type="number" min="0" placeholder="Stock (vide = illimité)" value={form.stock}
              onChange={(e) => setForm({ ...form, stock: e.target.value })}
              aria-label="Stock disponible (vide pour illimité)"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Laissez vide pour un stock illimité (recommandé pour les produits numériques).
            </p>
          </div>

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
                  <span className="grid place-items-center">{uploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImageIcon className="h-6 w-6" />}</span>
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
          <Button disabled={uploading || saving} className="rounded-lg bg-hero px-5 py-2.5 text-sm font-bold text-primary-foreground sm:col-span-2 disabled:opacity-60 inline-flex items-center justify-center gap-2">
            {saving && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
            {saving ? "Publication..." : "Publier"}
          </Button>
        </form>
      )}

      {products.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center text-sm text-muted-foreground">
          Aucun produit. Créez-en un !
        </div>
      ) : (
        <div className="grid gap-3">
          {products.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-4 rounded-lg border border-border bg-card/60 p-3">
              <div className="h-16 w-16 rounded-lg bg-muted/40 grid place-items-center overflow-hidden shrink-0">
                {p.image_url ? <img src={p.image_url} alt="" className="h-full w-full object-cover" /> : <Package className="h-6 w-6 text-muted-foreground" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium break-words">{p.title}</div>
                <div className="text-xs text-muted-foreground">
                  {Number(p.price).toLocaleString("fr-FR")} FCFA · {p.sales_count} ventes
                  {p.images && p.images.length > 1 ? ` · ${p.images.length} photos` : ""}
                </div>
              </div>
              <div className="flex flex-col items-end gap-2"><StatusBadge status={p.status} /><ProductShare id={p.id} title={p.title} price={p.price} /></div>
            </div>
          ))}
        </div>
      )}
      {!showForm && (
        <div className="sticky bottom-3 mt-6 z-20"><Button onClick={() => { setShowForm(true); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="h-12 w-full bg-gold text-gold-foreground hover:bg-gold/90 shadow-elegant"><Plus />Publier un autre produit</Button></div>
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
