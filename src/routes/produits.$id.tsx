import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ArrowLeft, Eye, Loader2, Star, BadgeCheck } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { ProductShare } from "@/components/ProductShare";
import { BuyPanel } from "@/components/BuyPanel";

export const Route = createFileRoute("/produits/$id")({
  head: () => ({
    meta: [
      { title: "Produit — ADS Store" },
      { name: "description", content: "Détails, avis clients et achat par Airtel Money ou solde ADS, sans compte obligatoire." },
      { property: "og:title", content: "Produit — ADS Store" },
      { property: "og:description", content: "Découvrez ce produit sur ADS Store et achetez-le en Mobile Money." },
      { property: "og:type", content: "product" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProductPage,
});

interface Product { id: string; title: string; description: string | null; price: number; image_url: string | null; images: string[] | null; seller_id: string; sales_count: number; views_count: number; category: string | null }
interface Review { id: string; rating: number; comment: string | null; verified_purchase: boolean; seller_reply: string | null; created_at: string }
interface Question { id: string; question: string; answer: string | null; created_at: string }

function ProductPage() {
  const { id } = useParams({ from: "/produits/$id" });
  const { user } = useAuth();
  const [p, setP] = useState<Product | null | undefined>(undefined);
  const [img, setImg] = useState<string | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [q, setQ] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const loadSocial = useCallback(() => {
    supabase.from("product_reviews").select("id,rating,comment,verified_purchase,seller_reply,created_at").eq("product_id", id).order("created_at", { ascending: false })
      .then(({ data }) => setReviews((data ?? []) as Review[]));
    supabase.from("product_questions").select("id,question,answer,created_at").eq("product_id", id).order("created_at", { ascending: false })
      .then(({ data }) => setQuestions((data ?? []) as Question[]));
  }, [id]);

  useEffect(() => {
    supabase.from("products_publics").select("id,title,description,price,image_url,images,seller_id,sales_count,views_count,category,product_type").eq("id", id).maybeSingle()
      .then(({ data }) => { setP(data as Product | null); setImg((data as Product | null)?.image_url ?? null); });
    supabase.rpc("increment_product_view", { _id: id });
    loadSocial();
  }, [id, loadSocial]);

  async function postReview() {
    if (!user) return;
    setBusy("review");
    const { error } = await supabase.from("product_reviews").insert({ product_id: id, reviewer_id: user.id, rating, comment: comment.trim() || null });
    setBusy(null);
    if (error) return toast.error(error.message);
    setComment(""); toast.success("Merci pour votre avis !"); loadSocial();
  }
  async function postQuestion() {
    if (!user || q.trim().length < 3) return;
    setBusy("q");
    const { error } = await supabase.from("product_questions").insert({ product_id: id, author_id: user.id, question: q.trim() });
    setBusy(null);
    if (error) return toast.error(error.message);
    setQ(""); toast.success("Question envoyée au vendeur"); loadSocial();
  }
  async function answer(qid: string) {
    const a = answers[qid]?.trim(); if (!a) return;
    setBusy(qid);
    const { error } = await supabase.from("product_questions").update({ answer: a, answered_at: new Date().toISOString() }).eq("id", qid);
    setBusy(null);
    if (error) return toast.error(error.message);
    loadSocial();
  }

  if (p === undefined) return <div className="min-h-screen grid place-items-center text-muted-foreground">Chargement...</div>;
  if (p === null) return (
    <div className="min-h-screen grid place-items-center text-center p-6">
      <div><div className="font-bold">Produit indisponible</div><Link to="/store" className="mt-3 inline-block text-primary underline">Retour au Store</Link></div>
    </div>
  );

  const avg = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;
  const gallery = [p.image_url, ...(p.images ?? [])].filter((x, i, a): x is string => !!x && a.indexOf(x) === i);
  const isSeller = user?.id === p.seller_id;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="mx-auto max-w-5xl px-4 py-4 pb-24">
        <Link to="/store" className="inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm font-bold"><ArrowLeft className="h-4 w-4" /> Store</Link>
        <div className="mt-4 grid gap-6 md:grid-cols-2">
          <div>
            <div className="aspect-square rounded-2xl bg-muted grid place-items-center overflow-hidden border border-border">
              {img ? <img src={img} alt={p.title} className="h-full w-full object-cover" /> : <span className="text-6xl">📦</span>}
            </div>
            {gallery.length > 1 && (
              <div className="mt-2 flex gap-2 overflow-x-auto">
                {gallery.map((g) => <button key={g} onClick={() => setImg(g)} className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border ${img === g ? "border-primary" : "border-border"}`}><img src={g} alt="" className="h-full w-full object-cover" /></button>)}
              </div>
            )}
          </div>
          <div>
            {p.category && <div className="text-xs uppercase text-muted-foreground">{p.category}</div>}
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold">{p.title}</h1>
            <div className="mt-2 flex items-center gap-3 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1"><Star className="h-4 w-4 fill-current text-primary" />{reviews.length ? avg.toFixed(1) : "—"} ({reviews.length} avis)</span>
              <span className="inline-flex items-center gap-1"><Eye className="h-4 w-4" />{p.views_count + 1} vues</span>
              <span>{p.sales_count} ventes</span>
            </div>
            <div className="mt-3 text-3xl font-extrabold text-primary">{Number(p.price).toLocaleString("fr-FR")} FCFA</div>
            <p className="mt-4 text-sm text-muted-foreground whitespace-pre-line">{p.description}</p>
            <div className="mt-4"><ProductShare id={p.id} title={p.title} price={p.price} /></div>
            <div className="mt-6"><BuyPanel product={p} onPaid={loadSocial} /></div>
          </div>
        </div>

        <section className="mt-10">
          <h2 className="font-display text-xl font-bold">Avis clients</h2>
          {user && !isSeller ? (
            <div className="mt-3 rounded-xl border border-border p-4 space-y-2">
              <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => setRating(n)} aria-label={`${n} étoiles`}><Star className={`h-6 w-6 ${n <= rating ? "fill-current text-primary" : "text-muted-foreground"}`} /></button>)}</div>
              <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={800} placeholder="Votre avis…" className="w-full rounded-lg border border-border bg-background p-2 text-sm" rows={3} />
              <button onClick={postReview} disabled={busy === "review"} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50">{busy === "review" && <Loader2 className="h-4 w-4 animate-spin" />}Publier</button>
            </div>
          ) : !user && <p className="mt-2 text-sm text-muted-foreground"><Link to="/auth" className="text-primary underline">Connectez-vous</Link> pour laisser un avis.</p>}
          <div className="mt-4 space-y-3">
            {reviews.length === 0 && <p className="text-sm text-muted-foreground">Aucun avis pour l'instant.</p>}
            {reviews.map((r) => (
              <div key={r.id} className="rounded-xl border border-border p-3">
                <div className="flex items-center gap-2">
                  <div className="flex">{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`h-4 w-4 ${n <= r.rating ? "fill-current text-primary" : "text-muted-foreground"}`} />)}</div>
                  {r.verified_purchase && <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-500"><BadgeCheck className="h-3 w-3" />Achat vérifié</span>}
                  <span className="ml-auto text-[11px] text-muted-foreground">{new Date(r.created_at).toLocaleDateString("fr-FR")}</span>
                </div>
                {r.comment && <p className="mt-1 text-sm">{r.comment}</p>}
                {r.seller_reply && <p className="mt-2 rounded-lg bg-muted p-2 text-xs"><b>Vendeur :</b> {r.seller_reply}</p>}
              </div>
            ))}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-xl font-bold">Questions au vendeur</h2>
          {user && !isSeller ? (
            <div className="mt-3 flex gap-2">
              <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} placeholder="Posez votre question…" className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm" />
              <button onClick={postQuestion} disabled={busy === "q"} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-50">{busy === "q" && <Loader2 className="h-4 w-4 animate-spin" />}Envoyer</button>
            </div>
          ) : !user && <p className="mt-2 text-sm text-muted-foreground"><Link to="/auth" className="text-primary underline">Connectez-vous</Link> pour poser une question.</p>}
          <div className="mt-4 space-y-3">
            {questions.length === 0 && <p className="text-sm text-muted-foreground">Aucune question pour l'instant.</p>}
            {questions.map((x) => (
              <div key={x.id} className="rounded-xl border border-border p-3 text-sm">
                <p><b>Q :</b> {x.question}</p>
                {x.answer ? <p className="mt-1 text-muted-foreground"><b>R :</b> {x.answer}</p> : isSeller ? (
                  <div className="mt-2 flex gap-2">
                    <input value={answers[x.id] ?? ""} onChange={(e) => setAnswers({ ...answers, [x.id]: e.target.value })} placeholder="Votre réponse" className="flex-1 rounded-lg border border-border bg-background px-2 py-1" />
                    <button onClick={() => answer(x.id)} disabled={busy === x.id} className="rounded-lg bg-primary px-3 font-bold text-primary-foreground disabled:opacity-50">{busy === x.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Répondre"}</button>
                  </div>
                ) : <p className="mt-1 text-xs text-muted-foreground">En attente de réponse du vendeur</p>}
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
