-- Cours payants : lecture uniquement avec un droit vérifié côté base.
DROP POLICY IF EXISTS "Lecture des cours actifs" ON public.cours;
DROP POLICY IF EXISTS "Cours visibles si gratuits" ON public.cours;
DROP POLICY IF EXISTS "Cours selon accès vérifié" ON public.cours;
CREATE POLICY "Cours selon accès vérifié" ON public.cours
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.formations f
      WHERE f.id = cours.formation_id
        AND f.statut = 'active'
        AND (f.gratuite OR f.creator_id = (select auth.uid()))
    )
    OR (select public.is_admin((select auth.uid())))
    OR EXISTS (
      SELECT 1 FROM public.formation_orders o
      WHERE o.formation_id = cours.formation_id
        AND o.user_id = (select auth.uid())
        AND o.status = 'paid'
    )
  );

-- Un administrateur ne peut pas créditer son propre portefeuille via un dépôt déclaré.
CREATE OR REPLACE FUNCTION public.approve_payment(_payment_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_pay public.payment_requests;
  v_new_balance numeric(14,2);
  v_reviewer uuid := auth.uid();
BEGIN
  IF v_reviewer IS NULL OR NOT public.is_admin(v_reviewer) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  SELECT * INTO v_pay
  FROM public.payment_requests
  WHERE id = _payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found';
  END IF;

  IF v_pay.status <> 'pending' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_processed', 'status', v_pay.status);
  END IF;

  IF v_pay.user_id = v_reviewer THEN
    RAISE EXCEPTION 'Un administrateur ne peut pas valider sa propre demande de dépôt';
  END IF;

  UPDATE public.wallets
  SET balance = balance + v_pay.amount,
      total_earned = total_earned + v_pay.amount
  WHERE user_id = v_pay.user_id
  RETURNING balance INTO v_new_balance;

  IF v_new_balance IS NULL THEN
    INSERT INTO public.wallets (user_id, balance, total_earned)
    VALUES (v_pay.user_id, v_pay.amount, v_pay.amount)
    RETURNING balance INTO v_new_balance;
  END IF;

  INSERT INTO public.wallet_transactions (
    user_id, type, status, amount, balance_after, reference,
    description, related_id, created_by
  )
  VALUES (
    v_pay.user_id, 'deposit', 'completed', v_pay.amount, v_new_balance,
    v_pay.reference, 'Dépôt Yelen Pay approuvé', v_pay.id, v_reviewer
  );

  UPDATE public.payment_requests
  SET status = 'approved', reviewed_by = v_reviewer, reviewed_at = now()
  WHERE id = _payment_id;

  INSERT INTO public.admin_audit_log (admin_id, action, target_id, payload)
  VALUES (
    v_reviewer, 'approve_payment', _payment_id,
    jsonb_build_object('amount', v_pay.amount, 'user_id', v_pay.user_id)
  );

  RETURN jsonb_build_object('ok', true, 'balance', v_new_balance);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.approve_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_payment(uuid) TO authenticated;

-- Un administrateur ne peut pas approuver son propre retrait.
CREATE OR REPLACE FUNCTION public.approve_withdrawal(_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_wd public.withdrawal_requests;
  v_reviewer uuid := auth.uid();
BEGIN
  IF v_reviewer IS NULL OR NOT public.is_admin(v_reviewer) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  SELECT * INTO v_wd
  FROM public.withdrawal_requests
  WHERE id = _id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Not found';
  END IF;

  IF v_wd.status NOT IN ('pending', 'processing') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_processed');
  END IF;

  IF v_wd.user_id = v_reviewer THEN
    RAISE EXCEPTION 'Un administrateur ne peut pas valider sa propre demande de retrait';
  END IF;

  UPDATE public.withdrawal_requests
  SET status = 'approved', reviewed_by = v_reviewer, reviewed_at = now()
  WHERE id = _id;

  UPDATE public.wallets
  SET total_withdrawn = total_withdrawn + v_wd.amount
  WHERE user_id = v_wd.user_id;

  UPDATE public.wallet_transactions
  SET status = 'completed'
  WHERE related_id = _id AND type = 'withdrawal';

  INSERT INTO public.admin_audit_log (admin_id, action, target_id, payload)
  VALUES (
    v_reviewer, 'approve_withdrawal', _id,
    jsonb_build_object('amount', v_wd.amount)
  );

  RETURN jsonb_build_object('ok', true);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.approve_withdrawal(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_withdrawal(uuid) TO authenticated;

-- Vente avec livraison : le revendeur ne peut jamais être l'acheteur.
CREATE OR REPLACE FUNCTION public.record_sale(
  _product_id uuid,
  _reseller_id uuid DEFAULT NULL,
  _delivery jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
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