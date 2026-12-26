-- ============================================================================
-- ADS Niger — Sécurité renforcée, badge Vérifié, alertes admin, catalogue public
-- Portage drizzle de supabase/migrations/20261226090000_securite_badge_alertes.sql
-- Migration idempotente : peut être rejouée sans erreur.
-- ============================================================================

-- ============================================================================
-- ADS Niger — Sécurité renforcée, badge Vérifié, alertes admin, catalogue public
-- Migration idempotente : peut être rejouée sans erreur.
-- Contenu :
--   1. Badge Vérifié : colonne profiles.badge_verified + garde anti-falsification
--   2. Vérification d'identité : table, RLS, RPC, stockage PRIVÉ identity-docs
--   3. Alertes administratives hors application (table admin_alerts + déclencheurs)
--   4. Notifications membres sans doublons
--   5. Formations : paiement vérifié côté serveur avant déblocage des leçons
--   6. Vue public_catalog : uniquement les boutiques actives ET approuvées
--   7. Politiques RLS : is_admin réservé aux connectés, lectures visiteurs simples
-- ============================================================================

-- ============================================================================
-- 1. BADGE VÉRIFIÉ
-- ============================================================================
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS badge_verified boolean NOT NULL DEFAULT false;

-- Le membre ne peut JAMAIS s'attribuer le badge ni modifier son statut de
-- validation : ces colonnes ne changent que par un administrateur.
CREATE OR REPLACE FUNCTION public.profiles_guard_sensitive()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (OLD.badge_verified IS DISTINCT FROM NEW.badge_verified
      OR OLD.validated_at IS DISTINCT FROM NEW.validated_at
      OR OLD.validated_by IS DISTINCT FROM NEW.validated_by
      OR OLD.status IS DISTINCT FROM NEW.status)
     AND NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Modification interdite : ces champs sont gérés par les administrateurs ADS';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_profiles_guard ON public.profiles;
CREATE TRIGGER trg_profiles_guard BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.profiles_guard_sensitive();

-- ============================================================================
-- 2. VÉRIFICATION D'IDENTITÉ (documents dans un stockage PRIVÉ)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.identity_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  doc_type text NOT NULL CHECK (doc_type IN ('cni', 'passeport', 'permis')),
  doc_path text NOT NULL,
  selfie_path text NOT NULL,
  activity_path text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'refused')),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  decided_by uuid REFERENCES public.profiles(id)
);
CREATE INDEX IF NOT EXISTS idx_identity_verifications_user ON public.identity_verifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_identity_verifications_status ON public.identity_verifications(status);

ALTER TABLE public.identity_verifications ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.identity_verifications TO authenticated;
GRANT ALL ON public.identity_verifications TO service_role;

-- Le membre suit SA demande (statut et motif uniquement, jamais les fichiers) ;
-- les administrateurs consultent toute la file. Aucune écriture directe :
-- tout passe par les RPC sécurisées ci-dessous.
DROP POLICY IF EXISTS "Propriétaire suit sa demande" ON public.identity_verifications;
CREATE POLICY "Propriétaire suit sa demande" ON public.identity_verifications
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Admins consultation vérifications" ON public.identity_verifications;
CREATE POLICY "Admins consultation vérifications" ON public.identity_verifications
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

