-- Étape 2 et 3 : validation des boutiques (4 états) et règles de sécurité au niveau de la base.
-- Migration idempotente : elle peut être rejouée sans erreur.

-- 1) Colonnes manquantes sur public.boutiques
ALTER TABLE public.boutiques ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending';
ALTER TABLE public.boutiques ADD COLUMN IF NOT EXISTS rejection_reason text;
ALTER TABLE public.boutiques ADD COLUMN IF NOT EXISTS submitted_at timestamptz;
ALTER TABLE public.boutiques ADD COLUMN IF NOT EXISTS category text;
ALTER TABLE public.boutiques ADD COLUMN IF NOT EXISTS district text;
ALTER TABLE public.boutiques ADD COLUMN IF NOT EXISTS hours text;
ALTER TABLE public.boutiques ADD COLUMN IF NOT EXISTS delivery_info text;
ALTER TABLE public.boutiques ADD COLUMN IF NOT EXISTS payment_methods text[];
ALTER TABLE public.boutiques ADD COLUMN IF NOT EXISTS return_policy text;
ALTER TABLE public.boutiques ADD COLUMN IF NOT EXISTS banner_url text;

-- Contrainte : statut limité aux 4 états officiels
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'boutiques_status_check') THEN
    ALTER TABLE public.boutiques
      ADD CONSTRAINT boutiques_status_check
      CHECK (status IN ('pending', 'approved', 'rejected', 'suspended'));
  END IF;
END $$;

-- Compatibilité : les boutiques de vitrine déjà publiées (sans propriétaire) restent visibles.
UPDATE public.boutiques SET status = 'approved'
 WHERE active = true AND status = 'pending' AND owner_id IS NULL;

-- 2) RPC : créer/récupérer la boutique du vendeur connecté
CREATE OR REPLACE FUNCTION public.ensure_my_boutique()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_id uuid;
  v_name text;
  v_base text;
  v_slug text;
  i int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Non authentifié'; END IF;

  SELECT id INTO v_id FROM public.boutiques WHERE owner_id = auth.uid() LIMIT 1;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;

  SELECT COALESCE(NULLIF(trim(full_name), ''), '') INTO v_name FROM public.profiles WHERE id = auth.uid();
  IF v_name IS NULL OR v_name = '' THEN v_name := 'Ma boutique'; END IF;

  v_base := lower(regexp_replace(regexp_replace(v_name, '[^a-zA-Z0-9]+', '-', 'g'), '^-+|-+$', '', 'g'));
  IF v_base IS NULL OR length(v_base) = 0 THEN v_base := 'boutique'; END IF;
  v_slug := v_base;
  i := 0;
  WHILE EXISTS (SELECT 1 FROM public.boutiques WHERE slug = v_slug) LOOP
    i := i + 1;
    v_slug := v_base || '-' || i;
  END LOOP;

  INSERT INTO public.boutiques (slug, name, description, owner_id, active, status, sort_order)
  VALUES (v_slug, v_name, NULL, auth.uid(), true, 'pending', 999)
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

