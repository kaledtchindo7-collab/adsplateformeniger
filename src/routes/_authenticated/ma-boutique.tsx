import { createFileRoute, Link, useRouter } from '@tanstack/react-router';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, ArrowLeft, BadgeCheck, Check, ChevronLeft, ChevronRight, Clock, Copy, Download,
  ExternalLink, Eye, Loader2, MessageCircle, PauseCircle, Save, Send, Upload,
} from 'lucide-react';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { myShopQuery } from '@/lib/shops.queries';
import { saveMyShop, submitMyShopForValidation } from '@/lib/shops.functions';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/use-auth';
import { AppErrorState, AppNotFound } from '@/components/AppErrorState';

export const Route = createFileRoute('/_authenticated/ma-boutique')({
  loader: ({ context }) => context.queryClient.ensureQueryData(myShopQuery()),
  head: () => ({ meta: [{ title: 'Ma Boutique — ADS Niger' }, { name: 'description', content: 'Configurez votre boutique et partagez son lien et son QR code.' }, { property: 'og:title', content: 'Ma Boutique — ADS Niger' }, { property: 'og:description', content: 'Espace de gestion de votre boutique ADS.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
  errorComponent: ({ error, reset }) => <AppErrorState error={error instanceof Error ? error : new Error('Boutique indisponible')} reset={reset} />,
  notFoundComponent: AppNotFound,
  component: MyShop,
});

const STEPS = [
  { id: 1, label: 'Identité' },
  { id: 2, label: 'Contact' },
  { id: 3, label: 'Conditions de vente' },
  { id: 4, label: 'Aperçu et envoi' },
] as const;

const PAYMENT_OPTIONS = ['Espèces', 'Paiement à la livraison', 'Wave', 'Orange Money', 'MTN MoMo', 'Airtel Money', 'Carte bancaire', 'Virement'];
const CATEGORY_OPTIONS = ['Électronique', 'Mode et beauté', 'Maison', 'Sport', 'Auto-moto', 'Alimentation', 'Services', 'Formations', 'Autre'];

interface ShopForm {
  name: string;
  description: string;
  category: string;
  city: string;
  district: string;
  whatsapp: string;
  hours: string;
  logo_url: string;
  banner_url: string;
  delivery_info: string;
  payment_methods: string[];
  return_policy: string;
}

type ShopData = Awaited<ReturnType<typeof myShopQuery>['queryFn']>;
type ShopStatus = ShopData['status'];

const STATUS_UI: Record<ShopStatus, { title: string; hint: string; card: string }> = {
  pending: { title: 'Boutique en attente de validation', hint: 'Votre boutique sera visible publiquement dès que l’équipe ADS l’aura vérifiée. Vous pouvez continuer à la compléter.', card: 'border-orange-500/40 bg-orange-500/10 text-orange-300' },
  approved: { title: 'Boutique vérifiée et publiée', hint: 'Votre boutique est visible publiquement. Toute modification la fera repasser en validation.', card: 'border-success/40 bg-success/10 text-success' },
  rejected: { title: 'Boutique refusée', hint: 'Corrigez les points indiqués puis renvoyez-la pour validation.', card: 'border-destructive/40 bg-destructive/10 text-destructive' },
  suspended: { title: 'Boutique suspendue', hint: 'Votre boutique n’est plus visible. Contactez le support ADS pour la réactiver.', card: 'border-yellow-500/40 bg-yellow-500/10 text-yellow-400' },
};

function StatusIcon({ status }: { status: ShopStatus }) {
  if (status === 'approved') return <BadgeCheck className="h-5 w-5 shrink-0" />;
  if (status === 'rejected') return <AlertTriangle className="h-5 w-5 shrink-0" />;
  if (status === 'suspended') return <PauseCircle className="h-5 w-5 shrink-0" />;
  return <Clock className="h-5 w-5 shrink-0" />;
}

function MyShop() {
  const { data: shop } = useSuspenseQuery(myShopQuery());
  const { user } = useAuth();
  const router = useRouter();
  const client = useQueryClient();
  const save = useServerFn(saveMyShop);
  const submit = useServerFn(submitMyShopForValidation);
  const wizardRef = useRef<HTMLDivElement>(null);

  const [step, setStep] = useState(1);
  const [form, setForm] = useState<ShopForm>({
    name: shop.name,
    description: shop.description ?? '',
    category: shop.category ?? '',
    city: shop.city ?? '',
    district: shop.district ?? '',
    whatsapp: shop.whatsapp ?? '',
    hours: shop.hours ?? '',
    logo_url: shop.logo_url ?? '',
    banner_url: shop.banner_url ?? '',
    delivery_info: shop.delivery_info ?? '',
    payment_methods: shop.payment_methods ?? [],
    return_policy: shop.return_policy ?? '',
  });
  const [uploading, setUploading] = useState<'logo' | 'banner' | null>(null);

  const status = shop.status as ShopStatus;
  const ui = STATUS_UI[status] ?? STATUS_UI.pending;

  const publicLink = typeof window === 'undefined' ? '' : `${window.location.origin}/boutique/${shop.slug}`;
  const [qr, setQr] = useState('');
  useEffect(() => {
    if (status !== 'approved') return;
    QRCode.toDataURL(publicLink, { width: 768, margin: 4, errorCorrectionLevel: 'H' }).then(setQr).catch(() => setQr(''));
  }, [publicLink, status]);

  const refresh = () => Promise.all([client.invalidateQueries({ queryKey: ['my-shop'] }), client.invalidateQueries({ queryKey: ['public-catalog'] })]);

  const draftPayload = useMemo(() => ({
    name: form.name.trim(),
    description: form.description,
    category: form.category || null,
    city: form.city || null,
    district: form.district || null,
    whatsapp: form.whatsapp || null,
    hours: form.hours || null,
    delivery_info: form.delivery_info || null,
    payment_methods: form.payment_methods.length ? form.payment_methods : null,
    return_policy: form.return_policy || null,
    logo_url: form.logo_url || null,
    banner_url: form.banner_url || null,
  }), [form]);

  const saveDraft = useMutation({
    mutationFn: () => save({ data: draftPayload }),
    onSuccess: async () => { await refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });

  const submitShop = useMutation({
    mutationFn: async () => {
      await save({ data: draftPayload });
      await submit({ data: {} });
    },
    onSuccess: async () => {
      await refresh();
      toast.success('Boutique envoyée pour validation');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const nameValid = form.name.trim().length >= 2;
  const descriptionValid = form.description.trim().length >= 10;
  const canSubmit = status !== 'suspended' && nameValid && descriptionValid;

  async function upload(file: File, target: 'logo' | 'banner') {
    if (!user || uploading || saveDraft.isPending || submitShop.isPending) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      toast.error('Image JPG, PNG ou WebP, 5 Mo maximum');
      return;
    }
    setUploading(target);
    try {
      const path = `${user.id}/${target}-${crypto.randomUUID()}.${file.type.split('/')[1]}`;
      const result = await supabase.storage.from('product-images').upload(path, file, { contentType: file.type });
      if (result.error) throw result.error;
      const { data, error } = await supabase.storage.from('product-images').createSignedUrl(path, 315360000);
      if (error || !data) throw error ?? new Error('Image indisponible');
      setForm(f => ({ ...f, [target === 'logo' ? 'logo_url' : 'banner_url']: data.signedUrl }));
    } catch {
      toast.error(target === 'logo' ? 'Impossible d’envoyer le logo' : 'Impossible d’envoyer la couverture');
    } finally {
      setUploading(null);
    }
  }

  function goToStep(next: number) {
    if (next === 1 && !nameValid) { toast.error('Le nom doit contenir au moins 2 caractères'); return; }
    if (next > step) saveDraft.mutate();
    setStep(Math.min(4, Math.max(1, next)));
    if (next === 4) wizardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function togglePayment(method: string) {
    setForm(f => ({
      ...f,
      payment_methods: f.payment_methods.includes(method)
        ? f.payment_methods.filter(m => m !== method)
        : f.payment_methods.length >= 8 ? f.payment_methods : [...f.payment_methods, method],
    }));
  }

  return (
    <div className="ads-surface min-h-screen bg-background pb-24 text-foreground">
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        <div className="flex items-center gap-3">
          <Button size="icon" variant="outline" aria-label="Retour" onClick={() => (window.history.length > 1 ? router.history.back() : router.navigate({ to: '/dashboard' }))}>
            <ArrowLeft />
          </Button>
          <h1 className="text-3xl font-bold">Ma Boutique</h1>
        </div>

        {/* Bandeau de statut : En attente / Approuvé / Refusé / Suspendu */}
        <section aria-live="polite" className={`mt-6 rounded-xl border p-4 sm:p-5 ${ui.card}`}>
          <div className="flex flex-wrap items-start gap-3">
            <StatusIcon status={status} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{ui.title}</p>
              <p className="mt-1 text-sm opacity-90">{ui.hint}</p>
              {shop.rejection_reason && status !== 'approved' && (
                <p className="mt-2 rounded-lg bg-background/40 px-3 py-2 text-sm font-medium">Motif de l’équipe ADS : {shop.rejection_reason}</p>
              )}
              {status === 'pending' && shop.submitted_at && (
                <p className="mt-2 text-xs opacity-80">Envoyée le {new Date(shop.submitted_at).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}</p>
              )}
            </div>
            {status === 'rejected' && (
              <Button onClick={() => { setStep(1); wizardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
                Corriger et renvoyer<ChevronRight />
              </Button>
            )}
          </div>
        </section>

        {/* Partage : uniquement quand la boutique est publiée */}
        {status === 'approved' && (
          <section className="mt-6 rounded-xl border border-border bg-card p-4 sm:p-5">
            <h2 className="text-lg font-bold">Partager ma boutique</h2>
            <p className="mt-1 break-all text-sm text-muted-foreground">{publicLink}</p>
            <div className="mt-4 flex flex-wrap items-start gap-3">
              <Button asChild><Link to="/boutique/$slug" params={{ slug: shop.slug }}><ExternalLink />Voir ma boutique</Link></Button>
              <Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(publicLink); toast.success('Lien copié'); } catch { toast.error('Copie indisponible'); } }}>
                <Copy />Copier le lien
              </Button>
              <Button variant="secondary" asChild>
                <a href={`https://wa.me/?text=${encodeURIComponent(`${shop.name}\n${publicLink}`)}`} target="_blank" rel="noreferrer"><MessageCircle />Partager sur WhatsApp</a>
              </Button>
              {qr && (
                <div className="ml-auto flex flex-col items-center gap-2">
                  <img src={qr} alt="QR code de votre boutique" className="w-32 rounded-lg border border-border" />
                  <Button asChild variant="outline" size="sm"><a href={qr} download={`boutique-${shop.slug}.png`}><Download />Télécharger le QR</a></Button>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Assistant de configuration en 4 étapes */}
        <section ref={wizardRef} className="mt-8 scroll-mt-4 rounded-xl border border-border bg-card p-4 sm:p-6">
          <h2 className="text-xl font-bold">Configurer ma boutique</h2>
          <p className="mt-1 text-sm text-muted-foreground">Complétez les informations : chaque étape est enregistrée comme brouillon automatiquement.</p>

          {/* Barre de progression */}
          <div className="mt-5">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span aria-live="polite">Étape {step} sur 4 — {STEPS[step - 1].label}</span>
              <span>{Math.round((step / 4) * 100)} %</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={step} aria-valuemin={1} aria-valuemax={4} aria-label="Progression de la configuration">
              <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${(step / 4) * 100}%` }} />
            </div>
            <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {STEPS.map(s => {
                const current = s.id === step;
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => (s.id <= step ? setStep(s.id) : undefined)}
                      disabled={s.id > step}
                      aria-current={current ? 'step' : undefined}
                      className={`flex h-11 w-full items-center gap-2 rounded-lg border px-3 text-left text-sm font-medium transition-colors ${
                        current ? 'border-primary bg-primary/10 text-foreground'
                        : s.id < step ? 'border-success/40 bg-success/10 text-success'
                        : 'border-border text-muted-foreground'
                      }`}
                    >
                      <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${s.id < step ? 'bg-success text-background' : current ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
                        {s.id < step ? <Check className="h-3.5 w-3.5" /> : s.id}
                      </span>
                      {s.label}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          <form className="mt-6" onSubmit={e => { e.preventDefault(); if (step < 4) goToStep(step + 1); }}>
            {step === 1 && (
              <fieldset className="space-y-5">
                <legend className="text-lg font-bold">Identité de la boutique</legend>
                <div>
                  <label htmlFor="shop-name" className="text-sm font-medium">Nom de la boutique</label>
                  <Input id="shop-name" required minLength={2} maxLength={100} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="mt-2 h-11" aria-describedby="shop-name-help" />
                  <p id="shop-name-help" className="mt-1.5 text-xs text-muted-foreground">C’est le nom affiché aux visiteurs.{!nameValid && <span className="text-destructive"> Au moins 2 caractères.</span>}</p>
                </div>
                <div>
                  <label htmlFor="shop-description" className="text-sm font-medium">Description</label>
                  <Textarea id="shop-description" maxLength={1000} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} className="mt-2 min-h-28" aria-describedby="shop-description-help" />
                  <p id="shop-description-help" className="mt-1.5 text-xs text-muted-foreground">Présentez votre activité : produits, style, expérience.{' '}{form.description.trim().length}/1000 —{' '}{descriptionValid ? 'prête pour envoi' : <span className="text-orange-400">10 caractères minimum pour envoyer</span>}</p>
                </div>
                <div>
                  <label htmlFor="shop-category" className="text-sm font-medium">Catégorie principale</label>
                  <Input id="shop-category" list="shop-category-options" maxLength={80} value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} className="mt-2 h-11" />
                  <datalist id="shop-category-options">{CATEGORY_OPTIONS.map(c => <option key={c} value={c} />)}</datalist>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="shop-city" className="text-sm font-medium">Ville</label>
                    <Input id="shop-city" maxLength={100} value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} className="mt-2 h-11" placeholder="Niamey" />
                  </div>
                  <div>
                    <label htmlFor="shop-district" className="text-sm font-medium">Quartier</label>
                    <Input id="shop-district" maxLength={120} value={form.district} onChange={e => setForm({ ...form, district: e.target.value })} className="mt-2 h-11" />
                  </div>
                </div>
              </fieldset>
            )}

            {step === 2 && (
              <fieldset className="space-y-5">
                <legend className="text-lg font-bold">Contact et images</legend>
                <div>
                  <label htmlFor="shop-whatsapp" className="text-sm font-medium">WhatsApp public du vendeur</label>
                  <Input id="shop-whatsapp" type="tel" placeholder="+227…" maxLength={30} value={form.whatsapp} onChange={e => setForm({ ...form, whatsapp: e.target.value })} className="mt-2 h-11" aria-describedby="shop-whatsapp-help" />
                  <p id="shop-whatsapp-help" className="mt-1.5 text-xs text-muted-foreground">Ce numéro sera visible par les visiteurs. Laissez vide pour ne pas afficher de contact WhatsApp.</p>
                </div>
                <div>
                  <label htmlFor="shop-hours" className="text-sm font-medium">Horaires de disponibilité</label>
                  <Input id="shop-hours" maxLength={200} value={form.hours} onChange={e => setForm({ ...form, hours: e.target.value })} className="mt-2 h-11" placeholder="Lundi à samedi, 8 h à 18 h" />
                </div>
                <div>
                  <label htmlFor="shop-logo" className="flex items-center gap-2 text-sm font-medium"><Upload className="h-4 w-4" />Logo (carré)</label>
                  <input id="shop-logo" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading !== null || saveDraft.isPending} className="mt-2 w-full text-sm" onChange={e => { const f = e.target.files?.[0]; if (f) upload(f, 'logo'); }} />
                  {form.logo_url && <img src={form.logo_url} alt="Aperçu du logo" className="mt-3 h-20 w-20 rounded-full border border-border object-cover" />}
                </div>
                <div>
                  <label htmlFor="shop-banner" className="flex items-center gap-2 text-sm font-medium"><Upload className="h-4 w-4" />Photo de couverture (large)</label>
                  <input id="shop-banner" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading !== null || saveDraft.isPending} className="mt-2 w-full text-sm" onChange={e => { const f = e.target.files?.[0]; if (f) upload(f, 'banner'); }} />
                  {form.banner_url && <img src={form.banner_url} alt="Aperçu de la couverture" className="mt-3 h-24 w-full rounded-lg border border-border object-cover" />}
                  <p className="mt-1.5 text-xs text-muted-foreground">Si aucune couverture n’est fournie, les premières photos de produits seront utilisées.</p>
                </div>
              </fieldset>
            )}

            {step === 3 && (
              <fieldset className="space-y-5">
                <legend className="text-lg font-bold">Conditions de vente</legend>
                <div>
                  <label htmlFor="shop-delivery" className="text-sm font-medium">Livraison</label>
                  <Textarea id="shop-delivery" maxLength={600} value={form.delivery_info} onChange={e => setForm({ ...form, delivery_info: e.target.value })} className="mt-2 min-h-24" placeholder="Zones couvertes, délais et frais de livraison" />
                </div>
                <div>
                  <p className="text-sm font-medium" id="shop-payments-label">Moyens de paiement acceptés</p>
                  <div className="mt-2 flex flex-wrap gap-2" role="group" aria-labelledby="shop-payments-label">
                    {PAYMENT_OPTIONS.map(method => {
                      const active = form.payment_methods.includes(method);
                      return (
                        <button key={method} type="button" aria-pressed={active} onClick={() => togglePayment(method)}
                          className={`h-11 rounded-full border px-4 text-sm font-medium transition-colors ${active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-muted-foreground hover:border-primary/60 hover:text-foreground'}`}>
                          {method}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label htmlFor="shop-returns" className="text-sm font-medium">Conditions de retour</label>
                  <Textarea id="shop-returns" maxLength={600} value={form.return_policy} onChange={e => setForm({ ...form, return_policy: e.target.value })} className="mt-2 min-h-24" placeholder="Délai et modalités de retour ou d’échange" />
                </div>
              </fieldset>
            )}

            {step === 4 && (
              <fieldset className="space-y-6">
                <legend className="text-lg font-bold">Aperçu et envoi</legend>
                <div className="overflow-hidden rounded-xl border border-border">
                  <div className="h-20 bg-muted sm:h-28">
                    {form.banner_url
                      ? <img src={form.banner_url} alt="" className="h-full w-full object-cover" />
                      : <div className="h-full w-full bg-gradient-to-r from-primary/25 via-success/15 to-primary/25" />}
                  </div>
                  <div className="px-4 pb-4">
                    <div className="-mt-10 flex items-end gap-4">
                      {form.logo_url
                        ? <img src={form.logo_url} alt="" className="h-20 w-20 rounded-full border-4 border-card bg-card object-cover shadow-lg" />
                        : <div className="grid h-20 w-20 place-items-center rounded-full border-4 border-card bg-secondary text-2xl font-black shadow-lg">{form.name.trim().charAt(0).toUpperCase() || 'B'}</div>}
                    </div>
                    <p className="mt-3 text-xs font-semibold text-success">Boutique sur ADS Niger</p>
                    <p className="mt-0.5 text-2xl font-extrabold">{form.name.trim() || 'Nom de la boutique'}</p>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      {status === 'approved' && <span className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-3 py-1 font-semibold text-success"><BadgeCheck className="h-3.5 w-3.5" />Boutique vérifiée</span>}
                      {[form.city, form.district].filter(Boolean).join(' · ') && <span className="rounded-full bg-secondary px-3 py-1 font-medium">{[form.city, form.district].filter(Boolean).join(' · ')}</span>}
                      {form.category && <span className="rounded-full bg-secondary px-3 py-1 font-medium">{form.category}</span>}
                    </div>
                    {form.description.trim() && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{form.description}</p>}
                    {(form.delivery_info || form.payment_methods.length > 0 || form.hours || form.return_policy) && (
                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        {form.delivery_info && <div className="rounded-lg border border-border p-3"><p className="text-xs font-semibold uppercase text-muted-foreground">Livraison</p><p className="mt-1 whitespace-pre-line text-sm">{form.delivery_info}</p></div>}
                        {form.payment_methods.length > 0 && <div className="rounded-lg border border-border p-3"><p className="text-xs font-semibold uppercase text-muted-foreground">Paiement</p><p className="mt-1 text-sm">{form.payment_methods.join(' · ')}</p></div>}
                        {form.hours && <div className="rounded-lg border border-border p-3"><p className="text-xs font-semibold uppercase text-muted-foreground">Horaires</p><p className="mt-1 whitespace-pre-line text-sm">{form.hours}</p></div>}
                        {form.return_policy && <div className="rounded-lg border border-border p-3"><p className="text-xs font-semibold uppercase text-muted-foreground">Retours</p><p className="mt-1 whitespace-pre-line text-sm">{form.return_policy}</p></div>}
                      </div>
                    )}
                    <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground"><Eye className="h-3.5 w-3.5" />Aperçu — vos données personnelles ne sont jamais affichées aux visiteurs.</p>
                  </div>
                </div>

                <ul className="space-y-2 rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">
                  <li>Vérification par l’équipe ADS : informations exactes, conditions de vente claires, contenu conforme.</li>
                  <li>Après approbation, la boutique est publiée à l’adresse <span className="break-all font-mono text-xs">{publicLink}</span></li>
                  <li>Toute modification ultérieure fait repasser la boutique en validation.</li>
                </ul>
                {!canSubmit && (
                  <p className="text-sm text-orange-400">
                    {status === 'suspended'
                      ? 'Boutique suspendue : contactez le support ADS avant tout nouvel envoi.'
                      : !nameValid || !descriptionValid
                        ? 'Pour envoyer : un nom de 2 caractères minimum et une description de 10 caractères minimum.'
                        : null}
                  </p>
                )}
              </fieldset>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              {step > 1 && <Button type="button" variant="outline" className="h-11" onClick={() => setStep(step - 1)}><ChevronLeft />Précédent</Button>}
              {step < 4 && <Button type="submit" className="h-11" disabled={saveDraft.isPending}>{saveDraft.isPending ? <Loader2 className="animate-spin" /> : null}Continuer<ChevronRight /></Button>}
              {step === 4 && (
                <>
                  <Button type="button" variant="outline" className="h-11" disabled={saveDraft.isPending || submitShop.isPending} onClick={() => saveDraft.mutate()}>
                    {saveDraft.isPending ? <Loader2 className="animate-spin" /> : <Save />}Enregistrer le brouillon
                  </Button>
                  <Button type="button" className="h-11" disabled={!canSubmit || saveDraft.isPending || submitShop.isPending} onClick={() => submitShop.mutate()}>
                    {submitShop.isPending ? <Loader2 className="animate-spin" /> : status === 'rejected' ? <Send /> : null}
                    {status === 'rejected' ? 'Corriger et renvoyer' : 'Envoyer pour validation'}
                  </Button>
                </>
              )}
              <Button asChild variant="ghost" className="h-11"><Link to="/produits">Mes produits</Link></Button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