-- RPC : dépôt d'une demande (les chemins doivent appartenir au demandeur)
CREATE OR REPLACE FUNCTION public.submit_identity_verification(
  _doc_type text, _doc_path text, _selfie_path text, _activity_path text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public' AS $$
DECLARE
  v_id uuid;
  v_last_status text;
  v_last_decided timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Non authentifié'; END IF;
  IF _doc_type NOT IN ('cni', 'passeport', 'permis') THEN RAISE EXCEPTION 'Type de pièce invalide'; END IF;
  IF _doc_path  !~ ('^' || auth.uid()::text || '/')
     OR _selfie_path !~ ('^' || auth.uid()::text || '/') THEN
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
  INSERT INTO public.identity_verifications (user_id, doc_type, doc_path, selfie_path, activity_path)
  VALUES (auth.uid(), _doc_type, _doc_path, _selfie_path, _activity_path)
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

-- RPC : décision administrateur (Approuver → badge, ou Refuser avec motif)
CREATE OR REPLACE FUNCTION public.decide_identity_verification(
  _verification_id uuid, _decision text, _reason text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public' AS $$
DECLARE
  v_row public.identity_verifications;
  v_title text;
  v_body text;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'Forbidden'; END IF;
  IF _decision NOT IN ('approve', 'refuse') THEN RAISE EXCEPTION 'Décision invalide'; END IF;
  IF _decision = 'refuse' AND (_reason IS NULL OR length(trim(_reason)) < 3) THEN
    RAISE EXCEPTION 'Motif obligatoire pour un refus';
  END IF;

  SELECT * INTO v_row FROM public.identity_verifications
   WHERE id = _verification_id AND status = 'pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Demande introuvable ou déjà traitée'; END IF;

  UPDATE public.identity_verifications
     SET status = _decision,
         reason = CASE WHEN _decision = 'refuse' THEN trim(_reason) ELSE NULL END,
         decided_at = now(),
         decided_by = auth.uid()
   WHERE id = v_row.id;

  IF _decision = 'approve' THEN
    UPDATE public.profiles SET badge_verified = true, validated_at = now(), validated_by = auth.uid()
     WHERE id = v_row.user_id;
    v_title := 'Compte vérifié';
    v_body := 'Félicitations ! Votre identité est vérifiée : le badge Vérifié apparaît désormais sur votre profil.';
  ELSE
    UPDATE public.profiles SET badge_verified = false WHERE id = v_row.user_id;
    v_title := 'Vérification refusée';
    v_body := 'Motif : ' || trim(_reason) || '. Vous pouvez soumettre à nouveau vos documents depuis la page Vérification.';
  END IF;

  PERFORM public.notify_user(v_row.user_id, 'account', v_title, v_body, '/verification');

  INSERT INTO public.admin_audit_log (admin_id, action, target_id, payload)
  VALUES (auth.uid(), 'identity_' || _decision, v_row.id, jsonb_build_object('user', v_row.user_id, 'reason', trim(_reason)));

  RETURN jsonb_build_object('ok', true, 'status', _decision);
END $$;

REVOKE EXECUTE ON FUNCTION public.submit_identity_verification(text, text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.decide_identity_verification(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_identity_verification(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decide_identity_verification(uuid, text, text) TO authenticated;

-- Stockage PRIVÉ : le membre peut DÉPOSER ses documents dans SON dossier,
-- mais ni lister ni lire le moindre fichier (aucune politique SELECT).
-- Seul le service (liens signés temporaires, 5 min) permet la consultation admin.
INSERT INTO storage.buckets (id, name, public)
VALUES ('identity-docs', 'identity-docs', false)
ON CONFLICT (id) DO UPDATE SET public = false;

DROP POLICY IF EXISTS "Dépôt documents identité par le propriétaire" ON storage.objects;
CREATE POLICY "Dépôt documents identité par le propriétaire" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'identity-docs' AND (storage.foldername(name))[1] = auth.uid()::text);

-- ============================================================================
-- 3. ALERTES ADMINISTRATIVES HORS APPLICATION
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.admin_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('admin_login', 'manual_balance', 'withdrawal_request', 'identity_verification', 'critical_report')),
  title text NOT NULL,
  body text NOT NULL,
  link text,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_admin_alerts_created ON public.admin_alerts(created_at DESC);

ALTER TABLE public.admin_alerts ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.admin_alerts TO authenticated;
GRANT ALL ON public.admin_alerts TO service_role;

-- Visibles UNIQUEMENT par les administrateurs : jamais dans l'app membre ni le fil public.
DROP POLICY IF EXISTS "Admins lisent les alertes" ON public.admin_alerts;
CREATE POLICY "Admins lisent les alertes" ON public.admin_alerts
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

-- Déclencheur : dépôt/ajustement approuvé ( crédit de solde par un admin)
CREATE OR REPLACE FUNCTION public.alert_payment_decision()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public' AS $$
BEGIN
  IF NEW.status = 'approved' AND OLD.status IS DISTINCT FROM 'approved' THEN
    INSERT INTO public.admin_alerts (kind, title, body, link)
    VALUES ('manual_balance',
            'Solde crédité : ' || NEW.amount::text || ' FCFA',
            'Une demande de dépôt vient d''être approuvée (membre ' || NEW.user_id::text || ', référence ' || coalesce(NEW.reference, 'n/a') || '). Vérifiez cette opération.',
            '/admin/payments');
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_alert_payment ON public.payment_requests;
CREATE TRIGGER trg_alert_payment AFTER UPDATE ON public.payment_requests
  FOR EACH ROW EXECUTE FUNCTION public.alert_payment_decision();

-- Déclencheur : demande de retrait de trésorerie
CREATE OR REPLACE FUNCTION public.alert_withdrawal_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public' AS $$
BEGIN
  INSERT INTO public.admin_alerts (kind, title, body, link)
  VALUES ('withdrawal_request',
          'Demande de retrait : ' || NEW.amount::text || ' FCFA',
          'Un membre vient de demander un retrait de ' || NEW.amount::text || ' FCFA. À vérifier avant traitement.',
          '/admin/withdrawals');
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_alert_withdrawal ON public.withdrawal_requests;
CREATE TRIGGER trg_alert_withdrawal AFTER INSERT ON public.withdrawal_requests
  FOR EACH ROW EXECUTE FUNCTION public.alert_withdrawal_request();

-- Déclencheur : nouvelle demande de vérification d'identité
CREATE OR REPLACE FUNCTION public.alert_identity_verification()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public' AS $$
BEGIN
  INSERT INTO public.admin_alerts (kind, title, body, link)
  VALUES ('identity_verification',
          'Nouvelle demande de vérification d''identité',
          'Documents d''identité soumis pour le badge Vérifié (membre ' || NEW.user_id::text || '). À examiner.',
          '/admin/verifications');
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_alert_identity ON public.identity_verifications;
CREATE TRIGGER trg_alert_identity AFTER INSERT ON public.identity_verifications
  FOR EACH ROW EXECUTE FUNCTION public.alert_identity_verification();

-- ============================================================================
-- 4. NOTIFICATIONS MEMBRES SANS DOUBLONS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.notify_user(_user_id UUID, _type TEXT, _title TEXT, _body TEXT, _link TEXT DEFAULT NULL)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id UUID;
BEGIN
  -- Anti-doublon : pas de notification identique pour le même membre en moins de 60 s
  IF EXISTS (
    SELECT 1 FROM public.notifications
     WHERE user_id = _user_id AND type = _type AND title = _title
       AND coalesce(body, '') = coalesce(_body, '')
       AND created_at > now() - interval '60 seconds'
       FOR UPDATE
  ) THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (_user_id, _type, _title, _body, _link)
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

-- ============================================================================
-- 5. FORMATIONS : PAIEMENT VÉRIFIÉ CÔTÉ SERVEUR AVANT DÉBLOCAGE DES LEÇONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.formation_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  formation_id uuid NOT NULL REFERENCES public.formations(id) ON DELETE CASCADE,
  amount numeric(14,2) NOT NULL CHECK (amount >= 0),
  status text NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'refunded')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, formation_id)
);
ALTER TABLE public.formation_orders ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.formation_orders TO authenticated;
GRANT ALL ON public.formation_orders TO service_role;

