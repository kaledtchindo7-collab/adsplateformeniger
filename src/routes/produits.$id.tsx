import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  ArrowLeft,
  Eye,
  Loader2,
  Star,
  BadgeCheck,
  Package,
  Store,
  MapPin,
  Download,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { ProductShare } from "@/components/ProductShare";
import { BuyPanel } from "@/components/BuyPanel";
import { ChatButton } from "@/components/ChatButton";
import { ProductTile } from "@/components/ShopCatalog";
import { AppErrorState, AppNotFound, AppPending } from "@/components/AppErrorState";
import { catalogQuery } from "@/lib/shops.queries";
import { belongsToShop } from "@/lib/shop-policy";

interface Product {
  id: string;
  title: string;
  description: string | null;
  price: number;
  image_url: string | null;
  images: string[] | null;
  seller_id: string;
  sales_count: number;
  views_count: number;
  category: string | null;
  product_type: string | null;
  stock_qty: number | null;
}
interface Review {
  id: string;
  rating: number;
  comment: string | null;
  verified_purchase: boolean;
  seller_reply: string | null;
  created_at: string;
}
interface Question {
  id: string;
  question: string;
  answer: string | null;
  created_at: string;
}

const COLUMNS =
  "id,title,description,price,image_url,images,seller_id,sales_count,views_count,category,product_type,stock_qty";

export const Route = createFileRoute("/produits/$id")({
  loader: async ({ params }) => {
    const { data, error } = await supabase
      .from("products_publics")
      .select(COLUMNS)
      .eq("id", params.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw notFound();
    return data as unknown as Product;
  },
  head: ({ loaderData }) => {
    const title = loaderData ? `${loaderData.title} — ADS Niger` : "Produit — ADS Niger";
    const text = (loaderData?.description ?? "Découvrez ce produit sur ADS Niger.")
      .replace(/\s+/g, " ")
      .slice(0, 140);
    const description = loaderData
      ? `${Number(loaderData.price).toLocaleString("fr-FR")} FCFA. ${text}`
      : text;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "product" },
        ...(loaderData?.image_url ? [{ property: "og:image", content: loaderData.image_url }] : []),
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  pendingComponent: AppPending,
  errorComponent: ({ error, reset }) => (
    <AppErrorState
      error={error instanceof Error ? error : new Error("Produit indisponible")}
      reset={reset}
    />
  ),
  notFoundComponent: AppNotFound,
  component: ProductPage,
});

function ProductPage() {
  const p = Route.useLoaderData();
  // key : l'état (image choisie, formulaires) repart de zéro quand on change de produit
  return <ProductView key={p.id} p={p} />;
}

function Stars({ value, size = "h-4 w-4" }: { value: number; size?: string }) {
  return (
    <div className="flex" aria-label={`${value} sur 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${size} ${n <= value ? "fill-current text-primary" : "text-muted-foreground"}`}
        />
      ))}
    </div>
  );
}

