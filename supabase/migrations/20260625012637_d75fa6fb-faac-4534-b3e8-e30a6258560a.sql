
-- ============ ENUMS ============
CREATE TYPE public.tx_type AS ENUM ('deposit','withdrawal','sale','commission','referral','adjustment','fee','refund');
CREATE TYPE public.tx_status AS ENUM ('pending','completed','failed','reversed');
CREATE TYPE public.payment_status AS ENUM ('pending','approved','rejected');
CREATE TYPE public.withdrawal_status AS ENUM ('pending','processing','approved','rejected');

-- ============ WALLETS ============
CREATE TABLE public.wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  balance NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  pending_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_earned NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_withdrawn NUMERIC(14,2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'XOF',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.wallets TO authenticated;
GRANT ALL ON public.wallets TO service_role;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users see own wallet" ON public.wallets FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin(auth.uid()));
CREATE TRIGGER trg_wallets_updated BEFORE UPDATE ON public.wallets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ WALLET TRANSACTIONS ============
CREATE TABLE public.wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type public.tx_type NOT NULL,
  status public.tx_status NOT NULL DEFAULT 'completed',
  amount NUMERIC(14,2) NOT NULL,
  balance_after NUMERIC(14,2),
  reference TEXT,
  description TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  related_id UUID,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_wtx_user ON public.wallet_transactions(user_id, created_at DESC);
CREATE INDEX idx_wtx_type ON public.wallet_transactions(type);
GRANT SELECT ON public.wallet_transactions TO authenticated;
GRANT ALL ON public.wallet_transactions TO service_role;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users see own tx" ON public.wallet_transactions FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin(auth.uid()));

-- ============ PAYMENT REQUESTS (Yelen Pay dépôts) ============
CREATE TABLE public.payment_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  reference TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'yelen_pay',
  proof_url TEXT,
  note TEXT,
  status public.payment_status NOT NULL DEFAULT 'pending',
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(reference)
);
CREATE INDEX idx_pay_status ON public.payment_requests(status, created_at DESC);
CREATE INDEX idx_pay_user ON public.payment_requests(user_id, created_at DESC);
GRANT SELECT, INSERT ON public.payment_requests TO authenticated;
GRANT ALL ON public.payment_requests TO service_role;
ALTER TABLE public.payment_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users see own payments" ON public.payment_requests FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin(auth.uid()));
CREATE POLICY "users create own payments" ON public.payment_requests FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND status = 'pending');
CREATE POLICY "admins manage payments" ON public.payment_requests FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE TRIGGER trg_pay_updated BEFORE UPDATE ON public.payment_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ WITHDRAWAL REQUESTS ============
CREATE TABLE public.withdrawal_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL,
  destination TEXT NOT NULL,
  status public.withdrawal_status NOT NULL DEFAULT 'pending',
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_wd_status ON public.withdrawal_requests(status, created_at DESC);
CREATE INDEX idx_wd_user ON public.withdrawal_requests(user_id, created_at DESC);
GRANT SELECT, INSERT ON public.withdrawal_requests TO authenticated;
GRANT ALL ON public.withdrawal_requests TO service_role;
ALTER TABLE public.withdrawal_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users see own withdrawals" ON public.withdrawal_requests FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin(auth.uid()));
CREATE POLICY "users create own withdrawals" ON public.withdrawal_requests FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND status = 'pending');
CREATE POLICY "admins manage withdrawals" ON public.withdrawal_requests FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE TRIGGER trg_wd_updated BEFORE UPDATE ON public.withdrawal_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ PLATFORM SETTINGS ============
CREATE TABLE public.platform_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.platform_settings TO authenticated, anon;
GRANT ALL ON public.platform_settings TO service_role;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "anyone reads settings" ON public.platform_settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "admins write settings" ON public.platform_settings FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

