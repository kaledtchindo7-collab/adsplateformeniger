-- ============================================================================
-- ADS Niger — Assistant IA persistant. Migration idempotente.
-- Contenu :
--   1. Table dédiée ai_assistant_messages : historique question/réponse par
--      membre, pour retrouver toute sa conversation en revenant sur /assistant.
--   2. RLS stricte : user_id = auth.uid() uniquement, TO authenticated,
--      rien pour anon. Aucune modification ni suppression client : le quota
--      (10 questions) et l'historique ne peuvent pas être contournés.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ai_assistant_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL CHECK (char_length(btrim(content)) > 0 AND char_length(content) <= 8000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_assistant_messages_user_idx
  ON public.ai_assistant_messages (user_id, created_at);

ALTER TABLE public.ai_assistant_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_assistant_messages FROM anon;
REVOKE UPDATE, DELETE ON public.ai_assistant_messages FROM authenticated;
GRANT SELECT, INSERT ON public.ai_assistant_messages TO authenticated;

DROP POLICY IF EXISTS "L'assistant n'est lisible que par son propriétaire" ON public.ai_assistant_messages;
CREATE POLICY "L'assistant n'est lisible que par son propriétaire" ON public.ai_assistant_messages
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "L'assistant enregistre en son nom" ON public.ai_assistant_messages;
CREATE POLICY "L'assistant enregistre en son nom" ON public.ai_assistant_messages
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
