-- ============================================================================
-- ADS Niger — Transfert sécurisé, seuil de vérification d'identité, verso de
-- la pièce, consentement explicite, photos de profil.
-- Migration idempotente : peut être rejouée sans erreur.
--
-- Contenu :
--   1. Transfert sécurisé entre membres :
--      1a. compteur anti-abus des recherches d'identifiants (10 / minute)
--      1b. RPC lookup_ads_member : infos publiques uniquement (téléphone masqué)
--      1c. compteurs PIN spécifiques aux transferts (3 essais → 24 h)
--      1d. RPC transfer_funds_secure : PIN, solde, destinataire, anti-doublon,
--          interdiction de l'auto-transfert, débit + crédit dans UNE transaction
--      1e. fermeture de l'ancienne RPC sans PIN
--   2. Vérification d'identité :
--      2a. colonnes doc_back_path (verso) + consent
--      2b. RPC submit_identity_verification avec verso + consentement requis
--      2c. retrait SasPay : au-delà de 50 000 FCFA / 24 h glissantes, un membre
--          non vérifié est bloqué côté serveur (badge Vérifié exigé)
--   3. Photos de profil : bucket public « avatars », dépôt dans son dossier
--   4. Alertes admin : nouveau type « shop_validation »
-- ============================================================================

-- ============================================================================
-- 1a. ANTI-ABUS DES RECHERCHES D'IDENTIFIANTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.ads_rate_limits (
  user_id uuid NOT NULL,
  name text NOT NULL,
  window_start timestamptz NOT NULL DEFAULT now(),
  count int NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, name)
);
ALTER TABLE public.ads_rate_limits ENABLE ROW LEVEL SECURITY;
-- Aucune politique : inaccessible en direct, seul le passage par les RPC
-- SECURITY DEFINER ci-dessous permet de s'en servir.

CREATE OR REPLACE FUNCTION public.ads_rate_limit(_name text, _max int)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public' AS $$
DECLARE
  v_row public.ads_rate_limits;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Non authentifié'; END IF;
  SELECT * INTO v_row FROM public.ads_rate_limits
   WHERE user_id = auth.uid() AND name = _name FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.ads_rate_limits (user_id, name, count) VALUES (auth.uid(), _name, 1);
    DELETE FROM public.ads_rate_limits WHERE window_start < now() - interval '1 hour';
  ELSIF v_row.window_start < now() - interval '60 seconds' THEN
    UPDATE public.ads_rate_limits SET window_start = now(), count = 1
     WHERE user_id = auth.uid() AND name = _name;
  ELSE
    IF v_row.count >= _max THEN
      RAISE EXCEPTION 'Trop de recherches. Patientez un instant avant de réessayer.';
    END IF;
    UPDATE public.ads_rate_limits SET count = count + 1
     WHERE user_id = auth.uid() AND name = _name;
  END IF;
END $$;

-- ============================================================================
-- 1b. RECHERCHE D'UN MEMBRE PAR IDENTIFIANT ADS (informations publiques)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.lookup_ads_member(_identifier text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public' AS $$
DECLARE
  v_num int;
  v_row public.profiles;
  v_digits text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Non authentifié'; END IF;
  -- Normalisation : « ADS-00004 », « ads 4 », « 00004 » → 4
  v_num := nullif(regexp_replace(coalesce(_identifier, ''), '(?i)^ads[\s-]*|[^0-9]', '', 'g'), '')::int;
  IF v_num IS NULL OR v_num <= 0 THEN RAISE EXCEPTION 'Identifiant ADS invalide : format attendu ADS-00000'; END IF;

  PERFORM public.ads_rate_limit('lookup_ads_member', 10);

  SELECT * INTO v_row FROM public.profiles WHERE member_number = v_num LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Aucun membre ADS avec cet identifiant'; END IF;
  IF v_row.id = auth.uid() THEN RAISE EXCEPTION 'C''est votre propre identifiant'; END IF;

  v_digits := regexp_replace(coalesce(v_row.phone, ''), '[^0-9]', '', 'g');
  RETURN jsonb_build_object(
    'ok', true,
    'member_id', v_row.id,
    'ads_id', 'ADS-' || lpad(v_num::text, 5, '0'),
    'full_name', coalesce(v_row.full_name, 'Membre ADS'),
    'avatar_url', v_row.avatar_url,
    'phone_masked', CASE WHEN char_length(v_digits) >= 6
      THEN left(v_digits, 2) || ' ••••• ' || right(v_digits, 2)
      ELSE NULL END,
    'badge_verified', v_row.badge_verified
  );
