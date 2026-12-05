ALTER TABLE public.withdrawal_requests
  ADD COLUMN IF NOT EXISTS provider_payout_id text,
  ADD COLUMN IF NOT EXISTS idempotency_key uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS country text NOT NULL DEFAULT 'NE',
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'XOF',
  ADD COLUMN IF NOT EXISTS fee_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_amount numeric,
  ADD COLUMN IF NOT EXISTS provider_status text,
  ADD COLUMN IF NOT EXISTS provider_verification jsonb,
  ADD COLUMN IF NOT EXISTS failure_reason text,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz;

UPDATE public.withdrawal_requests SET net_amount = amount WHERE net_amount IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS withdrawal_requests_idempotency_idx ON public.withdrawal_requests(user_id, idempotency_key);
CREATE INDEX IF NOT EXISTS withdrawal_requests_provider_idx ON public.withdrawal_requests(provider_payout_id) WHERE provider_payout_id IS NOT NULL;
COMMENT ON COLUMN public.withdrawal_requests.provider_verification IS 'Réponse de vérification SasPay, jamais utilisée seule sans contrôle du montant, de la devise et de la référence.';

CREATE TABLE public.withdrawal_pins (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  pin_hash text NOT NULL,
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.withdrawal_pins TO service_role;
ALTER TABLE public.withdrawal_pins ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.set_withdrawal_pin(_new_pin text, _current_pin text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE v_uid uuid := auth.uid(); v_existing public.withdrawal_pins;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Non connecté'; END IF;
  IF _new_pin IS NULL OR _new_pin !~ '^[0-9]{4}$' THEN RAISE EXCEPTION 'Le PIN doit contenir exactement 4 chiffres'; END IF;
  SELECT * INTO v_existing FROM public.withdrawal_pins WHERE user_id = v_uid;
  IF FOUND THEN
    IF v_existing.locked_until IS NOT NULL AND v_existing.locked_until > now() THEN RAISE EXCEPTION 'PIN temporairement verrouillé'; END IF;
    IF _current_pin IS NULL OR NOT (v_existing.pin_hash = extensions.crypt(_current_pin, v_existing.pin_hash)) THEN
      UPDATE public.withdrawal_pins SET failed_attempts = failed_attempts + 1, locked_until = CASE WHEN failed_attempts + 1 >= 5 THEN now() + interval '15 minutes' ELSE NULL END WHERE user_id = v_uid;
      RAISE EXCEPTION 'PIN actuel incorrect';
    END IF;
  END IF;
  INSERT INTO public.withdrawal_pins(user_id, pin_hash)
  VALUES (v_uid, extensions.crypt(_new_pin, extensions.gen_salt('bf')))
  ON CONFLICT (user_id) DO UPDATE SET pin_hash = excluded.pin_hash, failed_attempts = 0, locked_until = NULL, updated_at = now();
  RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.set_withdrawal_pin(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_withdrawal_pin(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.request_saspay_withdrawal(_amount numeric, _method text, _destination text, _country text, _pin text, _request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_wallet public.wallets;
  v_pin public.withdrawal_pins;
  v_existing public.withdrawal_requests;
  v_id uuid;
  v_balance numeric;
  v_daily numeric;
  v_fee numeric;
  v_net numeric;
  v_currency text;
  v_msisdn text;
  v_enabled boolean;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Non connecté'; END IF;
  IF _request_id IS NULL THEN RAISE EXCEPTION 'Requête invalide'; END IF;
  SELECT * INTO v_existing FROM public.withdrawal_requests WHERE user_id = v_uid AND idempotency_key = _request_id;
  IF FOUND THEN RETURN jsonb_build_object('ok', true, 'id', v_existing.id, 'status', v_existing.status, 'amount', v_existing.amount, 'fee', v_existing.fee_amount, 'net', v_existing.net_amount, 'duplicate', true); END IF;
  SELECT (value)::boolean INTO v_enabled FROM public.platform_settings WHERE key = 'withdrawals_enabled';
  IF NOT coalesce(v_enabled, true) THEN RAISE EXCEPTION 'Retraits désactivés'; END IF;
  IF _amount IS NULL OR _amount < 1000 OR _amount <> trunc(_amount) THEN RAISE EXCEPTION 'Le montant doit être un montant entier d’au moins 1 000 FCFA'; END IF;
  IF _amount > 90000 THEN RAISE EXCEPTION 'Le plafond est de 90 000 FCFA par jour'; END IF;
  IF _method IS NULL OR _method !~ '^[a-z0-9_]{2,50}$' THEN RAISE EXCEPTION 'Opérateur invalide'; END IF;
  IF _country IS NULL OR _country !~ '^[A-Z]{2}$' THEN RAISE EXCEPTION 'Pays invalide'; END IF;
  v_msisdn := regexp_replace(coalesce(_destination, ''), '[^0-9]', '', 'g');
  IF char_length(v_msisdn) < 8 OR char_length(v_msisdn) > 15 THEN RAISE EXCEPTION 'Numéro Mobile Money invalide'; END IF;

  SELECT * INTO v_pin FROM public.withdrawal_pins WHERE user_id = v_uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Configurez votre PIN de retrait dans les paramètres'; END IF;
  IF v_pin.locked_until IS NOT NULL AND v_pin.locked_until > now() THEN RAISE EXCEPTION 'PIN temporairement verrouillé. Réessayez plus tard.'; END IF;
  IF _pin IS NULL OR NOT (v_pin.pin_hash = extensions.crypt(_pin, v_pin.pin_hash)) THEN
    UPDATE public.withdrawal_pins SET failed_attempts = failed_attempts + 1, locked_until = CASE WHEN failed_attempts + 1 >= 5 THEN now() + interval '15 minutes' ELSE NULL END WHERE user_id = v_uid;
    RAISE EXCEPTION 'PIN incorrect';
  END IF;
  UPDATE public.withdrawal_pins SET failed_attempts = 0, locked_until = NULL WHERE user_id = v_uid;

  SELECT * INTO v_wallet FROM public.wallets WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND OR v_wallet.balance < _amount THEN RAISE EXCEPTION 'Solde insuffisant'; END IF;
  SELECT coalesce(sum(amount), 0) INTO v_daily FROM public.withdrawal_requests
  WHERE user_id = v_uid AND status IN ('pending', 'processing', 'approved')
    AND created_at >= (((now() AT TIME ZONE 'Africa/Niamey')::date)::timestamp AT TIME ZONE 'Africa/Niamey');
  IF v_daily + _amount > 90000 THEN RAISE EXCEPTION 'Plafond journalier dépassé. Il vous reste % FCFA aujourd’hui.', greatest(0, 90000 - v_daily); END IF;

  v_fee := round(_amount * 0.03, 2);
  v_net := _amount - v_fee;
  v_currency := CASE WHEN _country IN ('CM','CF','TD','CG','GQ','GA') THEN 'XAF' ELSE 'XOF' END;
  UPDATE public.wallets SET balance = balance - _amount WHERE user_id = v_uid RETURNING balance INTO v_balance;
  INSERT INTO public.withdrawal_requests(user_id, amount, method, destination, country, currency, fee_amount, net_amount, idempotency_key, status, note)
  VALUES (v_uid, _amount, _method, v_msisdn, _country, v_currency, v_fee, v_net, _request_id, 'pending', 'Retrait automatique SasPay')
  RETURNING id INTO v_id;
  INSERT INTO public.wallet_transactions(user_id, type, status, amount, balance_after, description, related_id)
  VALUES (v_uid, 'withdrawal', 'pending', -_amount, v_balance, 'Retrait automatique SasPay', v_id);
  RETURN jsonb_build_object('ok', true, 'id', v_id, 'status', 'pending', 'amount', _amount, 'fee', v_fee, 'net', v_net, 'balance', v_balance);
END;
$function$;
REVOKE ALL ON FUNCTION public.request_saspay_withdrawal(numeric, text, text, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_saspay_withdrawal(numeric, text, text, text, text, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.complete_saspay_withdrawal(_id uuid, _provider_id text, _verification jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v public.withdrawal_requests;
BEGIN
  IF auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'Forbidden'; END IF;
  SELECT * INTO v FROM public.withdrawal_requests WHERE id = _id FOR UPDATE;
  IF NOT FOUND OR v.provider_payout_id IS NULL OR v.provider_payout_id <> _provider_id THEN RAISE EXCEPTION 'Payout non conforme'; END IF;
  IF v.status = 'approved' THEN RETURN jsonb_build_object('ok', true, 'already', true); END IF;
  IF v.status NOT IN ('pending','processing') THEN RETURN jsonb_build_object('ok', false, 'reason', 'already_processed'); END IF;
  UPDATE public.withdrawal_requests SET status = 'approved', provider_status = 'SUCCESS', provider_verification = _verification, reviewed_at = now(), completed_at = now(), updated_at = now() WHERE id = _id;
  UPDATE public.wallets SET total_withdrawn = total_withdrawn + v.amount WHERE user_id = v.user_id;
  UPDATE public.wallet_transactions SET status = 'completed' WHERE related_id = _id AND type = 'withdrawal';
  PERFORM public.notify_user(v.user_id, 'withdrawal', 'Retrait confirmé', 'Votre retrait de ' || v.net_amount || ' FCFA a été confirmé par SasPay.', '/wallet');
  RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.complete_saspay_withdrawal(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_saspay_withdrawal(uuid, text, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.fail_saspay_withdrawal(_id uuid, _reason text, _provider_status text DEFAULT 'FAILED')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v public.withdrawal_requests; v_balance numeric;
BEGIN
  IF auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'Forbidden'; END IF;
  SELECT * INTO v FROM public.withdrawal_requests WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Retrait introuvable'; END IF;
  IF v.status = 'rejected' THEN RETURN jsonb_build_object('ok', true, 'already', true); END IF;
  IF v.status NOT IN ('pending','processing') THEN RETURN jsonb_build_object('ok', false, 'reason', 'already_processed'); END IF;
  UPDATE public.withdrawal_requests SET status = 'rejected', provider_status = _provider_status, failure_reason = left(coalesce(_reason, 'Payout refusé'), 300), reviewed_at = now(), updated_at = now() WHERE id = _id;
  UPDATE public.wallets SET balance = balance + v.amount WHERE user_id = v.user_id RETURNING balance INTO v_balance;
  UPDATE public.wallet_transactions SET status = 'reversed' WHERE related_id = _id AND type = 'withdrawal';
  INSERT INTO public.wallet_transactions(user_id, type, status, amount, balance_after, description, related_id)
  VALUES (v.user_id, 'refund', 'completed', v.amount, v_balance, 'Retrait SasPay non abouti — remboursement', _id);
  PERFORM public.notify_user(v.user_id, 'withdrawal', 'Retrait non abouti', 'Le montant a été recrédité sur votre portefeuille ADS.', '/retrait');
  RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.fail_saspay_withdrawal(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fail_saspay_withdrawal(uuid, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.notify_seller_product_review()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_product public.products;
BEGIN
  SELECT * INTO v_product FROM public.products WHERE id = NEW.product_id;
  IF FOUND AND v_product.seller_id <> NEW.reviewer_id THEN
    PERFORM public.notify_user(v_product.seller_id, 'review', 'Nouvel avis sur votre produit', v_product.title || ' : ' || NEW.rating || '/5', '/produits/' || NEW.product_id);
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.notify_seller_product_review() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS ads_seller_review_notification ON public.product_reviews;
CREATE TRIGGER ads_seller_review_notification AFTER INSERT ON public.product_reviews FOR EACH ROW EXECUTE FUNCTION public.notify_seller_product_review();

CREATE OR REPLACE FUNCTION public.notify_seller_product_question()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_product public.products;
BEGIN
  SELECT * INTO v_product FROM public.products WHERE id = NEW.product_id;
  IF FOUND AND v_product.seller_id <> NEW.author_id THEN
    PERFORM public.notify_user(v_product.seller_id, 'question', 'Nouvelle question sur votre produit', v_product.title || ' : ' || left(NEW.question, 160), '/produits/' || NEW.product_id);
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.notify_seller_product_question() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS ads_seller_question_notification ON public.product_questions;
CREATE TRIGGER ads_seller_question_notification AFTER INSERT ON public.product_questions FOR EACH ROW EXECUTE FUNCTION public.notify_seller_product_question();

ALTER TABLE public.products ALTER COLUMN status SET DEFAULT 'active';
COMMENT ON COLUMN public.withdrawal_requests.note IS 'Retrait manuel historique ou retrait automatique SasPay selon la valeur enregistrée.';