-- 3) RPC : sauvegarde du brouillon, champs filtrés au niveau de la base.
--    Toute modification d'une boutique approuvée la fait repasser « en attente ».
CREATE OR REPLACE FUNCTION public.save_my_shop_draft(_data jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_shop record;
  v_update jsonb := '{}'::jsonb;
  v_text text;
  v_arr text[];
  v_new_status text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Non authentifié'; END IF;

  SELECT * INTO v_shop FROM public.boutiques WHERE owner_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Boutique introuvable'; END IF;

  IF _data ? 'name' THEN
    v_text := trim(COALESCE(_data->>'name', ''));
    IF v_text = '' OR length(v_text) < 2 OR length(v_text) > 100 THEN
      RAISE EXCEPTION 'Le nom doit contenir entre 2 et 100 caractères';
    END IF;
    v_update := v_update || jsonb_build_object('name', v_text);
  END IF;

  IF _data ? 'description' THEN
    v_text := _data->>'description';
    IF v_text IS NOT NULL AND length(v_text) > 1000 THEN RAISE EXCEPTION 'La description est limitée à 1000 caractères'; END IF;
    v_update := v_update || jsonb_build_object('description', NULLIF(v_text, ''));
  END IF;

  IF _data ? 'category' THEN
    v_text := _data->>'category';
    IF v_text IS NOT NULL AND length(v_text) > 80 THEN RAISE EXCEPTION 'Catégorie trop longue'; END IF;
    v_update := v_update || jsonb_build_object('category', NULLIF(v_text, ''));
  END IF;

  IF _data ? 'city' THEN
    v_text := _data->>'city';
    IF v_text IS NOT NULL AND length(v_text) > 100 THEN RAISE EXCEPTION 'Ville trop longue'; END IF;
    v_update := v_update || jsonb_build_object('city', NULLIF(v_text, ''));
  END IF;

  IF _data ? 'district' THEN
    v_text := _data->>'district';
    IF v_text IS NOT NULL AND length(v_text) > 120 THEN RAISE EXCEPTION 'Quartier trop long'; END IF;
    v_update := v_update || jsonb_build_object('district', NULLIF(v_text, ''));
  END IF;

  IF _data ? 'whatsapp' THEN
    v_text := regexp_replace(COALESCE(_data->>'whatsapp', ''), '[^0-9]', '', 'g');
    IF v_text LIKE '00%' THEN v_text := substr(v_text, 3); END IF;
    IF v_text IS NULL OR v_text = '' THEN
      v_update := v_update || jsonb_build_object('whatsapp', NULL);
    ELSIF length(v_text) = 8 AND v_text ~ '^[1-9][0-9]{7}$' THEN
      v_update := v_update || jsonb_build_object('whatsapp', '227' || v_text);
    ELSIF v_text !~ '^[1-9][0-9]{7,14}$' THEN
      RAISE EXCEPTION 'Numéro WhatsApp invalide (8 chiffres ou format international)';
    ELSE
      v_update := v_update || jsonb_build_object('whatsapp', v_text);
    END IF;
  END IF;

  IF _data ? 'hours' THEN
    v_text := _data->>'hours';
    IF v_text IS NOT NULL AND length(v_text) > 200 THEN RAISE EXCEPTION 'Horaires limités à 200 caractères'; END IF;
    v_update := v_update || jsonb_build_object('hours', NULLIF(v_text, ''));
  END IF;

  IF _data ? 'delivery_info' THEN
    v_text := _data->>'delivery_info';
    IF v_text IS NOT NULL AND length(v_text) > 600 THEN RAISE EXCEPTION 'Livraison limitée à 600 caractères'; END IF;
    v_update := v_update || jsonb_build_object('delivery_info', NULLIF(v_text, ''));
  END IF;

  IF _data ? 'return_policy' THEN
    v_text := _data->>'return_policy';
    IF v_text IS NOT NULL AND length(v_text) > 600 THEN RAISE EXCEPTION 'Retours limités à 600 caractères'; END IF;
    v_update := v_update || jsonb_build_object('return_policy', NULLIF(v_text, ''));
  END IF;

  IF _data ? 'payment_methods' THEN
    IF jsonb_typeof(_data->'payment_methods') = 'null' OR _data->>'payment_methods' = '' THEN
      v_update := v_update || jsonb_build_object('payment_methods', NULL);
    ELSE
      IF jsonb_typeof(_data->'payment_methods') <> 'array' THEN RAISE EXCEPTION 'Formats de paiement invalides'; END IF;
      IF jsonb_array_length(_data->'payment_methods') > 8 THEN RAISE EXCEPTION 'Huit formats de paiement maximum'; END IF;
      PERFORM 1 FROM jsonb_array_elements_text(_data->'payment_methods') AS t
                WHERE length(trim(t)) < 1 OR length(trim(t)) > 40;
      IF FOUND THEN RAISE EXCEPTION 'Format de paiement invalide'; END IF;
      SELECT array_agg(trim(t)) INTO v_arr FROM jsonb_array_elements_text(_data->'payment_methods') AS t;
      v_update := v_update || jsonb_build_object('payment_methods', v_arr);
    END IF;
  END IF;

  FOREACH v_text IN ARRAY ARRAY['logo_url', 'banner_url'] LOOP
    IF _data ? v_text THEN
      IF _data->>v_text IS NOT NULL AND _data->>v_text <> '' THEN
        IF length(_data->>v_text) > 2000 THEN RAISE EXCEPTION 'Adresse d''image trop longue'; END IF;
        IF _data->>v_text !~ '^https://' THEN RAISE EXCEPTION 'Les images doivent utiliser une adresse HTTPS'; END IF;
        v_update := v_update || jsonb_build_object(v_text, _data->>v_text);
      ELSE
        v_update := v_update || jsonb_build_object(v_text, NULL);
      END IF;
    END IF;
  END LOOP;

  IF v_update = '{}'::jsonb THEN
    RETURN jsonb_build_object('ok', true, 'status', v_shop.status);
  END IF;

  -- Une boutique approuvée qui est modifiée repasse en attente de validation.
  IF v_shop.status = 'approved' AND (
       (v_update ? 'name' AND v_update->>'name' IS DISTINCT FROM v_shop.name)
    OR (v_update ? 'description' AND v_update->>'description' IS DISTINCT FROM v_shop.description)
    OR (v_update ? 'category' AND v_update->>'category' IS DISTINCT FROM v_shop.category)
    OR (v_update ? 'city' AND v_update->>'city' IS DISTINCT FROM v_shop.city)
    OR (v_update ? 'district' AND v_update->>'district' IS DISTINCT FROM v_shop.district)
    OR (v_update ? 'whatsapp' AND v_update->>'whatsapp' IS DISTINCT FROM v_shop.whatsapp)
    OR (v_update ? 'hours' AND v_update->>'hours' IS DISTINCT FROM v_shop.hours)
    OR (v_update ? 'delivery_info' AND v_update->>'delivery_info' IS DISTINCT FROM v_shop.delivery_info)
    OR (v_update ? 'return_policy' AND v_update->>'return_policy' IS DISTINCT FROM v_shop.return_policy)
    OR (v_update ? 'payment_methods' AND v_update->'payment_methods'::text IS DISTINCT FROM to_jsonb(v_shop.payment_methods)::text)
    OR (v_update ? 'logo_url' AND v_update->>'logo_url' IS DISTINCT FROM v_shop.logo_url)
    OR (v_update ? 'banner_url' AND v_update->>'banner_url' IS DISTINCT FROM v_shop.banner_url)
  ) THEN
    v_update := v_update || jsonb_build_object('status', 'pending', 'submitted_at', NULL);
  END IF;

  UPDATE public.boutiques
     SET name            = CASE WHEN v_update ? 'name' THEN v_update->>'name' ELSE name END,
         description     = CASE WHEN v_update ? 'description' THEN NULLIF(v_update->>'description', '') ELSE description END,
         category        = CASE WHEN v_update ? 'category' THEN NULLIF(v_update->>'category', '') ELSE category END,
         city            = CASE WHEN v_update ? 'city' THEN NULLIF(v_update->>'city', '') ELSE city END,
         district        = CASE WHEN v_update ? 'district' THEN NULLIF(v_update->>'district', '') ELSE district END,
         whatsapp        = CASE WHEN v_update ? 'whatsapp' THEN v_update->>'whatsapp' ELSE whatsapp END,
         hours           = CASE WHEN v_update ? 'hours' THEN NULLIF(v_update->>'hours', '') ELSE hours END,
         delivery_info   = CASE WHEN v_update ? 'delivery_info' THEN NULLIF(v_update->>'delivery_info', '') ELSE delivery_info END,
         return_policy   = CASE WHEN v_update ? 'return_policy' THEN NULLIF(v_update->>'return_policy', '') ELSE return_policy END,
         payment_methods = CASE WHEN v_update ? 'payment_methods' THEN (SELECT array_agg(t) FROM jsonb_array_elements_text(COALESCE(v_update->'payment_methods', '[]'::jsonb)) AS t) ELSE payment_methods END,
         logo_url        = CASE WHEN v_update ? 'logo_url' THEN v_update->>'logo_url' ELSE logo_url END,
         banner_url      = CASE WHEN v_update ? 'banner_url' THEN v_update->>'banner_url' ELSE banner_url END,
         status          = CASE WHEN v_update ? 'status' THEN v_update->>'status' ELSE status END,
         submitted_at    = CASE WHEN v_update ? 'submitted_at' THEN NULL ELSE submitted_at END
   WHERE id = v_shop.id
   RETURNING status INTO v_new_status;

  RETURN jsonb_build_object('ok', true, 'status', v_new_status);
END $$;

-- 4) RPC : envoyer la boutique en validation
CREATE OR REPLACE FUNCTION public.submit_my_shop_for_validation()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_shop record;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Non authentifié'; END IF;

  SELECT * INTO v_shop FROM public.boutiques WHERE owner_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Boutique introuvable'; END IF;
  IF v_shop.status = 'suspended' THEN RAISE EXCEPTION 'Boutique suspendue : contactez le support ADS'; END IF;
  IF v_shop.name IS NULL OR length(trim(v_shop.name)) < 2 THEN RAISE EXCEPTION 'Renseignez le nom de la boutique'; END IF;
  IF v_shop.description IS NULL OR length(trim(v_shop.description)) < 10 THEN
    RAISE EXCEPTION 'Ajoutez une description d''au moins 10 caractères avant l''envoi';
  END IF;

  UPDATE public.boutiques
     SET status = 'pending', submitted_at = now(), rejection_reason = NULL
   WHERE id = v_shop.id;
  RETURN jsonb_build_object('ok', true, 'status', 'pending');