INSERT INTO public.platform_settings (key, value) VALUES
  ('registration_fee', '1600'::jsonb),
  ('commission_rate', '0.05'::jsonb),
  ('transfer_fee', '0.01'::jsonb),
  ('deposit_fee', '0.04'::jsonb),
  ('withdrawal_daily_cap', '500000'::jsonb),
  ('withdrawals_enabled', 'true'::jsonb),
  ('registrations_enabled', 'true'::jsonb),
  ('maintenance_mode', 'false'::jsonb),
  ('support_whatsapp', '"+22787379715"'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- ============ AUTO-CREATE WALLET ON SIGNUP (extend trigger) ============
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_founder BOOLEAN := lower(NEW.email) = 'khaled227@ads-platform.com';
BEGIN
  INSERT INTO public.profiles (id, full_name, phone, country, status, validated_at)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data ->> 'full_name',
    NEW.raw_user_meta_data ->> 'phone',
    NEW.raw_user_meta_data ->> 'country',
    CASE WHEN is_founder THEN 'active'::public.account_status ELSE 'pending'::public.account_status END,
    CASE WHEN is_founder THEN now() ELSE NULL END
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

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill wallets for existing users
INSERT INTO public.wallets (user_id)
SELECT id FROM auth.users
ON CONFLICT (user_id) DO NOTHING;

-- ============ APPROVE PAYMENT (atomic, idempotent) ============
CREATE OR REPLACE FUNCTION public.approve_payment(_payment_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pay public.payment_requests;
  v_new_balance NUMERIC(14,2);
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  SELECT * INTO v_pay FROM public.payment_requests WHERE id = _payment_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment not found'; END IF;
  IF v_pay.status <> 'pending' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_processed', 'status', v_pay.status);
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

  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, reference, description, related_id, created_by)
  VALUES (v_pay.user_id, 'deposit', 'completed', v_pay.amount, v_new_balance, v_pay.reference,
          'Dépôt Yelen Pay approuvé', v_pay.id, auth.uid());

  UPDATE public.payment_requests
     SET status = 'approved', reviewed_by = auth.uid(), reviewed_at = now()
   WHERE id = _payment_id;

  INSERT INTO public.admin_audit_log (admin_id, action, target_id, payload)
  VALUES (auth.uid(), 'approve_payment', _payment_id, jsonb_build_object('amount', v_pay.amount, 'user_id', v_pay.user_id));

  RETURN jsonb_build_object('ok', true, 'balance', v_new_balance);
END;
$$;

-- ============ REJECT PAYMENT ============
CREATE OR REPLACE FUNCTION public.reject_payment(_payment_id UUID, _reason TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_pay public.payment_requests;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'Forbidden'; END IF;
  SELECT * INTO v_pay FROM public.payment_requests WHERE id = _payment_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment not found'; END IF;
  IF v_pay.status <> 'pending' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_processed');
  END IF;
  UPDATE public.payment_requests
     SET status='rejected', reviewed_by=auth.uid(), reviewed_at=now(), rejection_reason=_reason
   WHERE id = _payment_id;
  INSERT INTO public.admin_audit_log (admin_id, action, target_id, payload)
  VALUES (auth.uid(), 'reject_payment', _payment_id, jsonb_build_object('reason', _reason));
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ============ REQUEST WITHDRAWAL (debits immediately, refunds on reject) ============
CREATE OR REPLACE FUNCTION public.request_withdrawal(_amount NUMERIC, _method TEXT, _destination TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_uid UUID := auth.uid(); v_bal NUMERIC; v_id UUID; v_enabled BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT (value)::boolean INTO v_enabled FROM public.platform_settings WHERE key='withdrawals_enabled';
  IF NOT COALESCE(v_enabled, true) THEN RAISE EXCEPTION 'Retraits désactivés'; END IF;
  IF _amount <= 0 THEN RAISE EXCEPTION 'Montant invalide'; END IF;

  UPDATE public.wallets SET balance = balance - _amount
   WHERE user_id = v_uid AND balance >= _amount
   RETURNING balance INTO v_bal;
  IF v_bal IS NULL THEN RAISE EXCEPTION 'Solde insuffisant'; END IF;

  INSERT INTO public.withdrawal_requests (user_id, amount, method, destination)
  VALUES (v_uid, _amount, _method, _destination) RETURNING id INTO v_id;

  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description, related_id)
  VALUES (v_uid, 'withdrawal', 'pending', -_amount, v_bal, 'Demande de retrait', v_id);

  RETURN jsonb_build_object('ok', true, 'id', v_id, 'balance', v_bal);
END;
$$;

-- ============ APPROVE WITHDRAWAL ============
CREATE OR REPLACE FUNCTION public.approve_withdrawal(_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_wd public.withdrawal_requests;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'Forbidden'; END IF;
  SELECT * INTO v_wd FROM public.withdrawal_requests WHERE id=_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not found'; END IF;
  IF v_wd.status NOT IN ('pending','processing') THEN
    RETURN jsonb_build_object('ok', false, 'reason','already_processed');
  END IF;
  UPDATE public.withdrawal_requests SET status='approved', reviewed_by=auth.uid(), reviewed_at=now() WHERE id=_id;
  UPDATE public.wallets SET total_withdrawn = total_withdrawn + v_wd.amount WHERE user_id = v_wd.user_id;
  UPDATE public.wallet_transactions SET status='completed' WHERE related_id=_id AND type='withdrawal';
  INSERT INTO public.admin_audit_log (admin_id, action, target_id, payload)
  VALUES (auth.uid(), 'approve_withdrawal', _id, jsonb_build_object('amount', v_wd.amount));
  RETURN jsonb_build_object('ok', true);
END; $$;

-- ============ REJECT WITHDRAWAL (refund) ============
CREATE OR REPLACE FUNCTION public.reject_withdrawal(_id UUID, _reason TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_wd public.withdrawal_requests; v_bal NUMERIC;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'Forbidden'; END IF;
  SELECT * INTO v_wd FROM public.withdrawal_requests WHERE id=_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not found'; END IF;
  IF v_wd.status NOT IN ('pending','processing') THEN
    RETURN jsonb_build_object('ok', false, 'reason','already_processed');
  END IF;
  UPDATE public.withdrawal_requests SET status='rejected', reviewed_by=auth.uid(), reviewed_at=now(), rejection_reason=_reason WHERE id=_id;
  UPDATE public.wallets SET balance = balance + v_wd.amount WHERE user_id=v_wd.user_id RETURNING balance INTO v_bal;
  UPDATE public.wallet_transactions SET status='reversed' WHERE related_id=_id AND type='withdrawal';
  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description, related_id, created_by)
  VALUES (v_wd.user_id, 'refund', 'completed', v_wd.amount, v_bal, 'Retrait rejeté — remboursement', _id, auth.uid());
  INSERT INTO public.admin_audit_log (admin_id, action, target_id, payload)
  VALUES (auth.uid(), 'reject_withdrawal', _id, jsonb_build_object('reason', _reason, 'refund', v_wd.amount));
  RETURN jsonb_build_object('ok', true);
END; $$;

-- ============ ADMIN BALANCE ADJUSTMENT ============
CREATE OR REPLACE FUNCTION public.admin_adjust_balance(_user_id UUID, _delta NUMERIC, _reason TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_bal NUMERIC;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'Forbidden'; END IF;
  UPDATE public.wallets SET balance = balance + _delta WHERE user_id=_user_id RETURNING balance INTO v_bal;
  IF v_bal IS NULL THEN RAISE EXCEPTION 'Wallet not found'; END IF;
  IF v_bal < 0 THEN RAISE EXCEPTION 'Solde négatif interdit'; END IF;
  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description, created_by)
  VALUES (_user_id, 'adjustment', 'completed', _delta, v_bal, COALESCE(_reason,'Ajustement admin'), auth.uid());
  INSERT INTO public.admin_audit_log (admin_id, action, target_id, payload)
  VALUES (auth.uid(), 'adjust_balance', _user_id, jsonb_build_object('delta', _delta, 'reason', _reason));
  RETURN jsonb_build_object('ok', true, 'balance', v_bal);
END; $$;
