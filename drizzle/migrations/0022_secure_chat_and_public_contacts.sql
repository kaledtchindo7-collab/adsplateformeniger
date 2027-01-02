-- ============================================================================
-- ADS Niger — Profils publics minimaux + messagerie verrouillée + contacts
-- Migration idempotente.
-- Contenu :
--   1. get_public_member_profiles : la messagerie interne peut afficher le nom,
--      l'avatar et le numéro de membre d'un interlocuteur SANS jamais exposer
--      email, téléphone, solde ni rôle (réservée aux utilisateurs authentifiés).
--   2. RLS strictes : conversations et chat_messages accessibles uniquement
--      aux participants (ou admin aal2) ; un membre ne peut modifier que le
--      marquage « lu » de ses conversations.
--   3. Boutiques : le numéro WhatsApp du vendeur n'est plus lisible par les
--      visiteurs (anon). Les clients passent par la messagerie interne ADS.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Profils publics minimaux pour la messagerie (jamais de données privées).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_public_member_profiles(_ids uuid[])
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = 'public'
AS $$
  SELECT coalesce(
    (
      SELECT jsonb_agg(jsonb_build_object(
        'id', p.id,
        'full_name', p.full_name,
        'avatar_url', p.avatar_url,
        'member_number', p.member_number
      ) ORDER BY p.member_number)
      FROM public.profiles p
      JOIN (SELECT DISTINCT unnest(_ids) AS id LIMIT 300) i ON i.id = p.id
    ),
    '[]'::jsonb
  );
$$;

REVOKE ALL ON FUNCTION public.get_public_member_profiles(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_public_member_profiles(uuid[]) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Messagerie : accès strict aux participants (ou administrateur aal2).
--    Règles additives et idempotentes : elles resserrent l'accès sans casser
--    les usages légitimes (création de conversation via la RPC dédiée).
-- ---------------------------------------------------------------------------
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "participants lisent la conversation" ON public.conversations;
CREATE POLICY "participants lisent la conversation" ON public.conversations
  FOR SELECT TO authenticated
  USING (auth.uid() IN (user_a_id, user_b_id) OR public.is_admin(auth.uid()));

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "participants lisent les messages" ON public.chat_messages;
CREATE POLICY "participants lisent les messages" ON public.chat_messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = chat_messages.conversation_id
        AND auth.uid() IN (c.user_a_id, c.user_b_id)
    )
    OR public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "auteur envoie un message de sa conversation" ON public.chat_messages;
CREATE POLICY "auteur envoie un message de sa conversation" ON public.chat_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
        AND auth.uid() IN (c.user_a_id, c.user_b_id)
    )
  );

-- Un participant ne peut modifier QUE le marquage « lu » (colonne restreinte).
DROP POLICY IF EXISTS "participant marque les messages comme lus" ON public.chat_messages;
CREATE POLICY "participant marque les messages comme lus" ON public.chat_messages
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = chat_messages.conversation_id
        AND auth.uid() IN (c.user_a_id, c.user_b_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = chat_messages.conversation_id
        AND auth.uid() IN (c.user_a_id, c.user_b_id)
    )
  );

REVOKE UPDATE ON public.chat_messages FROM authenticated;
GRANT UPDATE (read_at) ON public.chat_messages TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Boutiques : le numéro WhatsApp du vendeur devient invisible pour les
--    visiteurs (anon). Les échanges passent par la messagerie interne ADS.
--    (Le propriétaire connecté continue de lire et modifier sa boutique.)
-- ---------------------------------------------------------------------------
REVOKE SELECT (whatsapp) ON public.boutiques FROM anon;
