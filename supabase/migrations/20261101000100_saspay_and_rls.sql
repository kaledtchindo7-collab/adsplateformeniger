-- Security: tighten RLS
DROP POLICY IF EXISTS "Stats publiques" ON public.user_stats;
CREATE POLICY "own stats or admin" ON public.user_stats FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin(auth.uid()));
REVOKE SELECT ON public.user_stats FROM anon;

DROP POLICY IF EXISTS "promo read authed" ON public.promo_codes;
CREATE POLICY "promo admin read" ON public.promo_codes FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "broadcasts public read" ON public.admin_broadcasts;
CREATE POLICY "active broadcasts read" ON public.admin_broadcasts FOR SELECT TO anon, authenticated
  USING (active = true OR public.is_admin(auth.uid()));

-- SasPay payins
CREATE TABLE public.saspay_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount >= 100),
  phone TEXT NOT NULL,
  network TEXT NOT NULL DEFAULT 'airtel_ne',
  idempotency_key UUID NOT NULL UNIQUE,
  provider_payment_id TEXT UNIQUE,
  checkout_url TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING',
  raw JSONB DEFAULT '{}'::jsonb,
  credited_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_saspay_user ON public.saspay_payments(user_id, created_at DESC);
GRANT SELECT ON public.saspay_payments TO authenticated;
GRANT ALL ON public.saspay_payments TO service_role;
ALTER TABLE public.saspay_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own saspay payments" ON public.saspay_payments FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin(auth.uid()));
CREATE TRIGGER trg_saspay_updated BEFORE UPDATE ON public.saspay_payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Idempotent credit, only callable by service role (after provider SUCCESS verification)
CREATE OR REPLACE FUNCTION public.credit_saspay_payment(_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v public.saspay_payments; v_bal NUMERIC(14,2);
BEGIN
  SELECT * INTO v FROM public.saspay_payments WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not found'; END IF;
  IF v.credited_at IS NOT NULL THEN RETURN jsonb_build_object('ok', true, 'already', true); END IF;
  INSERT INTO public.wallets (user_id) VALUES (v.user_id) ON CONFLICT (user_id) DO NOTHING;
  UPDATE public.wallets SET balance = balance + v.amount, total_earned = total_earned + v.amount
   WHERE user_id = v.user_id RETURNING balance INTO v_bal;
  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, reference, description, related_id)
  VALUES (v.user_id, 'deposit', 'completed', v.amount, v_bal, v.provider_payment_id, 'Dépôt SasPay confirmé', v.id);
  UPDATE public.saspay_payments SET status = 'SUCCESS', credited_at = now() WHERE id = _id;
  INSERT INTO public.notifications (user_id, title, body)
  SELECT v.user_id, 'Dépôt confirmé ✅', v.amount::text || ' FCFA ajoutés à votre portefeuille'
  WHERE EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='notifications');
  RETURN jsonb_build_object('ok', true, 'balance', v_bal);
END $$;
REVOKE ALL ON FUNCTION public.credit_saspay_payment(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_saspay_payment(UUID) TO service_role;
