-- ============================================================================
-- ADS Niger — Correctif d'urgence production (nuit du 27/12/2026)
--
-- Corrige en UNE passe idempotente :
--   1. La RPC de retrait automatique `request_saspay_withdrawal` absente de la
--      base Lovable Cloud (le retrait SasPay renvoyait « function not found »).
--   2. Les colonnes du retrait automatique si elles manquent.
--
-- À appliquer dans Lovable (chat du projet ou SQL Editor), SANS SUPPRIMER rien.
-- Peut être rejouée sans erreur.
-- ============================================================================

-- 1) Colonnes du retrait automatique (toutes optionnelles si déjà présentes)
ALTER TABLE public.withdrawal_requests
  ADD COLUMN IF NOT EXISTS provider_payout_id text,
  ADD COLUMN IF NOT EXISTS idempotency_key uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS country text NOT NULL DEFAULT 'NE',
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'XOF',
  ADD COLUMN IF NOT EXISTS fee_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_amount numeric,
  ADD COLUMN IF NOT EXISTS provider_status text;

-- 2) RPC : demande de retrait automatique SasPay (restaurée à l'identique de
--    drizzle/migrations/0015, avec PIN, plafond journalier 90 000 FCFA, frais
--    3 %, idempotence par clé de requête)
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
  IF _amount IS NULL OR _amount < 1000 OR _amount <> trunc(_amount) THEN RAISE EXCEPTION 'Le montant doit être un montant entier d''au moins 1 000 FCFA'; END IF;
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
  IF v_daily + _amount > 90000 THEN RAISE EXCEPTION 'Plafond journalier dépassé. Il vous reste % FCFA aujourd''hui.', greatest(0, 90000 - v_daily); END IF;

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
