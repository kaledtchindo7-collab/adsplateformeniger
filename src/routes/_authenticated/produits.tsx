import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_authenticated/produits")({
  component: MyProductsPage,
});

interface Boutique { id: string; name: string; }
interface Product {
  id: string; title: string; price: number; status: string;
  boutique_id: string; sales_count: number; image_url: string | null;
}

function MyProductsPage() {
  const { user } = useAuth();
  const [boutiques, setBoutiques] = useState<Boutique[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", price: "", boutique_id: "", image_url: "", delegated_commission_pct: "10" });

  const load = useCallback(async () => {
    if (!user) return;
    const [{ data: b }, { data: p }] = await Promise.all([
      supabase.from("boutiques").select("id,name").eq("active", true).order("sort_order"),
      supabase.from("products").select("id,title,price,status,boutique_id,sales_count,image_url").eq("seller_id", user.id).order("created_at", { ascending: false }),
    ]);
    setBoutiques((b ?? []) as Boutique[]);
    setProducts((p ?? []) as Product[]);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const [uploading, setUploading] = useState(false);

  async function uploadImage(file: File) {
    if (!user) return;
    if (!file.type.startsWith("image/")) return toast.error("Choisissez une image");
    if (file.size > 10 * 1024 * 1024) return toast.error("Image trop lourde (max 10 Mo)");
    setUploading(true);
    try {
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
      const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage.from("product-images").upload(path, file, { contentType: file.type });
      if (error) throw error;
      const { data, error: e2 } = await supabase.storage.from("product-images").createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
      if (e2 || !data) throw e2 ?? new Error("URL indisponible");
      setForm((f) => ({ ...f, image_url: data.signedUrl }));
      toast.success("Photo ajoutée");
    } catch (err) {
      toast.error("Échec de l'envoi de la photo : " + (err instanceof Error ? err.message : "erreur"));
    } finally {
      setUploading(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!form.title || !form.price || !form.boutique_id) return toast.error("Champs requis");
    const { error } = await supabase.from("products").insert({
      seller_id: user.id,
      boutique_id: form.boutique_id,
      title: form.title,
      description: form.description,
      price: Number(form.price),
      image_url: form.image_url || null,
      delegated_commission_pct: Number(form.delegated_commission_pct) || 10,
      status: "pending",
    });
    if (error) return toast.error(error.message);
    toast.success("Produit soumis pour validation");
    setForm({ title: "", description: "", price: "", boutique_id: "", image_url: "", delegated_commission_pct: "10" });
    setShowForm(false);
    load();
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-display text-2xl font-extrabold">Mes produits</h1>
        <button onClick={() => setShowForm((v) => !v)} className="rounded-lg bg-hero px-4 py-2 text-sm font-semibold text-primary-foreground shadow-elegant">
          {showForm ? "Fermer" : "+ Créer un produit"}
        </button>
      </div>

      {showForm && (
        <form onSubmit={submit} className="mb-8 rounded-xl border border-border bg-card/60 p-5 grid gap-3 sm:grid-cols-2">
          <input required placeholder="Titre" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="rounded-md border border-input bg-background px-3 py-2 text-sm sm:col-span-2" />
          <textarea placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="rounded-md border border-input bg-background px-3 py-2 text-sm sm:col-span-2 min-h-20" />
          <input required type="number" min="0" placeholder="Prix (FCFA)" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })}
            className="rounded-md border border-input bg-background px-3 py-2 text-sm" />
          <select required value={form.boutique_id} onChange={(e) => setForm({ ...form, boutique_id: e.target.value })}
            className="rounded-md border border-input bg-background px-3 py-2 text-sm">
            <option value="">-- Boutique --</option>
            {boutiques.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <div className="sm:col-span-2">
            <label className="text-xs text-muted-foreground">Photo du produit</label>
            <label className="mt-1 flex cursor-pointer items-center gap-3 rounded-md border border-dashed border-input bg-background p-3">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-muted/40 grid place-items-center">
                {form.image_url ? <img src={form.image_url} alt="" className="h-full w-full object-cover" /> : <span className="text-2xl">📷</span>}
              </div>
              <span className="text-sm">{uploading ? "Envoi en cours..." : form.image_url ? "Changer la photo" : "Choisir depuis la galerie ou l'appareil photo"}</span>
              <input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadImage(f); e.target.value = ""; }} />
            </label>
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs text-muted-foreground">Commission vente déléguée (%)</label>
            <input type="number" min="0" max="30" value={form.delegated_commission_pct} onChange={(e) => setForm({ ...form, delegated_commission_pct: e.target.value })}
              className="mt-1 w-32 rounded-md border border-input bg-background px-3 py-2 text-sm" />
          </div>
          <button className="rounded-lg bg-hero px-5 py-2.5 text-sm font-bold text-primary-foreground sm:col-span-2">Soumettre</button>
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
                <div className="text-xs text-muted-foreground">{Number(p.price).toLocaleString("fr-FR")} FCFA · {p.sales_count} ventes</div>
              </div>
              <StatusBadge status={p.status} />
            </div>
          ))}
        </div>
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
