ALTER TABLE public.products ADD COLUMN IF NOT EXISTS product_type text NOT NULL DEFAULT 'digital' CHECK (product_type IN ('digital','physical'));
ALTER TABLE public.product_payments ADD COLUMN IF NOT EXISTS delivery_fee numeric NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS delivery jsonb;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_fee numeric NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS delivery jsonb;

CREATE OR REPLACE VIEW public.products_publics AS
SELECT id, boutique_id, seller_id, title, slug, description, price, currency, image_url, category, status,
  delegated_commission_pct, sales_count, featured, rejection_reason, created_at, updated_at, images, views_count, product_type
FROM public.products WHERE status = 'active'::product_status;

CREATE OR REPLACE FUNCTION public.delivery_fee_for(_city text) RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN lower(trim(coalesce(_city,''))) = 'niamey' THEN 1000::numeric ELSE 2500::numeric END $$;

DROP FUNCTION IF EXISTS public.record_sale(uuid, uuid);
CREATE OR REPLACE FUNCTION public.record_sale(_product_id uuid, _reseller_id uuid DEFAULT NULL, _delivery jsonb DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_buyer UUID := auth.uid(); v_prod public.products; v_reseller_pct NUMERIC := 0;
  v_amount NUMERIC; v_fee NUMERIC := 0; v_total NUMERIC; v_seller_share NUMERIC; v_reseller_share NUMERIC := 0;
  v_platform_share NUMERIC; v_order_id UUID; v_buyer_bal NUMERIC;
BEGIN
  IF v_buyer IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO v_prod FROM public.products WHERE id=_product_id AND status='active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Produit indisponible'; END IF;
  IF v_prod.seller_id = v_buyer THEN RAISE EXCEPTION 'Impossible d''acheter votre propre produit'; END IF;
  IF v_prod.product_type = 'physical' THEN
    IF _delivery IS NULL OR coalesce(_delivery->>'city','') = '' OR coalesce(_delivery->>'address','') = '' OR coalesce(_delivery->>'phone','') = '' THEN
      RAISE EXCEPTION 'Détails de livraison requis';
    END IF;
    v_fee := public.delivery_fee_for(_delivery->>'city');
  END IF;
  v_amount := v_prod.price; v_total := v_amount + v_fee;
  IF _reseller_id IS NOT NULL AND _reseller_id <> v_prod.seller_id THEN
    v_reseller_pct := v_prod.delegated_commission_pct;
    v_reseller_share := round(v_amount * v_reseller_pct / 100, 2);
  END IF;
  v_platform_share := round(v_amount * 20 / 100, 2);
  v_seller_share := v_amount - v_reseller_share - v_platform_share + v_fee;

  UPDATE public.wallets SET balance = balance - v_total WHERE user_id = v_buyer AND balance >= v_total RETURNING balance INTO v_buyer_bal;
  IF v_buyer_bal IS NULL THEN RAISE EXCEPTION 'Solde insuffisant'; END IF;

  INSERT INTO public.orders (buyer_id, seller_id, product_id, reseller_id, amount, seller_share, reseller_share, platform_share, status, delivery_fee, delivery)
  VALUES (v_buyer, v_prod.seller_id, _product_id, _reseller_id, v_total, v_seller_share, v_reseller_share, v_platform_share, 'paid', v_fee,
    CASE WHEN v_prod.product_type='physical' THEN _delivery ELSE NULL END)
  RETURNING id INTO v_order_id;

  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description, related_id)
  VALUES (v_buyer, 'purchase', 'completed', -v_total, v_buyer_bal, 'Achat: ' || v_prod.title, v_order_id);

  INSERT INTO public.wallets (user_id) VALUES (v_prod.seller_id) ON CONFLICT (user_id) DO NOTHING;
  UPDATE public.wallets SET balance = balance + v_seller_share, total_earned = total_earned + v_seller_share WHERE user_id = v_prod.seller_id;
  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description, related_id)
  SELECT v_prod.seller_id, 'sale', 'completed', v_seller_share, balance, 'Vente: ' || v_prod.title, v_order_id FROM public.wallets WHERE user_id = v_prod.seller_id;

  IF v_reseller_share > 0 THEN
    UPDATE public.wallets SET balance = balance + v_reseller_share, total_earned = total_earned + v_reseller_share WHERE user_id = _reseller_id;
    INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description, related_id)
    SELECT _reseller_id, 'commission', 'completed', v_reseller_share, balance, 'Commission vente déléguée', v_order_id FROM public.wallets WHERE user_id = _reseller_id;
    PERFORM public.notify_user(_reseller_id, 'commission', 'Commission reçue', 'Vous avez gagné ' || v_reseller_share || ' FCFA', '/wallet');
  END IF;

  UPDATE public.products SET sales_count = sales_count + 1 WHERE id = _product_id;
  UPDATE public.user_stats SET total_sales = total_sales + 1, total_earned = total_earned + v_seller_share, xp = xp + 10, updated_at = now() WHERE user_id = v_prod.seller_id;

  PERFORM public.notify_user(v_prod.seller_id, 'sale', 'Nouvelle vente !',
    'Vous avez vendu: ' || v_prod.title || ' (+' || v_seller_share || ' FCFA)' || CASE WHEN v_fee > 0 THEN ' — à livrer à ' || (_delivery->>'city') ELSE '' END, '/commandes-vendeur');
  PERFORM public.notify_user(v_buyer, 'purchase', 'Achat confirmé', 'Merci pour votre achat: ' || v_prod.title, '/wallet');
  RETURN jsonb_build_object('ok', true, 'order_id', v_order_id, 'balance', v_buyer_bal);
