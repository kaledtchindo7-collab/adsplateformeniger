CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_ref_code TEXT := NEW.raw_user_meta_data ->> 'referral_code';
  v_referrer UUID;
BEGIN
  IF v_ref_code IS NOT NULL THEN
    SELECT id INTO v_referrer FROM public.profiles WHERE referral_code = upper(v_ref_code) LIMIT 1;
  END IF;
  INSERT INTO public.profiles (id, full_name, phone, country, status, referred_by)
  VALUES (NEW.id, NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'phone',
          NEW.raw_user_meta_data ->> 'country', 'pending'::public.account_status, v_referrer);
  INSERT INTO public.account_validations (user_id, status) VALUES (NEW.id, 'pending'::public.account_status);
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user');
  INSERT INTO public.wallets (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  INSERT INTO public.user_stats (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  IF v_referrer IS NOT NULL THEN
    INSERT INTO public.referrals (referrer_id, referred_id, code_used) VALUES (v_referrer, NEW.id, v_ref_code);
  END IF;
  RETURN NEW;
END;
$function$;

-- Products: hide file_url from clients
REVOKE SELECT ON public.products FROM anon, authenticated;
GRANT SELECT (id, boutique_id, seller_id, title, slug, description, price, currency, image_url, category, status,
  delegated_commission_pct, sales_count, featured, rejection_reason, created_at, updated_at, images)
  ON public.products TO anon, authenticated;

-- Formations: only creator/admin read the raw row; catalog via safe view
DROP POLICY IF EXISTS "Formations visibles par tous les authentifies" ON public.formations;
CREATE OR REPLACE VIEW public.formations_publiques AS
  SELECT id, creator_id, titre, description, description_courte, cover_url, prix, prix_promo, countdown_end,
         niveau, categorie, langue, duree_estimee, type_fichier, gratuite, vues, ventes, statut, reference, created_at
  FROM public.formations WHERE statut = 'active';
GRANT SELECT ON public.formations_publiques TO authenticated;

-- Cours: media only for creator/admin or free formations
DROP POLICY IF EXISTS "Cours visibles par tous les authentifies" ON public.cours;
CREATE POLICY "Cours visibles si gratuits" ON public.cours FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.formations f WHERE f.id = cours.formation_id AND f.statut = 'active' AND f.gratuite));