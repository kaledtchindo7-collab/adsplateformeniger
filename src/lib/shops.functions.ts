import { createServerFn } from '@tanstack/react-start';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database } from '@/integrations/supabase/types';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { belongsToShop, whatsappNumber } from './shop-policy';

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
    client.from('boutiques').select('id,slug,name,description,owner_id,whatsapp,city,logo_url,featured').eq('active', true).order('sort_order'),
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
  const { data, error } = await context.supabase.from('boutiques').select('id,slug,name,description,whatsapp,city,logo_url').eq('id', id).eq('owner_id', context.userId).single();
  if (error || !data) throw new Error('Boutique introuvable');
  return data;
});

export const saveMyShop = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ id: z.string().uuid(), name: z.string().trim().min(2).max(100), description: z.string().trim().max(1500), city: z.string().trim().max(100), whatsapp: z.string().trim().max(30), logo_url: z.string().max(2000) }).parse(input))
  .handler(async ({ data, context }) => {
    const phone = data.whatsapp ? whatsappNumber(data.whatsapp) : null;
    if (data.whatsapp && !phone) throw new Error('Indiquez le numéro WhatsApp avec son indicatif pays');
    if (data.logo_url && !data.logo_url.startsWith('https://')) throw new Error('Le logo doit utiliser une adresse HTTPS');
    const { data: saved, error } = await context.supabase.from('boutiques').update({ name: data.name, description: data.description, city: data.city, whatsapp: phone, logo_url: data.logo_url || null }).eq('id', data.id).eq('owner_id', context.userId).select('id').single();
    if (error || !saved) throw new Error('Enregistrement impossible');
    return { ok: true };
  });
