ALTER TYPE public.tx_type ADD VALUE IF NOT EXISTS 'purchase';

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS views_count integer NOT NULL DEFAULT 0;

CREATE OR REPLACE VIEW public.products_publics AS
SELECT id, boutique_id, seller_id, title, slug, description, price, currency, image_url, category, status,
       delegated_commission_pct, sales_count, featured, rejection_reason, created_at, updated_at, images, views_count
FROM public.products WHERE status = 'active';
GRANT SELECT ON public.products_publics TO anon, authenticated;

GRANT SELECT ON public.product_reviews TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_reviews TO authenticated;
GRANT ALL ON public.product_reviews TO service_role;

CREATE OR REPLACE FUNCTION public.review_verify_purchase() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.verified_purchase := EXISTS (SELECT 1 FROM public.orders o WHERE o.buyer_id = NEW.reviewer_id AND o.product_id = NEW.product_id AND o.status IN ('paid','delivered'));
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_review_verify ON public.product_reviews;
CREATE TRIGGER trg_review_verify BEFORE INSERT ON public.product_reviews FOR EACH ROW EXECUTE FUNCTION public.review_verify_purchase();

CREATE OR REPLACE FUNCTION public.increment_product_view(_id uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.products SET views_count = views_count + 1 WHERE id = _id AND status = 'active';
$$;
GRANT EXECUTE ON FUNCTION public.increment_product_view(uuid) TO anon, authenticated;

CREATE TABLE public.product_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  question text NOT NULL CHECK (char_length(question) BETWEEN 3 AND 500),
  answer text,
  answered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.product_questions TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_questions TO authenticated;
GRANT ALL ON public.product_questions TO service_role;
ALTER TABLE public.product_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Questions publiques" ON public.product_questions FOR SELECT USING (true);
CREATE POLICY "Membres posent des questions" ON public.product_questions FOR INSERT TO authenticated WITH CHECK (auth.uid() = author_id AND answer IS NULL);
CREATE POLICY "Vendeur répond" ON public.product_questions FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid()) OR EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.seller_id = auth.uid()));
CREATE POLICY "Auteur ou admin supprime" ON public.product_questions FOR DELETE TO authenticated USING (auth.uid() = author_id OR public.is_admin(auth.uid()));

CREATE TABLE public.product_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id),
  buyer_id uuid,
  guest_name text,
  phone text NOT NULL,
  amount numeric NOT NULL,
  idempotency_key uuid NOT NULL DEFAULT gen_random_uuid(),
  provider_payment_id text,
  checkout_url text,
  status text NOT NULL DEFAULT 'PENDING',
  access_token text NOT NULL DEFAULT encode(gen_random_bytes(24), 'hex'),
  order_id uuid,
  raw jsonb,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.product_payments TO service_role;
ALTER TABLE public.product_payments ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.complete_product_payment(_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v public.product_payments; v_prod public.products; v_platform numeric; v_seller numeric; v_order uuid;
BEGIN
  SELECT * INTO v FROM public.product_payments WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not found'; END IF;
  IF v.paid_at IS NOT NULL THEN RETURN jsonb_build_object('ok', true, 'already', true); END IF;
  SELECT * INTO v_prod FROM public.products WHERE id = v.product_id;
  v_platform := round(v.amount * 5 / 100, 2);
  v_seller := v.amount - v_platform;
  IF v.buyer_id IS NOT NULL THEN
    INSERT INTO public.orders (buyer_id, seller_id, product_id, amount, seller_share, reseller_share, platform_share, status)
    VALUES (v.buyer_id, v_prod.seller_id, v.product_id, v.amount, v_seller, 0, v_platform, 'paid') RETURNING id INTO v_order;
    PERFORM public.notify_user(v.buyer_id, 'purchase', 'Achat confirmé', 'Merci pour votre achat: ' || v_prod.title, '/store');
  END IF;
  INSERT INTO public.wallets (user_id) VALUES (v_prod.seller_id) ON CONFLICT (user_id) DO NOTHING;
  UPDATE public.wallets SET balance = balance + v_seller, total_earned = total_earned + v_seller WHERE user_id = v_prod.seller_id;
  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description, related_id)
  SELECT v_prod.seller_id, 'sale', 'completed', v_seller, balance, 'Vente Mobile Money: ' || v_prod.title, v.id FROM public.wallets WHERE user_id = v_prod.seller_id;
  UPDATE public.products SET sales_count = sales_count + 1 WHERE id = v.product_id;
  UPDATE public.product_payments SET status = 'SUCCESS', paid_at = now(), order_id = v_order WHERE id = _id;
  PERFORM public.notify_user(v_prod.seller_id, 'sale', 'Nouvelle vente !', 'Vous avez vendu: ' || v_prod.title, '/wallet');
  RETURN jsonb_build_object('ok', true);
END $$;
REVOKE ALL ON FUNCTION public.complete_product_payment(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_product_payment(uuid) TO service_role;