function ProductView({ p }: { p: Product }) {
  const id = p.id;
  const router = useRouter();
  const { user } = useAuth();
  const [img, setImg] = useState<string | null>(p.image_url);
  const [views, setViews] = useState(p.views_count);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [q, setQ] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  // Boutique du vendeur + autres produits de la même boutique
  const { data: catalog } = useQuery(catalogQuery());
  const catalogProduct = catalog?.products.find((x) => x.id === id);
  const shop =
    catalog && catalogProduct
      ? catalog.shops.find((s) => belongsToShop(catalogProduct, s))
      : undefined;
  const shopProducts =
    catalog && shop ? catalog.products.filter((x) => x.id !== id && belongsToShop(x, shop)) : [];
  const [relatedShown, setRelatedShown] = useState(10);
  const related = shopProducts.slice(0, relatedShown);

  const loadSocial = useCallback(() => {
    supabase
      .from("product_reviews")
      .select("id,rating,comment,verified_purchase,seller_reply,created_at")
      .eq("product_id", id)
      .order("created_at", { ascending: false })
      .then(({ data }) => setReviews((data ?? []) as Review[]));
    supabase
      .from("product_questions")
      .select("id,question,answer,created_at")
      .eq("product_id", id)
      .order("created_at", { ascending: false })
      .then(({ data }) => setQuestions((data ?? []) as Question[]));
  }, [id]);

  useEffect(() => {
    // Une vue comptée une seule fois par session et par produit
    const key = `ads_viewed_${id}`;
    let seen = false;
    try {
      seen = sessionStorage.getItem(key) === "1";
    } catch {
      /* stockage indisponible */
    }
    if (!seen) {
      supabase.rpc("increment_product_view", { _id: id }).then(({ error }) => {
        if (error) return;
        setViews((v) => v + 1);
        try {
          sessionStorage.setItem(key, "1");
        } catch {
          /* ignoré */
        }
      });
    }
    loadSocial();
  }, [id, loadSocial]);

  async function postReview() {
    if (!user) return;
    setBusy("review");
    const { error } = await supabase
      .from("product_reviews")
      .insert({ product_id: id, reviewer_id: user.id, rating, comment: comment.trim() || null });
    setBusy(null);
    if (error) return toast.error(error.message);
    setComment("");
    toast.success("Merci pour votre avis !");
    loadSocial();
  }
  async function postQuestion() {
    if (!user || q.trim().length < 3) return;
    setBusy("q");
    const { error } = await supabase
      .from("product_questions")
      .insert({ product_id: id, author_id: user.id, question: q.trim() });
    setBusy(null);
    if (error) return toast.error(error.message);
    setQ("");
    toast.success("Question envoyée au vendeur");
    loadSocial();
  }
  async function answer(qid: string) {
    const a = answers[qid]?.trim();
    if (!a) return;
    setBusy(qid);
    const { error } = await supabase
      .from("product_questions")
      .update({ answer: a, answered_at: new Date().toISOString() })
      .eq("id", qid);
    setBusy(null);
    if (error) return toast.error(error.message);
    loadSocial();
  }

  const avg = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;
  const verifiedCount = reviews.filter((r) => r.verified_purchase).length;
  const gallery = [p.image_url, ...(p.images ?? [])].filter(
    (x, i, a): x is string => !!x && a.indexOf(x) === i,
  );
  const isSeller = user?.id === p.seller_id;
  const isDigital = p.product_type != null && p.product_type !== "physical";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="mx-auto max-w-5xl px-4 py-4 pb-24">
        <button
          type="button"
          onClick={() =>
            window.history.length > 1 ? router.history.back() : router.navigate({ to: "/store" })
          }
          className="inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm font-bold transition-colors hover:bg-accent"
        >
          <ArrowLeft className="h-4 w-4" /> Retour
        </button>

        <div className="mt-4 grid min-w-0 gap-6 md:grid-cols-2">
          <div>
            <div className="grid aspect-square place-items-center overflow-hidden rounded-2xl border border-border bg-muted">
              {img ? (
                <img src={img} alt={p.title} className="h-full w-full object-cover" />
              ) : (
                <Package className="h-16 w-16 text-muted-foreground" aria-hidden="true" />
              )}
            </div>
            {gallery.length > 1 && (
              <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                {gallery.map((g, i) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setImg(g)}
                    aria-label={`Voir la photo ${i + 1}`}
                    aria-pressed={img === g}
                    className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${img === g ? "border-primary" : "border-border"}`}
                  >
                    <img src={g} alt="" loading="lazy" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            {p.category && (
              <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {p.category}
              </div>
            )}
            <h1 className="mt-1 break-words font-display text-2xl font-extrabold sm:text-3xl">
              {p.title}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Star className="h-4 w-4 fill-current text-primary" />
                {reviews.length ? avg.toFixed(1) : "—"} ({reviews.length} avis
                {verifiedCount > 0
                  ? `, dont ${verifiedCount} achat${verifiedCount > 1 ? "s" : ""} vérifié${verifiedCount > 1 ? "s" : ""}`
                  : ""}
                )
              </span>
              <span className="inline-flex items-center gap-1">
                <Eye className="h-4 w-4" />
                {views} vue{views > 1 ? "s" : ""}
              </span>
              {p.sales_count > 0 && (
                <span>
                  {p.sales_count} vente{p.sales_count > 1 ? "s" : ""}
                </span>
              )}
            </div>

            <div className="mt-3 text-3xl font-extrabold text-primary">
              {Number(p.price).toLocaleString("fr-FR")} FCFA
            </div>

            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
              {p.description}
            </p>

            {isDigital && (
              <p className="mt-4 flex items-start gap-2 rounded-lg bg-secondary/60 p-3 text-sm">
                <Download className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                Produit numérique : le lien de téléchargement est disponible après le paiement.
              </p>
            )}

            <div className="mt-4">
              <ProductShare id={p.id} title={p.title} price={p.price} />
            </div>
            {/* Messagerie interne : joindre le vendeur sans exposer son numéro */}
            <div className="mt-4">
              <ChatButton
                otherUserId={p.seller_id}
                productId={p.id}
                label="Discuter avec le vendeur"
              />
            </div>
            <div className="mt-6">
              <BuyPanel
                product={p}
                shop={shop ? { id: shop.id, name: shop.name } : undefined}
                onPaid={loadSocial}
              />
            </div>

            {/* Carte boutique : sous l'article et le bouton d'achat */}
            {shop && (
              <section
                aria-label="Boutique du vendeur"
                className="mt-6 rounded-2xl border border-border bg-card p-4"
              >
                <div className="flex items-center gap-3">
                  {shop.logo_url ? (
                    <img
                      src={shop.logo_url}
                      alt=""
                      className="h-14 w-14 shrink-0 rounded-xl border border-border object-cover"
                    />
                  ) : (
                    <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-secondary">
                      <Store className="h-6 w-6 text-success" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-muted-foreground">Vendu par</div>
                    <div className="truncate font-bold text-foreground">{shop.name}</div>
                    {shop.city && (
                      <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                        <MapPin className="h-3 w-3" />
                        {shop.city}
                      </div>
                    )}
                  </div>
                  <Link
                    to="/boutique/$slug"
                    params={{ slug: shop.slug }}
                    className="inline-flex h-10 shrink-0 items-center rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:bg-primary/90"
                  >
                    Voir la boutique
                  </Link>
                </div>
                {shop.description && (
                  <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                    {shop.description}
                  </p>
                )}
                <div className="mt-3 border-t border-border pt-2.5 text-xs text-muted-foreground">
                  {shopProducts.length + 1} article{shopProducts.length + 1 > 1 ? "s" : ""} en vente
                </div>
              </section>
            )}
          </div>
        </div>

        <section className="mt-10">
          <h2 className="font-display text-xl font-bold">Avis clients</h2>
          {user && !isSeller ? (
            <div className="mt-3 space-y-2 rounded-xl border border-border p-4">
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    aria-label={`${n} étoile${n > 1 ? "s" : ""}`}
                    aria-pressed={n === rating}
                  >
                    <Star
                      className={`h-6 w-6 ${n <= rating ? "fill-current text-primary" : "text-muted-foreground"}`}
                    />
                  </button>
                ))}
              </div>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={800}
                placeholder="Votre avis…"
                aria-label="Votre avis"
                className="w-full rounded-lg border border-border bg-background p-2 text-base sm:text-sm"
                rows={3}
              />
              <button
                type="button"
                onClick={postReview}
                disabled={busy === "review"}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50"
              >
                {busy === "review" && <Loader2 className="h-4 w-4 animate-spin" />}Publier
              </button>
            </div>
          ) : (
            !user && (
              <p className="mt-2 text-sm text-muted-foreground">
                <Link to="/auth" className="text-primary underline">
                  Connectez-vous
                </Link>{" "}
                pour laisser un avis.
              </p>
            )
          )}

          <div className="mt-4 space-y-3">
            {reviews.length === 0 && (
              <p className="text-sm text-muted-foreground">Aucun avis pour l'instant.</p>
            )}
            {reviews.map((r) => (
              <div key={r.id} className="rounded-xl border border-border p-3">
                <div className="flex items-center gap-2">
                  <Stars value={r.rating} />
                  {r.verified_purchase && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-success">
                      <BadgeCheck className="h-3 w-3" />
                      Achat vérifié
                    </span>
                  )}
                  <span className="ml-auto text-[11px] text-muted-foreground">
                    {new Date(r.created_at).toLocaleDateString("fr-FR")}
                  </span>
                </div>
                {r.comment && <p className="mt-1 text-sm">{r.comment}</p>}
                {r.seller_reply && (
                  <p className="mt-2 rounded-lg bg-muted p-2 text-xs">
                    <b>Vendeur :</b> {r.seller_reply}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-xl font-bold">Questions au vendeur</h2>
          {user && !isSeller ? (
            <div className="mt-3 flex gap-2">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                maxLength={500}
                placeholder="Posez votre question…"
                aria-label="Votre question"
                className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm"
              />
              <button
                type="button"
                onClick={postQuestion}
                disabled={busy === "q" || q.trim().length < 3}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-50"
              >
                {busy === "q" && <Loader2 className="h-4 w-4 animate-spin" />}Envoyer
              </button>
            </div>
          ) : (
            !user && (
              <p className="mt-2 text-sm text-muted-foreground">
                <Link to="/auth" className="text-primary underline">
                  Connectez-vous
                </Link>{" "}
                pour poser une question.
              </p>
            )
          )}

          <div className="mt-4 space-y-3">
            {questions.length === 0 && (
              <p className="text-sm text-muted-foreground">Aucune question pour l'instant.</p>
            )}
            {questions.map((x) => (
              <div key={x.id} className="rounded-xl border border-border p-3 text-sm">
                <p>
                  <b>Q :</b> {x.question}
                </p>
                {x.answer ? (
                  <p className="mt-1 text-muted-foreground">
                    <b>R :</b> {x.answer}
                  </p>
                ) : isSeller ? (
                  <div className="mt-2 flex gap-2">
                    <input
                      value={answers[x.id] ?? ""}
                      onChange={(e) => setAnswers({ ...answers, [x.id]: e.target.value })}
                      placeholder="Votre réponse"
                      aria-label="Votre réponse"
                      className="flex-1 rounded-lg border border-border bg-background px-2 py-1 text-base sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => answer(x.id)}
                      disabled={busy === x.id}
                      className="rounded-lg bg-primary px-3 font-bold text-primary-foreground disabled:opacity-50"
                    >
                      {busy === x.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Répondre"}
                    </button>
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">
                    En attente de réponse du vendeur
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        {shop && shopProducts.length > 0 && (
          <section className="mt-12">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl font-bold">Autres articles de ce vendeur</h2>
              <Link
                to="/boutique/$slug"
                params={{ slug: shop.slug }}
                className="text-sm font-medium text-primary"
              >
                Voir la boutique
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {related.map((x) => (
                <ProductTile key={x.id} product={x} shop={shop} />
              ))}
            </div>
            {shopProducts.length > relatedShown && (
              <div className="mt-5 flex justify-center">
                <button
                  type="button"
                  onClick={() => setRelatedShown((c) => c + 10)}
                  className="rounded-full border border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground transition hover:border-primary/60"
                >
                  Voir plus d'articles
                </button>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