DROP POLICY IF EXISTS "Acheteur voit ses formations" ON public.formation_orders;
CREATE POLICY "Acheteur voit ses formations" ON public.formation_orders
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

-- RPC d'achat : débit atomique du portefeuille, 80 % au créateur, 20 % à la plateforme.
-- Vérifie le prix RÉEL côté serveur et bloque le double achat (contrainte unique).
CREATE OR REPLACE FUNCTION public.buy_formation(_formation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public' AS $$
DECLARE
  v_buyer uuid := auth.uid();
  v_f public.formations;
  v_price numeric(14,2);
  v_creator_share numeric(14,2);
  v_bal numeric(14,2);
BEGIN
  IF v_buyer IS NULL THEN RAISE EXCEPTION 'Non authentifié'; END IF;

  SELECT * INTO v_f FROM public.formations WHERE id = _formation_id AND statut = 'active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Formation indisponible'; END IF;
  IF v_f.creator_id = v_buyer THEN RAISE EXCEPTION 'Vous êtes l''auteur de cette formation'; END IF;
  IF v_f.gratuite THEN RETURN jsonb_build_object('ok', true, 'free', true); END IF;

  IF EXISTS (SELECT 1 FROM public.formation_orders WHERE user_id = v_buyer AND formation_id = _formation_id AND status = 'paid') THEN
    RETURN jsonb_build_object('ok', true, 'already', true);
  END IF;

  v_price := coalesce(v_f.prix_promo, v_f.prix);
  IF v_price IS NULL OR v_price <= 0 THEN RAISE EXCEPTION 'Prix invalide'; END IF;

  UPDATE public.wallets SET balance = balance - v_price
   WHERE user_id = v_buyer AND balance >= v_price
   RETURNING balance INTO v_bal;
  IF v_bal IS NULL THEN RAISE EXCEPTION 'Solde insuffisant. Rechargez votre portefeuille ADS.'; END IF;

  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description, related_id)
  VALUES (v_buyer, 'formation', 'completed', -v_price, v_bal, 'Achat formation : ' || v_f.titre, v_f.id);

  v_creator_share := round(v_price * 0.80, 2);
  UPDATE public.wallets SET balance = balance + v_creator_share, total_earned = total_earned + v_creator_share
   WHERE user_id = v_f.creator_id;
  INSERT INTO public.wallet_transactions (user_id, type, status, amount, description, related_id)
  VALUES (v_f.creator_id, 'formation_sale', 'completed', v_creator_share, 'Vente formation : ' || v_f.titre, v_f.id);

  UPDATE public.formations SET ventes = ventes + 1 WHERE id = v_f.id;

  INSERT INTO public.formation_orders (user_id, formation_id, amount) VALUES (v_buyer, v_f.id, v_price);

  PERFORM public.notify_user(v_buyer, 'formation', 'Formation débloquée', v_f.titre || ' est maintenant accessible. Bon apprentissage !', '/formations');
  PERFORM public.notify_user(v_f.creator_id, 'formation_sale', 'Nouvelle vente de formation',
                             'Vous venez de vendre « ' || v_f.titre || ' » pour ' || v_price::text || ' FCFA (80 % pour vous).', '/monetisation');

  RETURN jsonb_build_object('ok', true, 'amount', v_price);
