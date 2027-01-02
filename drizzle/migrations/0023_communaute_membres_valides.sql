-- ============================================================================
-- ADS Niger — Groupe communautaire « façon WhatsApp » (membres validés
-- uniquement). Migration idempotente.
-- Contenu :
--   1. is_validated_member : accès réservé aux comptes status = 'active' ET
--      validated_at non nul (validation après activation payée).
--   2. Tables dédiées community_messages / community_read_state /
--      community_reports : conversations et chat_messages ne sont PAS
--      modifiés (messagerie privée 1-à-1 inchangée).
--   3. get_member_public_profiles : nom, avatar et badge vérifié uniquement —
--      jamais email, téléphone, PIN, solde ni statut interne.
--   4. Bucket privé community-media (JPG/PNG/WEBP, 3 Mo max) : lecture par
--      membres validés, dépôt dans son dossier, URLs signées.
--   5. RLS strictes TO authenticated uniquement (REVOKE ALL FROM anon) :
--      lecture/envoi réservés aux membres validés, suppression douce par
--      l'auteur ou un admin, signalements lisibles/traités par l'admin seul.
--   6. community_messages ajoutée à supabase_realtime (REPLICA IDENTITY FULL).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Fonction d'accès : membre validé = compte actif + validation effectuée.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_validated_member(_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = _user_id
      AND status = 'active'
      AND validated_at IS NOT NULL
  );
$$;
REVOKE ALL ON FUNCTION public.is_validated_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_validated_member(uuid) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Tables dédiées au groupe communautaire.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.community_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text,
  image_path text,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT community_messages_body_or_image CHECK (btrim(body) <> '' OR image_path IS NOT NULL),
  CONSTRAINT community_messages_body_max CHECK (char_length(coalesce(body, '')) <= 2000)
);
CREATE INDEX IF NOT EXISTS community_messages_created_at_idx
  ON public.community_messages (created_at DESC);

CREATE TABLE IF NOT EXISTS public.community_read_state (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.community_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.community_messages(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 500),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (message_id, reporter_id)
);

-- ---------------------------------------------------------------------------
-- 3. Profils publics du groupe : id, nom, avatar, badge — rien d'autre.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_member_public_profiles(_ids uuid[])
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = 'public' AS $$
  SELECT coalesce(
    jsonb_agg(jsonb_build_object(
      'id', p.id,
      'full_name', p.full_name,
      'avatar_url', p.avatar_url,
      'badge_verified', p.badge_verified
    ) ORDER BY p.full_name NULLS LAST),
    '[]'::jsonb
  )
  FROM public.profiles p
  WHERE p.id = ANY (coalesce(_ids, '{}'::uuid[]))
    AND cardinality(coalesce(_ids, '{}'::uuid[])) <= 300;
$$;
REVOKE ALL ON FUNCTION public.get_member_public_profiles(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_member_public_profiles(uuid[]) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Bucket privé community-media : images du groupe (3 Mo, JPG/PNG/WEBP).
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('community-media', 'community-media', false, 3145728,
        ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Groupe : lecture par membres validés" ON storage.objects;
CREATE POLICY "Groupe : lecture par membres validés" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'community-media' AND public.is_validated_member(auth.uid()));

DROP POLICY IF EXISTS "Groupe : dépôt dans son dossier" ON storage.objects;
CREATE POLICY "Groupe : dépôt dans son dossier" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'community-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND public.is_validated_member(auth.uid())
  );

DROP POLICY IF EXISTS "Groupe : suppression auteur ou admin" ON storage.objects;
CREATE POLICY "Groupe : suppression auteur ou admin" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'community-media'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin(auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- 5. RLS strictes : tout est réservé aux utilisateurs authentifiés.
-- ---------------------------------------------------------------------------
ALTER TABLE public.community_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_messages FROM anon;
REVOKE UPDATE, DELETE ON public.community_messages FROM authenticated;
GRANT SELECT, INSERT ON public.community_messages TO authenticated;
GRANT UPDATE (deleted_at, deleted_by) ON public.community_messages TO authenticated;

DROP POLICY IF EXISTS "Membres validés lisent le groupe" ON public.community_messages;
CREATE POLICY "Membres validés lisent le groupe" ON public.community_messages
  FOR SELECT TO authenticated
  USING (public.is_validated_member(auth.uid()) OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Membres validés écrivent en leur nom" ON public.community_messages;
CREATE POLICY "Membres validés écrivent en leur nom" ON public.community_messages
  FOR INSERT TO authenticated
  WITH CHECK (sender_id = auth.uid() AND public.is_validated_member(auth.uid()));

DROP POLICY IF EXISTS "Auteur ou admin supprime (doux)" ON public.community_messages;
CREATE POLICY "Auteur ou admin supprime (doux)" ON public.community_messages
  FOR UPDATE TO authenticated
  USING (sender_id = auth.uid() OR public.is_admin(auth.uid()))
  WITH CHECK (sender_id = auth.uid() OR public.is_admin(auth.uid()));

ALTER TABLE public.community_read_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_read_state FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.community_read_state TO authenticated;

DROP POLICY IF EXISTS "Chacun voit son état de lecture" ON public.community_read_state;
CREATE POLICY "Chacun voit son état de lecture" ON public.community_read_state
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Membre validé suit sa lecture" ON public.community_read_state;
CREATE POLICY "Membre validé suit sa lecture" ON public.community_read_state
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_validated_member(auth.uid()));

DROP POLICY IF EXISTS "Membre validé met à jour sa lecture" ON public.community_read_state;
CREATE POLICY "Membre validé met à jour sa lecture" ON public.community_read_state
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND public.is_validated_member(auth.uid()))
  WITH CHECK (user_id = auth.uid() AND public.is_validated_member(auth.uid()));

ALTER TABLE public.community_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_reports FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.community_reports FROM authenticated;
GRANT SELECT, INSERT ON public.community_reports TO authenticated;
GRANT UPDATE (status) ON public.community_reports TO authenticated;

DROP POLICY IF EXISTS "Membre validé signale un message" ON public.community_reports;
CREATE POLICY "Membre validé signale un message" ON public.community_reports
  FOR INSERT TO authenticated
  WITH CHECK (reporter_id = auth.uid() AND public.is_validated_member(auth.uid()));

DROP POLICY IF EXISTS "Seuls les admins lisent les signalements" ON public.community_reports;
CREATE POLICY "Seuls les admins lisent les signalements" ON public.community_reports
  FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Admin traite un signalement" ON public.community_reports;
CREATE POLICY "Admin traite un signalement" ON public.community_reports
  FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

-- ---------------------------------------------------------------------------
-- 6. Temps réel : le groupe se met à jour en direct pour les membres validés.
-- ---------------------------------------------------------------------------
ALTER TABLE public.community_messages REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'community_messages'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.community_messages;
    END IF;
  END IF;
END $$;
