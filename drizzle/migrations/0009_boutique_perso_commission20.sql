CREATE OR REPLACE FUNCTION public.ensure_my_boutique()
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_id uuid; v_name text; v_slug text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT id INTO v_id FROM public.boutiques WHERE owner_id = v_uid ORDER BY created_at LIMIT 1;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  SELECT coalesce(nullif(trim(full_name), ''), 'Vendeur ADS') INTO v_name FROM public.profiles WHERE id = v_uid;
  v_name := coalesce(v_name, 'Vendeur ADS');
  v_slug := trim(both '-' from lower(regexp_replace(v_name, '[^a-zA-Z0-9]+', '-', 'g'))) || '-' || substr(replace(v_uid::text, '-', ''), 1, 6);
  INSERT INTO public.boutiques (slug, name, owner_id, active, featured, sort_order)
  VALUES (v_slug, 'Boutique ' || v_name, v_uid, true, false, 100)
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.ensure_my_boutique() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_my_boutique() TO authenticated;

DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.record_sale(uuid,uuid)'::regprocedure);
  d := replace(d, 'v_platform_pct NUMERIC := 5;', 'v_platform_pct NUMERIC := 20;');
  EXECUTE d;
  d := pg_get_functiondef('public.complete_product_payment(uuid)'::regprocedure);
  d := replace(d, 'v.amount * 5 / 100', 'v.amount * 20 / 100');
  EXECUTE d;
END $$;