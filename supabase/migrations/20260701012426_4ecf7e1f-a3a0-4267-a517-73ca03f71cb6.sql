
-- ============ COLONNES SUPPLÉMENTAIRES PROFILES ============
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS referral_code TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS referred_by UUID REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS member_number SERIAL;

-- Générer les codes parrainage manquants (8 caractères, chiffres/lettres)
UPDATE public.profiles
   SET referral_code = upper(substr(md5(id::text || random()::text), 1, 8))
 WHERE referral_code IS NULL;

ALTER TABLE public.profiles ALTER COLUMN referral_code SET DEFAULT upper(substr(md5(gen_random_uuid()::text), 1, 8));

-- ============ BOUTIQUES ============
CREATE TABLE IF NOT EXISTS public.boutiques (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  color TEXT DEFAULT '#FF6B35',
  featured BOOLEAN NOT NULL DEFAULT false,
  active BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.boutiques TO anon, authenticated;
GRANT ALL ON public.boutiques TO service_role;
ALTER TABLE public.boutiques ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Boutiques publiques" ON public.boutiques FOR SELECT USING (active = true OR public.is_admin(auth.uid()));
CREATE POLICY "Admins gèrent les boutiques" ON public.boutiques FOR ALL USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Seed des 13 boutiques
INSERT INTO public.boutiques (slug, name, description, icon, color, featured, sort_order) VALUES
  ('khaled-ads-shop-227', 'Khaled ADS Shop 227', 'Produits exclusifs du fondateur', '👑', '#FFD700', true, 1),
  ('afrique-shop', 'Afrique Shop', 'Marketplace générale pour toute l''Afrique', '🌍', '#00D4AA', true, 2),
  ('afrimonetize', 'Afrimonetize', 'Formations monétisation avec certificat', '💎', '#8B5CF6', false, 3),
  ('phone-access', 'Phone & Access', 'Téléphones et accessoires', '📱', '#3B82F6', false, 4),
  ('ads-formations', 'ADS Formations', 'Catalogue complet de formations', '🎓', '#F59E0B', false, 5),
  ('ads-store', 'ADS Store', 'Produits digitaux téléchargeables', '🛍️', '#EF4444', false, 6),
  ('ads-carte', 'ADS Carte', 'Carte virtuelle rechargeable', '💳', '#10B981', false, 7),
  ('ads-suivi', 'ADS Suivi', 'Suivi de commandes temps réel', '📦', '#6366F1', false, 8),
  ('ads-livraison', 'ADS Livraison', 'Gestion des livraisons', '🚚', '#F97316', false, 9),
  ('ads-service', 'ADS Service', 'Services entre membres', '🛠️', '#14B8A6', false, 10),
  ('ads-monetisation', 'ADS Monétisation', 'Liens affiliation & conversions', '💰', '#22C55E', false, 11),
  ('ads-createurs', 'ADS Créateurs', 'Contenus exclusifs créateurs', '🎨', '#EC4899', false, 12),
  ('ads-email', 'ADS Email', 'Campagnes email marketing', '✉️', '#0EA5E9', false, 13)
ON CONFLICT (slug) DO NOTHING;

-- ============ PRODUCTS ============
CREATE TYPE public.product_status AS ENUM ('pending', 'active', 'rejected', 'suspended');

CREATE TABLE public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  boutique_id UUID NOT NULL REFERENCES public.boutiques(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  slug TEXT,
  description TEXT,
  price NUMERIC(14,2) NOT NULL CHECK (price >= 0),
  currency TEXT NOT NULL DEFAULT 'FCFA',
  image_url TEXT,
  file_url TEXT,
  category TEXT,
  status public.product_status NOT NULL DEFAULT 'pending',
  delegated_commission_pct NUMERIC(5,2) NOT NULL DEFAULT 10 CHECK (delegated_commission_pct BETWEEN 0 AND 50),
  sales_count INT NOT NULL DEFAULT 0,
  featured BOOLEAN NOT NULL DEFAULT false,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.products TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Produits actifs visibles publiquement" ON public.products FOR SELECT
  USING (status = 'active' OR seller_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "Vendeurs créent leurs produits" ON public.products FOR INSERT
  WITH CHECK (auth.uid() = seller_id);
CREATE POLICY "Vendeurs modifient leurs produits" ON public.products FOR UPDATE
  USING (auth.uid() = seller_id OR public.is_admin(auth.uid()))
  WITH CHECK (auth.uid() = seller_id OR public.is_admin(auth.uid()));
CREATE POLICY "Vendeurs suppriment leurs produits" ON public.products FOR DELETE
  USING (auth.uid() = seller_id OR public.is_admin(auth.uid()));
CREATE TRIGGER products_updated_at BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX idx_products_boutique ON public.products(boutique_id, status);
CREATE INDEX idx_products_seller ON public.products(seller_id);

-- ============ ORDERS ============
CREATE TYPE public.order_status AS ENUM ('pending', 'paid', 'delivered', 'cancelled', 'refunded');

CREATE TABLE public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id UUID NOT NULL REFERENCES auth.users(id),
  seller_id UUID NOT NULL REFERENCES auth.users(id),
  product_id UUID NOT NULL REFERENCES public.products(id),
  reseller_id UUID REFERENCES auth.users(id),
  amount NUMERIC(14,2) NOT NULL,
  seller_share NUMERIC(14,2) NOT NULL,
  reseller_share NUMERIC(14,2) NOT NULL DEFAULT 0,
  platform_share NUMERIC(14,2) NOT NULL,
  status public.order_status NOT NULL DEFAULT 'pending',
  order_number TEXT NOT NULL UNIQUE DEFAULT ('ADS-' || to_char(now(),'YYYY') || '-' || lpad((floor(random()*1000000))::text,6,'0')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Parties voient leurs commandes" ON public.orders FOR SELECT
  USING (auth.uid() IN (buyer_id, seller_id, reseller_id) OR public.is_admin(auth.uid()));

-- ============ PRODUCT REVIEWS ============
CREATE TABLE public.product_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  order_id UUID REFERENCES public.orders(id),
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  image_url TEXT,
  verified_purchase BOOLEAN NOT NULL DEFAULT false,
  seller_reply TEXT,
  seller_replied_at TIMESTAMPTZ,
  reported BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (product_id, reviewer_id)
);
GRANT SELECT ON public.product_reviews TO anon, authenticated;
GRANT INSERT, UPDATE ON public.product_reviews TO authenticated;
GRANT ALL ON public.product_reviews TO service_role;
ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Avis publics" ON public.product_reviews FOR SELECT USING (true);
CREATE POLICY "Utilisateurs postent leurs avis" ON public.product_reviews FOR INSERT
  WITH CHECK (auth.uid() = reviewer_id);
CREATE POLICY "Vendeurs répondent, admins modèrent" ON public.product_reviews FOR UPDATE
  USING (
    public.is_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.seller_id = auth.uid())
  );
CREATE POLICY "Admins suppriment les avis" ON public.product_reviews FOR DELETE
  USING (public.is_admin(auth.uid()));

-- ============ REFERRALS ============
CREATE TABLE public.referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  code_used TEXT NOT NULL,
  reward_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  reward_paid BOOLEAN NOT NULL DEFAULT false,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.referrals TO authenticated;
GRANT ALL ON public.referrals TO service_role;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Voir mes parrainages" ON public.referrals FOR SELECT
  USING (auth.uid() IN (referrer_id, referred_id) OR public.is_admin(auth.uid()));

-- ============ NOTIFICATIONS ============
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Voir mes notifs" ON public.notifications FOR SELECT
  USING (auth.uid() = user_id);
CREATE POLICY "Marquer mes notifs lues" ON public.notifications FOR UPDATE
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX idx_notifs_user_unread ON public.notifications(user_id, read, created_at DESC);

-- ============ USER STATS (XP, niveaux, badges) ============
CREATE TABLE public.user_stats (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  xp INT NOT NULL DEFAULT 0,
  level TEXT NOT NULL DEFAULT 'Débutant',
  active_referrals INT NOT NULL DEFAULT 0,
  total_sales INT NOT NULL DEFAULT 0,
  total_earned NUMERIC(14,2) NOT NULL DEFAULT 0,
  badges JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.user_stats TO anon, authenticated;
GRANT ALL ON public.user_stats TO service_role;
ALTER TABLE public.user_stats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Stats publiques" ON public.user_stats FOR SELECT USING (true);

-- Seed pour utilisateurs existants
INSERT INTO public.user_stats (user_id)
SELECT id FROM auth.users
ON CONFLICT DO NOTHING;

-- ============ FONCTIONS ============

-- Étendre handle_new_user pour créer user_stats et enregistrer parrainage
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  is_founder BOOLEAN := lower(NEW.email) = 'khaled227@ads-platform.com';
  v_ref_code TEXT := NEW.raw_user_meta_data ->> 'referral_code';
  v_referrer UUID;
BEGIN
  IF v_ref_code IS NOT NULL THEN
    SELECT id INTO v_referrer FROM public.profiles WHERE referral_code = upper(v_ref_code) LIMIT 1;
  END IF;

  INSERT INTO public.profiles (id, full_name, phone, country, status, validated_at, referred_by)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data ->> 'full_name',
    NEW.raw_user_meta_data ->> 'phone',
    NEW.raw_user_meta_data ->> 'country',
    CASE WHEN is_founder THEN 'active'::public.account_status ELSE 'pending'::public.account_status END,
    CASE WHEN is_founder THEN now() ELSE NULL END,
    v_referrer
  );

  INSERT INTO public.account_validations (user_id, status, decided_at)
  VALUES (
    NEW.id,
    CASE WHEN is_founder THEN 'active'::public.account_status ELSE 'pending'::public.account_status END,
    CASE WHEN is_founder THEN now() ELSE NULL END
  );

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user');
  IF is_founder THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin');
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin');
  END IF;

  INSERT INTO public.wallets (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  INSERT INTO public.user_stats (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;

  IF v_referrer IS NOT NULL THEN
    INSERT INTO public.referrals (referrer_id, referred_id, code_used)
    VALUES (v_referrer, NEW.id, v_ref_code);
  END IF;

  RETURN NEW;
END;
$$;

-- Notification helper
CREATE OR REPLACE FUNCTION public.notify_user(_user_id UUID, _type TEXT, _title TEXT, _body TEXT, _link TEXT DEFAULT NULL)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id UUID;
BEGIN
  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (_user_id, _type, _title, _body, _link)
  RETURNING id INTO v_id;
  RETURN v_id;
END; $$;

-- Enregistrer une vente (atomique)
CREATE OR REPLACE FUNCTION public.record_sale(_product_id UUID, _reseller_id UUID DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_buyer UUID := auth.uid();
  v_prod public.products;
  v_platform_pct NUMERIC := 5;
  v_reseller_pct NUMERIC := 0;
  v_amount NUMERIC;
  v_seller_share NUMERIC;
  v_reseller_share NUMERIC := 0;
  v_platform_share NUMERIC;
  v_order_id UUID;
  v_buyer_bal NUMERIC;
BEGIN
  IF v_buyer IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO v_prod FROM public.products WHERE id=_product_id AND status='active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Produit indisponible'; END IF;
  IF v_prod.seller_id = v_buyer THEN RAISE EXCEPTION 'Impossible d''acheter votre propre produit'; END IF;

  v_amount := v_prod.price;
  IF _reseller_id IS NOT NULL AND _reseller_id <> v_prod.seller_id THEN
    v_reseller_pct := v_prod.delegated_commission_pct;
    v_reseller_share := round(v_amount * v_reseller_pct / 100, 2);
  END IF;
  v_platform_share := round(v_amount * v_platform_pct / 100, 2);
  v_seller_share := v_amount - v_reseller_share - v_platform_share;

  -- Débit acheteur
  UPDATE public.wallets SET balance = balance - v_amount
    WHERE user_id = v_buyer AND balance >= v_amount
    RETURNING balance INTO v_buyer_bal;
  IF v_buyer_bal IS NULL THEN RAISE EXCEPTION 'Solde insuffisant'; END IF;

  INSERT INTO public.orders (buyer_id, seller_id, product_id, reseller_id, amount, seller_share, reseller_share, platform_share, status)
  VALUES (v_buyer, v_prod.seller_id, _product_id, _reseller_id, v_amount, v_seller_share, v_reseller_share, v_platform_share, 'paid')
  RETURNING id INTO v_order_id;

  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description, related_id)
  VALUES (v_buyer, 'purchase', 'completed', -v_amount, v_buyer_bal, 'Achat: ' || v_prod.title, v_order_id);

  -- Crédit vendeur
  UPDATE public.wallets SET balance = balance + v_seller_share, total_earned = total_earned + v_seller_share
    WHERE user_id = v_prod.seller_id;
  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description, related_id)
  SELECT v_prod.seller_id, 'sale', 'completed', v_seller_share, balance, 'Vente: ' || v_prod.title, v_order_id
    FROM public.wallets WHERE user_id = v_prod.seller_id;

  -- Crédit revendeur
  IF v_reseller_share > 0 THEN
    UPDATE public.wallets SET balance = balance + v_reseller_share, total_earned = total_earned + v_reseller_share
      WHERE user_id = _reseller_id;
    INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description, related_id)
    SELECT _reseller_id, 'commission', 'completed', v_reseller_share, balance, 'Commission vente déléguée', v_order_id
      FROM public.wallets WHERE user_id = _reseller_id;
    PERFORM public.notify_user(_reseller_id, 'commission', 'Commission reçue', 'Vous avez gagné ' || v_reseller_share || ' FCFA', '/wallet');
  END IF;

  -- Compteurs
  UPDATE public.products SET sales_count = sales_count + 1 WHERE id = _product_id;
  UPDATE public.user_stats SET total_sales = total_sales + 1, total_earned = total_earned + v_seller_share, xp = xp + 10, updated_at = now()
    WHERE user_id = v_prod.seller_id;

  -- Notifications
  PERFORM public.notify_user(v_prod.seller_id, 'sale', 'Nouvelle vente !', 'Vous avez vendu: ' || v_prod.title, '/wallet');
  PERFORM public.notify_user(v_buyer, 'purchase', 'Achat confirmé', 'Merci pour votre achat: ' || v_prod.title, '/wallet');

  RETURN jsonb_build_object('ok', true, 'order_id', v_order_id, 'balance', v_buyer_bal);
END; $$;

-- ============ REALTIME ============
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.wallets;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.wallet_transactions;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.account_validations;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.notifications REPLICA IDENTITY FULL;
ALTER TABLE public.wallets REPLICA IDENTITY FULL;