END $$;

REVOKE EXECUTE ON FUNCTION public.lookup_ads_member(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lookup_ads_member(text) TO authenticated;

-- ============================================================================
-- 1c. COMPTEURS PIN SPÉCIFIQUES AUX TRANSFERTS (3 essais → 24 h)
-- ============================================================================
ALTER TABLE public.withdrawal_pins
  ADD COLUMN IF NOT EXISTS transfer_failed_attempts int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS transfer_locked_until timestamptz;

-- ============================================================================
-- 1d. TRANSFERT SÉCURISÉ : PIN + ANTI-FRAUDE, DÉBIT ET CRÉDIT ATOMIQUES
-- ============================================================================
CREATE OR REPLACE FUNCTION public.transfer_funds_secure(_to_member text, _amount numeric, _pin text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'extensions' AS $$
DECLARE
  v_sender uuid := auth.uid();
  v_num int;
  v_recipient public.profiles;
  v_pin public.withdrawal_pins;
  v_fee numeric;
  v_net numeric;
  v_sender_bal numeric;
  v_recipient_bal numeric;
  v_sender_name text;
  v_txid uuid;
BEGIN
  IF v_sender IS NULL THEN RAISE EXCEPTION 'Non authentifié'; END IF;
  IF _amount IS NULL OR _amount < 1000 OR _amount <> trunc(_amount) THEN
    RAISE EXCEPTION 'Le montant doit être un entier d''au moins 1 000 FCFA';
  END IF;

  -- Code PIN : 3 essais, puis blocage des transferts pendant 24 heures
  SELECT * INTO v_pin FROM public.withdrawal_pins WHERE user_id = v_sender;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Configurez votre code PIN dans Compte > Sécurité avant d''effectuer un transfert';
  END IF;
  IF v_pin.transfer_locked_until IS NOT NULL AND v_pin.transfer_locked_until > now() THEN
    RAISE EXCEPTION 'Transferts bloqués : trop de tentatives. Réessayez le % à %.',
      to_char(v_pin.transfer_locked_until, 'DD/MM/YYYY'), to_char(v_pin.transfer_locked_until, 'HH24:MI');
  END IF;
  IF _pin IS NULL OR NOT (v_pin.pin_hash = extensions.crypt(_pin, v_pin.pin_hash)) THEN
    UPDATE public.withdrawal_pins
       SET transfer_failed_attempts = transfer_failed_attempts + 1,
           transfer_locked_until = CASE WHEN transfer_failed_attempts + 1 >= 3
                                        THEN now() + interval '24 hours' ELSE NULL END
     WHERE user_id = v_sender;
    RAISE EXCEPTION 'Code PIN incorrect';
  END IF;
  UPDATE public.withdrawal_pins SET transfer_failed_attempts = 0, transfer_locked_until = NULL
   WHERE user_id = v_sender;

  -- Destinataire : identifiant ADS uniquement
  v_num := nullif(regexp_replace(coalesce(_to_member, ''), '(?i)^ads[\s-]*|[^0-9]', '', 'g'), '')::int;
  IF v_num IS NULL OR v_num <= 0 THEN RAISE EXCEPTION 'Identifiant ADS du destinataire invalide'; END IF;
  SELECT * INTO v_recipient FROM public.profiles WHERE member_number = v_num LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Destinataire introuvable : vérifiez l''identifiant ADS'; END IF;
  IF v_recipient.id = v_sender THEN RAISE EXCEPTION 'Vous ne pouvez pas transférer à vous-même'; END IF;

  -- Anti-doublon : même destinataire et même montant il y a moins de 2 minutes
  IF EXISTS (
    SELECT 1 FROM public.wallet_transactions
     WHERE user_id = v_sender AND type = 'transfer' AND amount = -_amount
       AND related_id = v_recipient.id
       AND created_at > now() - interval '2 minutes'
  ) THEN
    RAISE EXCEPTION 'Transfert identique effectué il y a moins de 2 minutes';
  END IF;

  v_fee := round(_amount * 0.01, 2);
  v_net := _amount - v_fee;

  -- Débit puis crédit : la fonction entière forme UNE transaction SQL atomique
  UPDATE public.wallets SET balance = balance - _amount
   WHERE user_id = v_sender AND balance >= _amount
   RETURNING balance INTO v_sender_bal;
  IF v_sender_bal IS NULL THEN RAISE EXCEPTION 'Solde insuffisant'; END IF;

  UPDATE public.wallets SET balance = balance + v_net, total_earned = total_earned + v_net
   WHERE user_id = v_recipient.id
   RETURNING balance INTO v_recipient_bal;
  IF v_recipient_bal IS NULL THEN
    INSERT INTO public.wallets (user_id, balance, total_earned) VALUES (v_recipient.id, v_net, v_net)
      RETURNING balance INTO v_recipient_bal;
  END IF;

  SELECT full_name INTO v_sender_name FROM public.profiles WHERE id = v_sender;

  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description, related_id)
  VALUES (v_sender, 'transfer', 'completed', -_amount, v_sender_bal,
          'Transfert envoyé à ADS-' || lpad(v_num::text, 5, '0') || ' (frais ' || v_fee || ')',
          v_recipient.id)
  RETURNING id INTO v_txid;

  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description, related_id)
  VALUES (v_recipient.id, 'transfer', 'completed', v_net, v_recipient_bal,
          'Transfert reçu de ' || coalesce(v_sender_name, 'un membre ADS'), v_txid);

  PERFORM public.notify_user(v_recipient.id, 'transfer', 'Transfert reçu',
    'Vous avez reçu ' || v_net || ' FCFA de ' || coalesce(v_sender_name, 'un membre ADS'), '/wallet');

  RETURN jsonb_build_object('ok', true, 'id', v_txid, 'balance', v_sender_bal,
                            'fee', v_fee, 'net', v_net,
                            'recipient_id', v_recipient.id,
                            'recipient_name', coalesce(v_recipient.full_name, 'Membre ADS'),
                            'recipient_ads_id', 'ADS-' || lpad(v_num::text, 5, '0'));
