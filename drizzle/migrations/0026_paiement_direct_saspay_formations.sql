-- ============================================================================
-- ADS Niger — Paiement direct SasPay sur les formations (Mobile Money).
-- Migration idempotente.
-- Contenu :
--   1. Table formation_payments : suivi des paiements SasPay formations
--      (réservée au service role : aucun accès client direct).
--   2. RPC complete_formation_payment : débloque la formation UNIQUEMENT après
--      vérification exacte du paiement côté SasPay (statut SUCCESS, montant,
--      devise, référence), avec le partage 20 % plateforme / 80 % créateur.
--      Idempotente (paid_at), pas de double crédit, prix figé à l'initiation.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.formation_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  formation_id uuid NOT NULL REFERENCES public.formations(id),
  buyer_id uuid NOT NULL REFERENCES public.profiles(id),
  phone text NOT NULL,
  amount numeric NOT NULL,
  idempotency_key uuid NOT NULL DEFAULT gen_random_uuid(),
  provider_payment_id text,
  checkout_url text,
  status text NOT NULL DEFAULT 'PENDING',
  access_token text NOT NULL DEFAULT encode(gen_random_bytes(24), 'hex'),
  raw jsonb,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.formation_payments TO service_role;
ALTER TABLE public.formation_payments ENABLE ROW LEVEL SECURITY;
-- Aucune policy client : lecture, écriture et complétion passent uniquement
-- par les fonctions serveur (clé service) après vérification SasPay exacte.

CREATE OR REPLACE FUNCTION public.complete_formation_payment(_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public'
AS $function$
DECLARE
  v public.formation_payments;
  v_f public.formations;
  v_platform numeric(14,2);
  v_creator numeric(14,2);
BEGIN
  SELECT * INTO v FROM public.formation_payments WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not found'; END IF;
  IF v.paid_at IS NOT NULL THEN RETURN jsonb_build_object('ok', true, 'already', true); END IF;

  SELECT * INTO v_f FROM public.formations WHERE id = v.formation_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Formation introuvable'; END IF;

  -- Partage ADS : 20 % plateforme / 80 % créateur (sur le montant payé).
  v_platform := round(v.amount * 20 / 100, 2);
  v_creator := v.amount - v_platform;

  INSERT INTO public.wallets (user_id) VALUES (v_f.creator_id)
    ON CONFLICT (user_id) DO NOTHING;

  -- Débloque la formation pour l'acheteur (une seule fois).
  INSERT INTO public.formation_orders (user_id, formation_id, amount)
  VALUES (v.buyer_id, v_f.id, v.amount)
  ON CONFLICT (user_id, formation_id) DO NOTHING;

  UPDATE public.wallets
  SET balance = balance + v_creator, total_earned = total_earned + v_creator
  WHERE user_id = v_f.creator_id;
  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description, related_id)
  SELECT v_f.creator_id, 'formation_sale', 'completed', v_creator, balance,
         'Vente formation (Mobile Money) : ' || v_f.titre, v.id
  FROM public.wallets WHERE user_id = v_f.creator_id;

  UPDATE public.formations SET ventes = ventes + 1 WHERE id = v_f.id;
  UPDATE public.formation_payments SET status = 'SUCCESS', paid_at = now() WHERE id = _id;

  PERFORM public.notify_user(v.buyer_id, 'formation', 'Formation débloquée',
    v_f.titre || ' est maintenant accessible. Bon apprentissage !', '/formations');
  PERFORM public.notify_user(v_f.creator_id, 'formation_sale', 'Nouvelle vente de formation',
    'Vous venez de vendre « ' || v_f.titre || ' » pour ' || v.amount::text || ' FCFA (80 % pour vous).', '/monetisation');

  RETURN jsonb_build_object('ok', true, 'amount', v.amount);
END $function$;

REVOKE ALL ON FUNCTION public.complete_formation_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_formation_payment(uuid) TO service_role;
