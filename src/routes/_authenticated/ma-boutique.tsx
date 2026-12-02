import { createFileRoute, Link, useRouter } from '@tanstack/react-router';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useEffect, useState } from 'react';
import { ArrowLeft, Copy, Download, ExternalLink, Loader2, MessageCircle, Save, Upload } from 'lucide-react';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { myShopQuery } from '@/lib/shops.queries';
import { saveMyShop } from '@/lib/shops.functions';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/use-auth';
import { AppErrorState, AppNotFound } from '@/components/AppErrorState';
export const Route = createFileRoute('/_authenticated/ma-boutique')({
  loader: ({ context }) => context.queryClient.ensureQueryData(myShopQuery()),
  head: () => ({ meta: [{ title: 'Ma Boutique — ADS Niger' }, { name: 'description', content: 'Personnalisez votre boutique et partagez son lien et son QR code.' }, { property: 'og:title', content: 'Ma Boutique — ADS Niger' }, { property: 'og:description', content: 'Espace de gestion de votre boutique ADS.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
  errorComponent: ({ error, reset }) => <AppErrorState error={error instanceof Error ? error : new Error('Boutique indisponible')} reset={reset} />,
  notFoundComponent: AppNotFound,
  component: MyShop,
});
function MyShop() {
  const { data: shop } = useSuspenseQuery(myShopQuery());
  const { user } = useAuth();
  const router = useRouter();
  const client = useQueryClient();
  const save = useServerFn(saveMyShop);
  const [form, setForm] = useState({ name: shop.name, description: shop.description ?? '', whatsapp: shop.whatsapp ?? '', city: shop.city ?? '', logo_url: shop.logo_url ?? '' });
  const [link, setLink] = useState('');
  const [qr, setQr] = useState('');
  const [uploading, setUploading] = useState(false);
  useEffect(() => { const url = `${window.location.origin}/boutique/${shop.slug}`; setLink(url); QRCode.toDataURL(url, { width: 768, margin: 4, errorCorrectionLevel: 'H' }).then(setQr).catch(() => toast.error('QR code indisponible')); }, [shop.slug]);
  const mutation = useMutation({ mutationFn: () => save({ data: { id: shop.id, ...form } }), onSuccess: async () => { await Promise.all([client.invalidateQueries({ queryKey: ['my-shop'] }), client.invalidateQueries({ queryKey: ['public-catalog'] })]); toast.success('Boutique enregistrée'); }, onError: (error) => toast.error(error.message) });
  async function upload(file: File) {
    if (!user || uploading || mutation.isPending) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) { toast.error('Logo JPG, PNG ou WebP, 5 Mo maximum'); return; }
    setUploading(true);
    try { const path = `${user.id}/logo-${crypto.randomUUID()}.${file.type.split('/')[1]}`; const result = await supabase.storage.from('product-images').upload(path, file, { contentType: file.type }); if (result.error) throw result.error; const { data, error } = await supabase.storage.from('product-images').createSignedUrl(path, 315360000); if (error || !data) throw error ?? new Error('Logo indisponible'); setForm(f => ({ ...f, logo_url: data.signedUrl })); }
    catch { toast.error('Impossible d’envoyer le logo'); } finally { setUploading(false); }
  }
  return <div className="ads-surface bg-background text-foreground min-h-screen"><div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6"><div className="flex items-center gap-3"><Button size="icon" variant="outline" aria-label="Retour" onClick={() => window.history.length > 1 ? router.history.back() : router.navigate({ to: '/dashboard' })}><ArrowLeft /></Button><h1 className="text-3xl font-bold">Ma Boutique</h1></div>
    <p className="mt-5 text-muted-foreground">Votre boutique est prête à être partagée.</p><div className="mt-6 flex flex-wrap gap-3"><Button asChild><Link to="/boutique/$slug" params={{ slug: shop.slug }}><ExternalLink />Voir ma boutique</Link></Button><Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(link); toast.success('Lien copié'); } catch { toast.error('Copie indisponible'); } }}><Copy />Copier le lien</Button><Button variant="secondary" asChild><a href={`https://wa.me/?text=${encodeURIComponent(`${shop.name}\n${link}`)}`} target="_blank" rel="noreferrer"><MessageCircle />Partager sur WhatsApp</a></Button></div>
    <div className="mt-10 grid gap-10 md:grid-cols-[1fr_240px]"><form onSubmit={e => { e.preventDefault(); if (!uploading && !mutation.isPending) mutation.mutate(); }} className="space-y-5"><h2 className="text-xl font-bold">Présentation de la boutique</h2><div><label htmlFor="shop-name" className="text-sm font-medium">Nom de la boutique</label><Input id="shop-name" required minLength={2} maxLength={100} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="mt-2" /></div><div><label htmlFor="shop-description" className="text-sm font-medium">Description</label><Textarea id="shop-description" maxLength={1500} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} className="mt-2 min-h-32" /></div><div><label htmlFor="shop-city" className="text-sm font-medium">Ville</label><Input id="shop-city" maxLength={100} value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} className="mt-2" /></div><div><label htmlFor="shop-whatsapp" className="text-sm font-medium">WhatsApp public du vendeur</label><Input id="shop-whatsapp" type="tel" placeholder="+227…" value={form.whatsapp} onChange={e => setForm({ ...form, whatsapp: e.target.value })} className="mt-2" /><p className="mt-2 text-xs text-muted-foreground">Ce numéro sera visible par les visiteurs. Laissez vide pour ne pas afficher de contact WhatsApp.</p></div><div><label htmlFor="shop-logo" className="flex items-center gap-2 text-sm font-medium"><Upload className="h-4 w-4" />Logo</label><input id="shop-logo" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading || mutation.isPending} className="mt-2 w-full text-sm" onChange={e => { const f = e.target.files?.[0]; if (f) upload(f); }} />{form.logo_url && <img src={form.logo_url} alt="Logo de votre boutique" className="mt-3 h-20 w-20 rounded-lg object-cover" />}</div><Button type="submit" disabled={uploading || mutation.isPending}>{uploading || mutation.isPending ? <Loader2 className="animate-spin" /> : <Save />}Enregistrer la boutique</Button><Button asChild variant="outline" className="ml-3"><Link to="/produits">Mes produits</Link></Button></form>
      <aside className="border-t border-border pt-6 md:border-t-0 md:border-l md:pl-6"><h2 className="font-bold">QR de votre boutique</h2>{qr && <><img src={qr} alt="QR code scannable de votre boutique" className="mt-4 w-full max-w-60" /><Button asChild variant="outline" className="mt-4 w-full"><a href={qr} download={`boutique-${shop.slug}.png`}><Download />Télécharger le QR</a></Button></>}<p className="mt-4 break-all text-xs text-muted-foreground">{link}</p></aside>
    </div></div></div>;
}