END $$;

REVOKE EXECUTE ON FUNCTION public.transfer_funds_secure(text, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transfer_funds_secure(text, numeric, text) TO authenticated;

-- ============================================================================
-- 1e. FERMETURE DE L'ANCIENNE RPC SANS PIN
-- Le seul chemin de transfert autorisé est transfer_funds_secure (avec PIN).
-- ============================================================================
REVOKE EXECUTE ON FUNCTION public.transfer_funds(text, numeric) FROM authenticated;

-- ============================================================================
-- 2a. VERSO DE LA PIÈCE + CONSENTEMENT EXPLICITE
-- ============================================================================
ALTER TABLE public.identity_verifications
  ADD COLUMN IF NOT EXISTS doc_back_path text,
  ADD COLUMN IF NOT EXISTS consent boolean NOT NULL DEFAULT false;

-- ============================================================================
-- 2b. RPC DE DÉPÔT DE DEMANDE : VERSO + CONSENTEMENT REQUIS
-- ============================================================================
DROP FUNCTION IF EXISTS public.submit_identity_verification(text, text, text, text);
CREATE OR REPLACE FUNCTION public.submit_identity_verification(
  _doc_type text, _doc_path text, _selfie_path text,
  _doc_back_path text DEFAULT NULL, _activity_path text DEFAULT NULL,
  _consent boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public' AS $$
DECLARE
  v_id uuid;
  v_last_status text;
  v_last_decided timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Non authentifié'; END IF;
  IF _doc_type NOT IN ('cni', 'passeport', 'permis') THEN RAISE EXCEPTION 'Type de pièce invalide'; END IF;
  IF _consent IS NOT TRUE THEN
    RAISE EXCEPTION 'Votre accord explicite est requis pour l''examen de vos documents';
  END IF;
  IF _doc_path  !~ ('^' || auth.uid()::text || '/')
     OR _selfie_path !~ ('^' || auth.uid()::text || '/')
     OR coalesce(_doc_back_path, auth.uid()::text || '/') !~ ('^' || auth.uid()::text || '/') THEN
    RAISE EXCEPTION 'Chemin de document invalide';
  END IF;
  IF _activity_path IS NOT NULL AND _activity_path !~ ('^' || auth.uid()::text || '/') THEN
    RAISE EXCEPTION 'Chemin de justificatif invalide';
  END IF;

  IF EXISTS (SELECT 1 FROM public.identity_verifications WHERE user_id = auth.uid() AND status = 'pending') THEN
    RAISE EXCEPTION 'Une demande est déjà en cours d''examen';
  END IF;

  SELECT status, decided_at INTO v_last_status, v_last_decided
   FROM public.identity_verifications
   WHERE user_id = auth.uid() ORDER BY created_at DESC LIMIT 1;
  IF v_last_status = 'refused' AND v_last_decided > now() - interval '12 hours' THEN
    RAISE EXCEPTION 'Patientez 12 heures avant une nouvelle demande';
  END IF;

  INSERT INTO public.identity_verifications
    (user_id, doc_type, doc_path, doc_back_path, selfie_path, activity_path, consent)
  VALUES (auth.uid(), _doc_type, _doc_path, _doc_back_path, _selfie_path, _activity_path, true)
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

REVOKE EXECUTE ON FUNCTION public.submit_identity_verification(text, text, text, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_identity_verification(text, text, text, text, text, boolean) TO authenticated;

-- ============================================================================
-- 2c. RETRAIT SASPAY : VÉRIFICATION D'IDENTITÉ OBLIGATOIRE AU-DELÀ DE
--     50 000 FCFA SUR 24 H GLISSANTES (blocage serveur, badge exigé)
--     Fonction restaurée à l'identique de 20261227000000 + garde ci-dessous.
-- ============================================================================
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
  v_rolling numeric;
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

  -- VERIFICATION D'IDENTITE : au-delà de 50 000 FCFA retirés sur 24 h glissantes,
  -- un membre non vérifié est bloqué côté serveur et doit faire valider son
  -- identité (carte recto/verso + selfie) avant de retirer davantage.
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid AND badge_verified) THEN
    SELECT coalesce(sum(amount), 0) INTO v_rolling FROM public.withdrawal_requests
    WHERE user_id = v_uid AND status IN ('pending', 'processing', 'approved')
      AND created_at >= now() - interval '24 hours';
    IF v_rolling + _amount > 50000 THEN
      RAISE EXCEPTION 'Retrait bloqué : au-delà de 50 000 FCFA retirés sur 24 h, une vérification d''identité est obligatoire. Envoyez votre carte (recto, verso) et un selfie depuis la page Vérification.';
    END IF;
  END IF;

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

-- ============================================================================
-- 3. PHOTOS DE PROFIL : BUCKET PUBLIC « AVATARS », DÉPÔT DANS SON DOSSIER
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Avatar : dépôt dans son dossier" ON storage.objects;
CREATE POLICY "Avatar : dépôt dans son dossier" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- La colonne profiles.avatar_url existe depuis la migration du 01/07 ; re-sécurisée
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- ============================================================================
-- 4. ALERTES ADMIN : NOUVEAU TYPE « SHOP_VALIDATION »
-- ============================================================================
ALTER TABLE public.admin_alerts DROP CONSTRAINT IF EXISTS admin_alerts_kind_check;
ALTER TABLE public.admin_alerts ADD CONSTRAINT admin_alerts_kind_check
  CHECK (kind IN ('admin_login', 'manual_balance', 'withdrawal_request',
                  'identity_verification', 'critical_report', 'shop_validation'));