END $$;

REVOKE EXECUTE ON FUNCTION public.buy_formation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.buy_formation(uuid) TO authenticated;

-- Accès aux leçons : formation gratuite, créateur, admin, ou achat vérifié en base.
DROP POLICY IF EXISTS "Cours visibles si gratuits" ON public.cours;
DROP POLICY IF EXISTS "Cours selon accès vérifié" ON public.cours;
CREATE POLICY "Cours selon accès vérifié" ON public.cours
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.formations f
             WHERE f.id = cours.formation_id AND f.statut = 'active'
               AND (f.gratuite OR f.creator_id = auth.uid()))
    OR public.is_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.formation_orders o
                WHERE o.formation_id = cours.formation_id
                  AND o.user_id = auth.uid() AND o.status = 'paid')
  );

-- Les créateurs gèrent les leçons de leurs propres formations.
DROP POLICY IF EXISTS "Créateurs gèrent leurs cours" ON public.cours;
CREATE POLICY "Créateurs gèrent leurs cours" ON public.cours
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.formations f WHERE f.id = cours.formation_id AND f.creator_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.formations f WHERE f.id = cours.formation_id AND f.creator_id = auth.uid()));

-- ============================================================================
-- 6. CATALOGUE PUBLIC : uniquement boutiques actives ET approuvées
-- ============================================================================
CREATE OR REPLACE VIEW public.public_catalog AS
SELECT p.id, p.boutique_id, p.seller_id, p.title, p.slug, p.description, p.price, p.currency,
       p.image_url, p.category, p.status, p.featured, p.sales_count, p.created_at
FROM public.products p
JOIN public.boutiques b ON b.id = p.boutique_id
WHERE p.status = 'active' AND b.active = true AND b.status = 'approved';
GRANT SELECT ON public.public_catalog TO anon, authenticated;

-- ============================================================================
-- 7. POLITIQUES RLS : is_admin/has_role réservés aux connectés,
--    lectures visiteurs simples et sûres
-- ============================================================================
-- Annonces : visiteurs = uniquement actives ; connectés = actives + is_admin
DROP POLICY IF EXISTS "active broadcasts read" ON public.admin_broadcasts;
DROP POLICY IF EXISTS "Visiteurs voient les annonces actives" ON public.admin_broadcasts;
DROP POLICY IF EXISTS "Connectés voient annonces actives" ON public.admin_broadcasts;
CREATE POLICY "Visiteurs voient les annonces actives" ON public.admin_broadcasts
  FOR SELECT TO anon USING (active = true);
CREATE POLICY "Connectés voient annonces actives" ON public.admin_broadcasts
  FOR SELECT TO authenticated USING (active = true OR public.is_admin(auth.uid()));

-- Boutiques : visiteurs = actives ET approuvées uniquement ; membres = + leur boutique + admin
DROP POLICY IF EXISTS "Boutiques publiques approuvées" ON public.boutiques;
DROP POLICY IF EXISTS "Visiteurs voient boutiques approuvées" ON public.boutiques;
DROP POLICY IF EXISTS "Membres voient boutiques et la leur" ON public.boutiques;
CREATE POLICY "Visiteurs voient boutiques approuvées" ON public.boutiques
  FOR SELECT TO anon USING (active = true AND status = 'approved');
CREATE POLICY "Membres voient boutiques et la leur" ON public.boutiques
  FOR SELECT TO authenticated
  USING ((active = true AND status = 'approved') OR owner_id = auth.uid() OR public.is_admin(auth.uid()));

-- Réaffirmation anti-auto-validation (dépôts et retraits déclarés) :
-- un membre insère uniquement en « pending », seul un admin peut changer un statut.
DROP POLICY IF EXISTS "users create own payments" ON public.payment_requests;
CREATE POLICY "users create own payments" ON public.payment_requests
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND status = 'pending');

DROP POLICY IF EXISTS "users create own withdrawals" ON public.withdrawal_requests;
CREATE POLICY "users create own withdrawals" ON public.withdrawal_requests
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND status = 'pending');

-- Aucune écriture directe de solde pour un membre : les portefeuilles ne sont
-- lisibles que par leur propriétaire et un admin (aucune politique UPDATE membre).
DROP POLICY IF EXISTS "users see own wallet" ON public.wallets;
CREATE POLICY "users see own wallet" ON public.wallets
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin(auth.uid()));
