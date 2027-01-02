-- ============================================================================
-- ADS Niger — Panier intelligent : stock produits + validation serveur
-- Migration idempotente.
-- Contenu :
--   1. products.stock_qty (NULL = illimité, ex. numérique sans limite)
--   2. Vue products_publics : expose stock_qty, toujours sans file_url
--   3. checkout_cart : commande panier atomique côté serveur
--      (prix recalculés depuis products, stock vérifié et décrémenté,
--       commission 20 %, frais de livraison 1 seule fois par vendeur physique,
--       auto-achat impossible, solde vérifié avant tout crédit vendeur)
--   4. record_sale / complete_product_payment : décrémentent le stock protégé
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Stock optionnel (CHECK >= 0). NULL = illimité.
-- ---------------------------------------------------------------------------
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS stock_qty integer NULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'products_stock_qty_check'
  ) THEN
    ALTER TABLE public.products ADD CONSTRAINT products_stock_qty_check CHECK (stock_qty >= 0);
  END IF;
END $$;
COMMENT ON COLUMN public.products.stock_qty IS 'Stock disponible. NULL = illimité (produit numérique sans limite de copies). 0 = rupture.';

-- ---------------------------------------------------------------------------
-- 2. Vue publique : stock_qty exposé, jamais file_url ni données privées.
--    Uniquement les produits actifs.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.products_publics AS
SELECT id, boutique_id, seller_id, title, slug, description, price, currency, image_url, category, status,
  delegated_commission_pct, sales_count, featured, rejection_reason, created_at, updated_at, images, views_count, product_type, stock_qty
