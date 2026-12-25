import { createServerFn } from '@tanstack/react-start';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database } from '@/integrations/supabase/types';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { belongsToShop, whatsappNumber } from './shop-policy';

const SHOP_COLUMNS = 'id,slug,name,description,owner_id,whatsapp,city,logo_url,featured,status,banner_url,category,district,hours,delivery_info,payment_methods,return_policy';

export const getPublicCatalog = createServerFn({ method: 'GET' }).handler(async () => {
  const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  const url = process.env['SUPABASE_URL'];
  if (!key || !url) throw new Error('Catalogue indisponible');
  const client = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => {
    const headers = new Headers(init?.headers);
    if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
    headers.set('apikey', key);
    return fetch(input, { ...init, headers });
  } } });
  const [shops, products] = await Promise.all([
    client.from('boutiques').select(SHOP_COLUMNS).eq('active', true).eq('status', 'approved').order('sort_order'),
    client.from('products_publics').select('id,title,price,image_url,boutique_id,seller_id,category,product_type,featured,sales_count').order('created_at', { ascending: false }),
  ]);
  if (shops.error) console.error('Catalogue: boutiques indisponibles', shops.error.message);
  if (products.error) console.error('Catalogue: produits indisponibles', products.error.message);
  if (shops.error || products.error) return { shops: shops.data ?? [], products: [] as NonNullable<typeof products.data>, unavailable: true as const };
  return { shops: shops.data ?? [], products: (products.data ?? []).filter(p => p.id && p.title && shops.data?.some(s => belongsToShop(p, s))), unavailable: false as const };
});

export const getMyShop = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data: id, error: ensureError } = await context.supabase.rpc('ensure_my_boutique');
  if (ensureError || !id) throw new Error('Boutique indisponible');
  const { data, error } = await context.supabase.from('boutiques').select(`${SHOP_COLUMNS},rejection_reason,submitted_at`).eq('id', id).eq('owner_id', context.userId).single();
  if (error || !data) throw new Error('Boutique introuvable');
  return data;
});

/** Champs modifiables par le vendeur (brouillon ou envoi). Aucun effacement : seuls les champs fournis sont mis à jour. */
const shopDraftSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(300).optional(),
  category: z.string().trim().max(80).nullish(),
  city: z.string().trim().max(100).nullish(),
  district: z.string().trim().max(120).nullish(),
  whatsapp: z.string().trim().max(30).nullish(),
  hours: z.string().trim().max(200).nullish(),
  delivery_info: z.string().trim().max(600).nullish(),
  payment_methods: z.array(z.string().trim().min(1).max(40)).max(8).nullish(),
  return_policy: z.string().trim().max(600).nullish(),
  logo_url: z.string().max(2000).nullish(),
  banner_url: z.string().max(2000).nullish(),
});

const HTTPS = /^https:\/\//;

export const saveMyShop = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(input => shopDraftSchema.parse(input))
  .handler(async ({ data, context }) => {
    if (data.whatsapp) {
      const phone = whatsappNumber(data.whatsapp);
      if (!phone) throw new Error('Indiquez le numéro WhatsApp au bon format (8 chiffres ou avec indicatif)');
      data.whatsapp = phone;
    } else if (data.whatsapp === '') {
      data.whatsapp = null;
    }
    for (const field of ['logo_url', 'banner_url'] as const) {
      const value = data[field];
      if (value && !HTTPS.test(value)) throw new Error('Les images doivent utiliser une adresse HTTPS');
    }
    const { id, ...fields } = data;
    const update: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(fields)) {
      if (value === undefined) continue;
      update[key] = value === '' ? null : value;
    }
    if (Object.keys(update).length === 0) return { ok: true };
    const { data: saved, error } = await context.supabase.from('boutiques')
      .update(update as Partial<Database['public']['Tables']['boutiques']['Update']>)
      .eq('id', id).eq('owner_id', context.userId).select('id').single();
    if (error || !saved) throw new Error('Enregistrement impossible');
    return { ok: true };
  });

export const submitMyShopForValidation = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { error } = await context.supabase.rpc('submit_my_shop_for_validation');
  if (error) throw new Error(error.message);
  return { ok: true };
});
