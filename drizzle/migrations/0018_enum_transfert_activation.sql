-- ============================================================================
-- ADS Niger — Correctif transfert entre membres + paiement d'activation
-- (inscription 2 000 FCFA via SasPay)
--
-- 1. CORRECTIF TRANSFERT : l'enum tx_type ne contenait pas 'transfer'
--    (ni 'formation', 'formation_sale') — la RPC transfer_funds_secure
--    échouait avec « invalid input value for enum tx_type: "transfer" »
--    dès qu'un membre confirmait le code PIN. Même cause pour l'achat de
--    formation (buy_formation insère 'formation' / 'formation_sale').
-- 2. PAIEMENT D'ACTIVATION DE COMPTE : table activation_payments + RPC
--    complete_activation_payment — le compte est activé UNE SEULE fois,
--    uniquement par le serveur, après re-vérification du paiement chez
--    SasPay (signature du webhook, statut SUCCESS, montant 2 000 FCFA,
--    devise XOF).
--
-- Migration idempotente : peut être rejouée sans erreur.
-- ============================================================================

-- ============================================================================
-- 1. VALEURS D'ENUM MANQUANTES (PostgreSQL ≥ 12 : transaction autorisée)
-- ============================================================================
ALTER TYPE public.tx_type ADD VALUE IF NOT EXISTS 'transfer';
ALTER TYPE public.tx_type ADD VALUE IF NOT EXISTS 'formation';
ALTER TYPE public.tx_type ADD VALUE IF NOT EXISTS 'formation_sale';

-- ============================================================================
-- 2. PAIEMENTS D'ACTIVATION D'INSCRIPTION
--    Le montant est TOUJOURS fixé côté serveur (2 000 FCFA / XOF) : le client
--    ne transmet aucun montant, il ne fait que payer la session checkout.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.activation_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount numeric(14,2) NOT NULL,
  currency text NOT NULL DEFAULT 'XOF',
  provider_checkout_id text,
  provider_transaction_id text,
  checkout_url text,
  status text NOT NULL DEFAULT 'PENDING',
  activated_at timestamptz,
  raw jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activation_payments_user
  ON public.activation_payments(user_id);
CREATE INDEX IF NOT EXISTS idx_activation_payments_checkout
  ON public.activation_payments(provider_checkout_id);

ALTER TABLE public.activation_payments ENABLE ROW LEVEL SECURITY;

-- Le membre peut lire SES paiements (écran d'attente / succès / échec),
-- mais ne peut ni créer ni modifier : la création et l'activation passent
-- uniquement par le serveur (clé de service).
DROP POLICY IF EXISTS "Activation : lecture de ses paiements"
  ON public.activation_payments;
CREATE POLICY "Activation : lecture de ses paiements"
  ON public.activation_payments
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- ============================================================================
-- 3. RPC : ACTIVER LE COMPTE UNE SEULE FOIS
--    Appelée uniquement par le serveur (service_role), après avoir vérifié
--    la signature du webhook ET re-lu la transaction chez SasPay ET contrôlé
--    le montant (2 000) et la devise (XOF). Le retour sur la page de succès
--    n'appelle jamais cette fonction.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.complete_activation_payment(
  _id uuid,
  _provider_tx jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_user uuid;
  v_done timestamptz;
  v_status text;
BEGIN
  SELECT user_id, activated_at INTO v_user, v_done
    FROM public.activation_payments WHERE id = _id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;
  IF v_done IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'already', true);
  END IF;

  -- Compte déjà actif (validé par un administrateur ou un autre paiement) :
  -- le paiement est marqué traité mais rien d'autre ne change — un membre
  -- actif ne doit pas repayer.
  SELECT status INTO v_status FROM public.profiles WHERE id = v_user;
  IF v_status = 'active' THEN
    UPDATE public.activation_payments
       SET status = 'SUCCESS', activated_at = now(), updated_at = now()
     WHERE id = _id AND activated_at IS NULL;
    RETURN jsonb_build_object('ok', true, 'already', true);
  END IF;

  -- Garde finale atomique : un seul appel peut écrire activated_at.
  UPDATE public.activation_payments
     SET status = 'SUCCESS',
         activated_at = now(),
         updated_at = now(),
         provider_transaction_id = coalesce(provider_transaction_id, _provider_tx->>'id'),
         raw = jsonb_set(coalesce(raw, '{}'::jsonb), '{verification}', coalesce(_provider_tx, 'null'::jsonb))
   WHERE id = _id AND activated_at IS NULL;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', true, 'already', true);
  END IF;

  UPDATE public.profiles
     SET status = 'active', validated_at = coalesce(validated_at, now())
   WHERE id = v_user;

  UPDATE public.account_validations
     SET status = 'active', decided_at = now(), reason = 'Activation par paiement SasPay'
   WHERE user_id = v_user AND status = 'pending';

  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (v_user, 'activation', 'Compte activé',
          'Votre paiement de 2 000 FCFA est confirmé. Bienvenue sur ADS !', '/dashboard');

  RETURN jsonb_build_object('ok', true, 'user_id', v_user);
END $$;

REVOKE ALL ON FUNCTION public.complete_activation_payment(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_activation_payment(uuid, jsonb) TO service_role;

-- ============================================================================
-- 4. RPC : MARQUER UN ÉCHEC DE PAIEMENT (écran « Réessayer »)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fail_activation_payment(
  _id uuid,
  _provider_status text DEFAULT 'FAILED'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  UPDATE public.activation_payments
     SET status = CASE WHEN activated_at IS NULL THEN _provider_status ELSE status END,
         updated_at = now()
   WHERE id = _id;
END $$;

REVOKE ALL ON FUNCTION public.fail_activation_payment(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fail_activation_payment(uuid, text) TO service_role;
