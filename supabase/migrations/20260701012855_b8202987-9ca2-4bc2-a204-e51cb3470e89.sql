
CREATE TABLE IF NOT EXISTS public.promo_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  description TEXT,
  discount_type TEXT NOT NULL DEFAULT 'percent' CHECK (discount_type IN ('percent','amount','bonus')),
  discount_value NUMERIC(14,2) NOT NULL DEFAULT 0,
  max_uses INT,
  uses_count INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.promo_codes TO authenticated;
GRANT ALL ON public.promo_codes TO service_role;
ALTER TABLE public.promo_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "promo read authed" ON public.promo_codes FOR SELECT TO authenticated USING (true);
CREATE POLICY "promo admin all" ON public.promo_codes FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE TABLE IF NOT EXISTS public.admin_broadcasts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'info' CHECK (level IN ('info','success','warning','error')),
  active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.admin_broadcasts TO authenticated, anon;
GRANT ALL ON public.admin_broadcasts TO service_role;
ALTER TABLE public.admin_broadcasts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "broadcasts public read" ON public.admin_broadcasts FOR SELECT USING (true);
CREATE POLICY "broadcasts admin write" ON public.admin_broadcasts FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE OR REPLACE VIEW public.treasury_summary
WITH (security_invoker = true) AS
SELECT
  COALESCE((SELECT SUM(balance) FROM public.wallets), 0)::NUMERIC AS total_user_balances,
  COALESCE((SELECT SUM(amount) FROM public.wallet_transactions WHERE type = 'deposit' AND status = 'completed'), 0)::NUMERIC AS total_deposits,
  COALESCE((SELECT SUM(amount) FROM public.wallet_transactions WHERE type = 'withdrawal' AND status = 'completed'), 0)::NUMERIC AS total_withdrawals,
  COALESCE((SELECT COUNT(*) FROM public.payment_requests WHERE status = 'pending'), 0)::BIGINT AS pending_payments,
  COALESCE((SELECT COUNT(*) FROM public.withdrawal_requests WHERE status = 'pending'), 0)::BIGINT AS pending_withdrawals,
  COALESCE((SELECT COUNT(*) FROM public.profiles), 0)::BIGINT AS total_users;

GRANT SELECT ON public.treasury_summary TO authenticated;