END $$;

-- 5) RPC : décision de l'administrateur (motif obligatoire pour refus et suspension)
CREATE OR REPLACE FUNCTION public.decide_shop_validation(_shop_id uuid, _decision text, _reason text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_shop record;
  v_status text;
  v_title text;
  v_body text;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'Forbidden'; END IF;
  IF _decision NOT IN ('approve', 'reject', 'suspend', 'reinstate') THEN RAISE EXCEPTION 'Décision invalide'; END IF;
  IF _decision IN ('reject', 'suspend') AND (_reason IS NULL OR length(trim(_reason)) < 3) THEN
    RAISE EXCEPTION 'Motif obligatoire pour un refus ou une suspension';
  END IF;

  SELECT * INTO v_shop FROM public.boutiques WHERE id = _shop_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Boutique introuvable'; END IF;

  v_status := CASE _decision
    WHEN 'approve' THEN 'approved'
    WHEN 'reject' THEN 'rejected'
    WHEN 'suspend' THEN 'suspended'
    ELSE 'pending'
  END;

  UPDATE public.boutiques
     SET status = v_status,
         rejection_reason = CASE WHEN _decision IN ('reject', 'suspend') THEN trim(_reason) ELSE NULL END,
         submitted_at = CASE WHEN _decision = 'reinstate' THEN now() ELSE submitted_at END
   WHERE id = v_shop.id;

  v_title := CASE _decision
    WHEN 'approve' THEN 'Boutique approuvée'
    WHEN 'reject' THEN 'Boutique refusée'
    WHEN 'suspend' THEN 'Boutique suspendue'
    ELSE 'Boutique à revalider'
  END;
  v_body := CASE _decision
    WHEN 'approve' THEN 'Votre boutique est vérifiée et publiée sur ADS Niger.'
    WHEN 'reject' THEN 'Motif : ' || trim(_reason)
    WHEN 'suspend' THEN 'Motif : ' || trim(_reason)
    ELSE 'Votre boutique a été réactivée. Elle repasse en validation avant publication.'
  END;

  IF v_shop.owner_id IS NOT NULL THEN
    PERFORM public.notify_user(v_shop.owner_id, 'account', v_title, v_body, '/ma-boutique');
  END IF;

  INSERT INTO public.admin_audit_log (admin_id, action, target_id, payload)
  VALUES (auth.uid(), 'shop_' || _decision, _shop_id, jsonb_build_object('reason', trim(_reason), 'name', v_shop.name));

  RETURN jsonb_build_object('ok', true, 'status', v_status);
END $$;

-- 6) Droits d'exécution
REVOKE EXECUTE ON FUNCTION public.ensure_my_boutique() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.save_my_shop_draft(jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.submit_my_shop_for_validation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.decide_shop_validation(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_my_boutique() TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_my_shop_draft(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_my_shop_for_validation() TO authenticated;
GRANT EXECUTE ON FUNCTION public.decide_shop_validation(uuid, text, text) TO authenticated;

-- 7) RLS : seules les boutiques approuvées sont publiques ;
--    le vendeur lit sa boutique, les administrateurs gardent l'accès complet,
--    et aucune écriture directe n'est possible pour un vendeur (tout passe par les RPC).
DROP POLICY IF EXISTS "Boutiques publiques" ON public.boutiques;
CREATE POLICY "Boutiques publiques approuvées" ON public.boutiques
  FOR SELECT
  USING (
    (active = true AND status = 'approved')
    OR owner_id = auth.uid()
    OR public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Admins gèrent les boutiques" ON public.boutiques;
CREATE POLICY "Admins gèrent les boutiques" ON public.boutiques
  FOR ALL
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));
