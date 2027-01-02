-- ============================================================================
-- ADS Niger — Groupe communautaire professionnel (montée en gamme de 0023).
-- Migration idempotente : complète 0023 sans le modifier.
-- Contenu :
--   1. Photos du groupe jusqu'à 5 Mo (bucket privé community-media).
--   2. Réponses : chaque message peut citer un message précédent.
--   3. community_settings : mode « annonces seulement » (admin).
--   4. community_pins : annonces épinglées par l'admin.
--   5. community_suspensions : suspension d'un membre par l'admin
--      (jamais d'admin sur admin) — l'accès au groupe est perdu.
--   6. community_charter : charte courte acceptée avant le premier message.
--   7. is_validated_member : actif + validé + NON suspendu.
--   8. Envoi : charte acceptée + mode annonces respecté (l'admin passe).
--   9. Anti-spam côté base : 1 message toutes les 2 secondes maximum.
--  10. RPC : nombre réel de membres + non lus du groupe pour le badge.
--  11. Nouvelles tables dans supabase_realtime (modération en direct).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Photos : 5 Mo maximum (au lieu de 3).
-- ---------------------------------------------------------------------------
UPDATE storage.buckets
   SET file_size_limit = 5242880
 WHERE id = 'community-media';

-- ---------------------------------------------------------------------------
-- 2. Réponses à un message précis.
-- ---------------------------------------------------------------------------
ALTER TABLE public.community_messages
  ADD COLUMN IF NOT EXISTS reply_to_message_id uuid
  REFERENCES public.community_messages(id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------------
-- 3. Réglage du groupe : mode « annonces seulement » (ligne unique id = 1).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.community_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  announcements_only boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.community_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 4. Annonces épinglées (admin uniquement).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.community_pins (
  message_id uuid PRIMARY KEY REFERENCES public.community_messages(id) ON DELETE CASCADE,
  pinned_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 5. Suspensions de membres : l'accès au groupe est perdu jusqu'à réintégration.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.community_suspensions (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text,
  suspended_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  suspended_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 6. Charte acceptée avant le premier message (conservée, non révocable).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.community_charter (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  accepted_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 7. Membre validé = compte actif + validation effectuée + NON suspendu.
--    Les politiques de 0023 (lecture, envoi, bucket, temps réel) s'appuient
--    toutes sur cette fonction : la suspension ferme tout, côté base.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_validated_member(_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = _user_id
      AND status = 'active'
      AND validated_at IS NOT NULL
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.community_suspensions
    WHERE user_id = _user_id
  );
$$;
REVOKE ALL ON FUNCTION public.is_validated_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_validated_member(uuid) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 8. Envoi : charte acceptée + mode annonces respecté (l'admin passe toujours).
--    Remplace la politique de 0023 (le reste est inchangé).
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Membres validés écrivent en leur nom" ON public.community_messages;
CREATE POLICY "Membres validés écrivent en leur nom" ON public.community_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND public.is_validated_member(auth.uid())
    AND (
      public.is_admin(auth.uid())
      OR EXISTS (
        SELECT 1 FROM public.community_charter c
        WHERE c.user_id = auth.uid()
      )
    )
    AND (
      public.is_admin(auth.uid())
      OR NOT EXISTS (
        SELECT 1 FROM public.community_settings s
        WHERE s.announcements_only
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 9. Anti-spam côté base : un message toutes les 2 secondes maximum.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.community_messages_antispam()
RETURNS trigger
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = 'public' AS $$
DECLARE
  v_last timestamptz;
BEGIN
  SELECT max(created_at) INTO v_last
  FROM public.community_messages
  WHERE sender_id = NEW.sender_id;
  IF v_last IS NOT NULL AND now() - v_last < interval '2 seconds' THEN
    RAISE EXCEPTION 'Patientez quelques secondes entre deux messages (limite anti-spam).'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS community_messages_antispam ON public.community_messages;
CREATE TRIGGER community_messages_antispam
  BEFORE INSERT ON public.community_messages
  FOR EACH ROW EXECUTE FUNCTION public.community_messages_antispam();

-- ---------------------------------------------------------------------------
-- 10. RLS des nouvelles tables — TO authenticated uniquement (rien pour anon).
-- ---------------------------------------------------------------------------
ALTER TABLE public.community_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_settings FROM anon;
GRANT SELECT ON public.community_settings TO authenticated;
GRANT UPDATE (announcements_only, updated_by, updated_at)
  ON public.community_settings TO authenticated;

DROP POLICY IF EXISTS "Membres du groupe lisent le réglage" ON public.community_settings;
CREATE POLICY "Membres du groupe lisent le réglage" ON public.community_settings
  FOR SELECT TO authenticated
  USING (public.is_validated_member(auth.uid()) OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Admin règle le mode annonces" ON public.community_settings;
CREATE POLICY "Admin règle le mode annonces" ON public.community_settings
  FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

ALTER TABLE public.community_pins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_pins FROM anon;
GRANT SELECT, INSERT, DELETE ON public.community_pins TO authenticated;

DROP POLICY IF EXISTS "Membres du groupe lisent les annonces épinglées" ON public.community_pins;
CREATE POLICY "Membres du groupe lisent les annonces épinglées" ON public.community_pins
  FOR SELECT TO authenticated
  USING (public.is_validated_member(auth.uid()) OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Admin épingle une annonce" ON public.community_pins;
CREATE POLICY "Admin épingle une annonce" ON public.community_pins
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Admin retire une annonce épinglée" ON public.community_pins;
CREATE POLICY "Admin retire une annonce épinglée" ON public.community_pins
  FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

ALTER TABLE public.community_suspensions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_suspensions FROM anon;
GRANT SELECT, INSERT, DELETE ON public.community_suspensions TO authenticated;

DROP POLICY IF EXISTS "Chacun voit sa propre suspension" ON public.community_suspensions;
CREATE POLICY "Chacun voit sa propre suspension" ON public.community_suspensions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Admin suspend un membre, jamais un admin" ON public.community_suspensions;
CREATE POLICY "Admin suspend un membre, jamais un admin" ON public.community_suspensions
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()) AND NOT public.is_admin(user_id));

DROP POLICY IF EXISTS "Admin lève une suspension" ON public.community_suspensions;
CREATE POLICY "Admin lève une suspension" ON public.community_suspensions
  FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

ALTER TABLE public.community_charter ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_charter FROM anon;
REVOKE UPDATE, DELETE ON public.community_charter FROM authenticated;
GRANT SELECT, INSERT ON public.community_charter TO authenticated;

DROP POLICY IF EXISTS "Chacun voit son acceptation de charte" ON public.community_charter;
CREATE POLICY "Chacun voit son acceptation de charte" ON public.community_charter
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Membre validé accepte la charte en son nom" ON public.community_charter;
CREATE POLICY "Membre validé accepte la charte en son nom" ON public.community_charter
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_validated_member(auth.uid()));

-- ---------------------------------------------------------------------------
-- 11. RPC : nombre réel de membres + non lus du groupe (badge « Messages »).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_community_member_count()
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = 'public' AS $$
  SELECT count(*)::int
  FROM public.profiles p
  WHERE p.status = 'active'
    AND p.validated_at IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.community_suspensions s WHERE s.user_id = p.id
    );
$$;
REVOKE ALL ON FUNCTION public.get_community_member_count() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_community_member_count() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.count_my_community_unread()
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = 'public' AS $$
  SELECT CASE
    WHEN public.is_validated_member(auth.uid()) THEN (
      SELECT count(*)::int
      FROM public.community_messages m
      WHERE m.deleted_at IS NULL
        AND m.sender_id <> auth.uid()
        AND m.created_at > coalesce(
          (SELECT r.last_read_at
             FROM public.community_read_state r
            WHERE r.user_id = auth.uid()),
          '-infinity'::timestamptz
        )
    )
    ELSE 0
  END;
$$;
REVOKE ALL ON FUNCTION public.count_my_community_unread() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.count_my_community_unread() TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 12. Temps réel : la modération (épinglage, réglages, suspensions) arrive
--     en direct. REPLICA IDENTITY FULL pour recevoir les enregistrements.
-- ---------------------------------------------------------------------------
ALTER TABLE public.community_pins REPLICA IDENTITY FULL;
ALTER TABLE public.community_settings REPLICA IDENTITY FULL;
ALTER TABLE public.community_suspensions REPLICA IDENTITY FULL;

DO $$
DECLARE
  t text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH t IN ARRAY ARRAY['community_pins', 'community_settings', 'community_suspensions'] LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = t
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
      END IF;
    END LOOP;
  END IF;
END $$;