FROM public.products WHERE status = 'active'::product_status;
GRANT SELECT ON public.products_publics TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Commande panier : tout est recalculé et vérifié côté serveur.
--    Le client ne transmet QUE product_id + quantity : jamais de prix, de
--    vendeur ni de frais — ils sont toujours recalculés depuis public.products.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.checkout_cart(_items jsonb, _delivery jsonb DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
  v_buyer uuid := auth.uid();
  v_item jsonb;
  v_pid uuid;
  v_qty integer;
  v_prod public.products;
  v_city text;
  v_needs_delivery boolean;
  v_zone_fee numeric;
  v_fee numeric;
  v_billed_sellers uuid[] := ARRAY[]::uuid[];
  v_amount numeric;
  v_platform numeric;
  v_seller_share numeric;
  v_total numeric := 0;
  v_buyer_bal numeric;
  v_order_id uuid;
  v_orders uuid[] := ARRAY[]::uuid[];
BEGIN
  IF v_buyer IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF _items IS NULL OR jsonb_typeof(_items) <> 'array'
     OR jsonb_array_length(_items) = 0 OR jsonb_array_length(_items) > 50 THEN
    RAISE EXCEPTION 'Panier invalide';
  END IF;

  -- Livraison obligatoire dès qu'au moins un produit physique est commandé.
  SELECT bool_or(p.product_type = 'physical') INTO v_needs_delivery
  FROM jsonb_array_elements(_items) it
  JOIN public.products p ON p.id = (it->>'product_id')::uuid
  WHERE p.status = 'active';

  IF v_needs_delivery THEN
    IF _delivery IS NULL
       OR coalesce(_delivery->>'city', '') = ''
       OR coalesce(_delivery->>'address', '') = ''
       OR coalesce(_delivery->>'phone', '') = '' THEN
      RAISE EXCEPTION 'Détails de livraison requis';
    END IF;
  END IF;

  v_city := coalesce(_delivery->>'city', '');
  v_zone_fee := public.delivery_fee_for(v_city);

  -- Chaque ligne : verrou produit, contrôle vendeur/stock, décrément atomique.
  FOR v_item IN SELECT * FROM jsonb_array_elements(_items) LOOP
    v_pid := (v_item->>'product_id')::uuid;
    v_qty := coalesce((v_item->>'quantity')::int, 0);
    IF v_pid IS NULL OR v_qty IS NULL OR v_qty < 1 OR v_qty > 99 THEN
      RAISE EXCEPTION 'Panier invalide';
    END IF;

    SELECT * INTO v_prod FROM public.products
    WHERE id = v_pid AND status = 'active'
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produit indisponible : %', v_pid;
    END IF;

    -- Pas d'auto-achat (et donc pas d'auto-commission).
    IF v_prod.seller_id = v_buyer THEN
      RAISE EXCEPTION 'Impossible d''acheter votre propre produit';
    END IF;

    -- Stock : NULL = illimité ; sinon décrément atomique protégé contre la course.
    IF v_prod.stock_qty IS NOT NULL THEN
      UPDATE public.products SET stock_qty = stock_qty - v_qty
      WHERE id = v_pid AND stock_qty >= v_qty;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Stock insuffisant pour « % »', v_prod.title;
      END IF;
    END IF;

    -- Montants TOUJOURS recalculés côté serveur (le panier client n'est pas
    -- une source de confiance : prix × quantité, commission ADS 20 %).
    v_amount := round(v_prod.price * v_qty, 2);
    v_platform := round(v_amount * 20 / 100, 2);

    -- Frais de livraison : facturés UNE seule fois par vendeur, uniquement
    -- pour les produits physiques. 0 FCFA pour les produits numériques.
    v_fee := 0;
    IF v_prod.product_type = 'physical'
       AND NOT (v_prod.seller_id = ANY (v_billed_sellers)) THEN
      v_fee := v_zone_fee;
      v_billed_sellers := array_append(v_billed_sellers, v_prod.seller_id);
    END IF;

    v_seller_share := v_amount - v_platform + v_fee;
    v_total := v_total + v_amount + v_fee;

    INSERT INTO public.orders (
      buyer_id, seller_id, product_id, amount, seller_share,
      reseller_share, platform_share, status, delivery_fee, delivery
    )
    VALUES (
      v_buyer, v_prod.seller_id, v_pid, v_amount + v_fee, v_seller_share,
      0, v_platform, 'paid', v_fee,
      CASE WHEN v_prod.product_type = 'physical' THEN _delivery ELSE NULL END
    )
    RETURNING id INTO v_order_id;
    v_orders := array_append(v_orders, v_order_id);

    -- Crédit vendeur (80 % + frais de livraison).
    INSERT INTO public.wallets (user_id) VALUES (v_prod.seller_id) ON CONFLICT (user_id) DO NOTHING;
    UPDATE public.wallets
    SET balance = balance + v_seller_share, total_earned = total_earned + v_seller_share
    WHERE user_id = v_prod.seller_id;
    INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description, related_id)
    SELECT v_prod.seller_id, 'sale', 'completed', v_seller_share, balance,
           'Vente: ' || v_prod.title || ' ×' || v_qty, v_order_id
    FROM public.wallets WHERE user_id = v_prod.seller_id;

    UPDATE public.products SET sales_count = sales_count + v_qty WHERE id = v_pid;
    UPDATE public.user_stats
    SET total_sales = total_sales + v_qty, total_earned = total_earned + v_seller_share,
        xp = xp + 10, updated_at = now()
    WHERE user_id = v_prod.seller_id;

    PERFORM public.notify_user(
      v_prod.seller_id, 'sale', 'Nouvelle vente !',
      'Vous avez vendu : ' || v_prod.title || ' ×' || v_qty || ' (+' || v_seller_share || ' FCFA)' ||
      CASE WHEN v_fee > 0 THEN ' — à livrer à ' || v_city ELSE '' END,
      '/commandes-vendeur'
    );
  END LOOP;

  -- Débit du solde acheteur en une seule écriture, après vérification :
  -- toute erreur ci-dessus (stock, solde…) annule l'ensemble de la commande.
  UPDATE public.wallets SET balance = balance - v_total
  WHERE user_id = v_buyer AND balance >= v_total
  RETURNING balance INTO v_buyer_bal;
  IF v_buyer_bal IS NULL THEN
    RAISE EXCEPTION 'Solde insuffisant';
  END IF;

  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description, related_id)
  VALUES (
    v_buyer, 'purchase', 'completed', -v_total, v_buyer_bal,
    'Commande panier (' || jsonb_array_length(_items) || ' article(s))', v_orders[1]
  );

  PERFORM public.notify_user(
    v_buyer, 'purchase', 'Commande confirmée',
    'Votre commande de ' || jsonb_array_length(_items) || ' article(s) est confirmée', '/suivi'
  );

  RETURN jsonb_build_object('ok', true, 'orders', to_jsonb(v_orders), 'balance', v_buyer_bal, 'total', v_total);