END; $function$;
GRANT EXECUTE ON FUNCTION public.record_sale(uuid, uuid, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.complete_product_payment(_id uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v public.product_payments; v_prod public.products; v_base numeric; v_platform numeric; v_seller numeric; v_order uuid;
BEGIN
  SELECT * INTO v FROM public.product_payments WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not found'; END IF;
  IF v.paid_at IS NOT NULL THEN RETURN jsonb_build_object('ok', true, 'already', true); END IF;
  SELECT * INTO v_prod FROM public.products WHERE id = v.product_id;
  v_base := v.amount - coalesce(v.delivery_fee,0);
  v_platform := round(v_base * 20 / 100, 2);
  v_seller := v.amount - v_platform;
  INSERT INTO public.orders (buyer_id, seller_id, product_id, amount, seller_share, reseller_share, platform_share, status, delivery_fee, delivery)
  VALUES (coalesce(v.buyer_id, v_prod.seller_id), v_prod.seller_id, v.product_id, v.amount, v_seller, 0, v_platform, 'paid', coalesce(v.delivery_fee,0),
    coalesce(v.delivery, '{}'::jsonb) || jsonb_build_object('guest_name', v.guest_name, 'payer_phone', v.phone, 'guest', v.buyer_id IS NULL))
  RETURNING id INTO v_order;
  IF v.buyer_id IS NOT NULL THEN
    PERFORM public.notify_user(v.buyer_id, 'purchase', 'Achat confirmé', 'Merci pour votre achat: ' || v_prod.title, '/store');
  END IF;
  INSERT INTO public.wallets (user_id) VALUES (v_prod.seller_id) ON CONFLICT (user_id) DO NOTHING;
  UPDATE public.wallets SET balance = balance + v_seller, total_earned = total_earned + v_seller WHERE user_id = v_prod.seller_id;
  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description, related_id)
  SELECT v_prod.seller_id, 'sale', 'completed', v_seller, balance, 'Vente Mobile Money: ' || v_prod.title, v.id FROM public.wallets WHERE user_id = v_prod.seller_id;
  UPDATE public.products SET sales_count = sales_count + 1 WHERE id = v.product_id;
  UPDATE public.product_payments SET status = 'SUCCESS', paid_at = now(), order_id = v_order WHERE id = _id;
  PERFORM public.notify_user(v_prod.seller_id, 'sale', 'Nouvelle vente !',
    'Vous avez vendu: ' || v_prod.title || ' (+' || v_seller || ' FCFA)' || CASE WHEN v.delivery IS NOT NULL THEN ' — à livrer à ' || (v.delivery->>'city') ELSE '' END, '/commandes-vendeur');
  RETURN jsonb_build_object('ok', true);
END $function$;