END;
$function$;

REVOKE ALL ON FUNCTION public.checkout_cart(jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.checkout_cart(jsonb, jsonb) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4a. record_sale : refuse la vente en rupture de stock (achat au solde,
--     atomique et synchrone). Sinon NULL = illimité.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_sale(
  _product_id uuid,
  _reseller_id uuid DEFAULT NULL,
  _delivery jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
  v_buyer uuid := auth.uid();
  v_prod public.products;
  v_reseller_id uuid := _reseller_id;
  v_reseller_pct numeric := 0;
  v_amount numeric;
  v_fee numeric := 0;
  v_total numeric;
  v_seller_share numeric;
  v_reseller_share numeric := 0;
  v_platform_share numeric;
  v_order_id uuid;
  v_buyer_bal numeric;
BEGIN
  IF v_buyer IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_prod
  FROM public.products
  WHERE id = _product_id AND status = 'active'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produit indisponible';
  END IF;

  IF v_prod.seller_id = v_buyer THEN
    RAISE EXCEPTION 'Impossible d''acheter votre propre produit';
  END IF;

  IF v_reseller_id IS NOT NULL AND v_reseller_id = v_buyer THEN
    RAISE EXCEPTION 'Vous ne pouvez pas toucher la commission de votre propre achat';
  END IF;

  IF v_reseller_id = v_prod.seller_id THEN
    v_reseller_id := NULL;
  END IF;

  IF v_prod.product_type = 'physical' THEN
    IF _delivery IS NULL
       OR coalesce(_delivery->>'city', '') = ''
       OR coalesce(_delivery->>'address', '') = ''
       OR coalesce(_delivery->>'phone', '') = '' THEN
      RAISE EXCEPTION 'Détails de livraison requis';
    END IF;
    v_fee := public.delivery_fee_for(_delivery->>'city');
  END IF;

  -- Stock : décrément atomique protégé, NULL = illimité.
  IF v_prod.stock_qty IS NOT NULL THEN
    UPDATE public.products SET stock_qty = stock_qty - 1
    WHERE id = _product_id AND stock_qty >= 1;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Rupture de stock pour « % »', v_prod.title;
    END IF;
  END IF;

  v_amount := v_prod.price;
  v_total := v_amount + v_fee;

  IF v_reseller_id IS NOT NULL THEN
    v_reseller_pct := v_prod.delegated_commission_pct;
    v_reseller_share := round(v_amount * v_reseller_pct / 100, 2);
  END IF;

  v_platform_share := round(v_amount * 20 / 100, 2);
  v_seller_share := v_amount - v_reseller_share - v_platform_share + v_fee;

  UPDATE public.wallets
  SET balance = balance - v_total
  WHERE user_id = v_buyer AND balance >= v_total
  RETURNING balance INTO v_buyer_bal;

  IF v_buyer_bal IS NULL THEN
    RAISE EXCEPTION 'Solde insuffisant';
  END IF;

  INSERT INTO public.orders (
    buyer_id, seller_id, product_id, reseller_id, amount, seller_share,
    reseller_share, platform_share, status, delivery_fee, delivery
  )
  VALUES (
    v_buyer, v_prod.seller_id, _product_id, v_reseller_id, v_total,
    v_seller_share, v_reseller_share, v_platform_share, 'paid', v_fee,
    CASE WHEN v_prod.product_type = 'physical' THEN _delivery ELSE NULL END
  )
  RETURNING id INTO v_order_id;

  INSERT INTO public.wallet_transactions (
    user_id, type, status, amount, balance_after, description, related_id
  )
  VALUES (
    v_buyer, 'purchase', 'completed', -v_total, v_buyer_bal,
    'Achat: ' || v_prod.title, v_order_id
  );

  INSERT INTO public.wallets (user_id)
  VALUES (v_prod.seller_id)
  ON CONFLICT (user_id) DO NOTHING;

  UPDATE public.wallets
  SET balance = balance + v_seller_share,
      total_earned = total_earned + v_seller_share
  WHERE user_id = v_prod.seller_id;

  INSERT INTO public.wallet_transactions (
    user_id, type, status, amount, balance_after, description, related_id
  )
  SELECT v_prod.seller_id, 'sale', 'completed', v_seller_share, balance,
         'Vente: ' || v_prod.title, v_order_id
  FROM public.wallets
  WHERE user_id = v_prod.seller_id;

  IF v_reseller_share > 0 AND v_reseller_id IS NOT NULL THEN
    INSERT INTO public.wallets (user_id)
    VALUES (v_reseller_id)
    ON CONFLICT (user_id) DO NOTHING;

    UPDATE public.wallets
    SET balance = balance + v_reseller_share,
        total_earned = total_earned + v_reseller_share
    WHERE user_id = v_reseller_id;

    INSERT INTO public.wallet_transactions (
      user_id, type, status, amount, balance_after, description, related_id
    )
    SELECT v_reseller_id, 'commission', 'completed', v_reseller_share, balance,
           'Commission vente déléguée', v_order_id
    FROM public.wallets
    WHERE user_id = v_reseller_id;

    PERFORM public.notify_user(
      v_reseller_id, 'commission', 'Commission reçue',
      'Vous avez gagné ' || v_reseller_share || ' FCFA', '/wallet'
    );
  END IF;

  UPDATE public.products
  SET sales_count = sales_count + 1
  WHERE id = _product_id;

  UPDATE public.user_stats
  SET total_sales = total_sales + 1,
      total_earned = total_earned + v_seller_share,
      xp = xp + 10,
      updated_at = now()
  WHERE user_id = v_prod.seller_id;

  PERFORM public.notify_user(
    v_prod.seller_id, 'sale', 'Nouvelle vente !',
    'Vous avez vendu: ' || v_prod.title || ' (+' || v_seller_share || ' FCFA)' ||
    CASE WHEN v_fee > 0 THEN ' — à livrer à ' || (_delivery->>'city') ELSE '' END,
    '/commandes-vendeur'
  );

  PERFORM public.notify_user(
    v_buyer, 'purchase', 'Achat confirmé',
    'Merci pour votre achat: ' || v_prod.title, '/wallet'
  );

  RETURN jsonb_build_object('ok', true, 'order_id', v_order_id, 'balance', v_buyer_bal);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.record_sale(uuid, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_sale(uuid, uuid, jsonb) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4b. complete_product_payment (paiement SasPay produit) : le stock a été
--     vérifié au démarrage du paiement ; le décrément reste protégé ici car
--     l'argent a déjà été encaissé — on ne descend jamais sous 0.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.complete_product_payment(_id uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public'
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
  UPDATE public.products SET sales_count = sales_count + 1, stock_qty = CASE WHEN stock_qty IS NULL THEN NULL ELSE GREATEST(stock_qty - 1, 0) END WHERE id = v.product_id;
  UPDATE public.product_payments SET status = 'SUCCESS', paid_at = now(), order_id = v_order WHERE id = _id;
  PERFORM public.notify_user(v_prod.seller_id, 'sale', 'Nouvelle vente !',
    'Vous avez vendu: ' || v_prod.title || ' (+' || v_seller || ' FCFA)' || CASE WHEN v.delivery IS NOT NULL THEN ' — à livrer à ' || (v.delivery->>'city') ELSE '' END, '/commandes-vendeur');
  RETURN jsonb_build_object('ok', true);
END $function$;
