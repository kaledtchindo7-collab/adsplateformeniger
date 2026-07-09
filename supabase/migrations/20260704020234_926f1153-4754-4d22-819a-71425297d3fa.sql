
-- Access tokens for one-time login links after admin approves payment
CREATE TABLE IF NOT EXISTS public.access_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  payment_id UUID REFERENCES public.payment_requests(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours'),
  used_at TIMESTAMPTZ,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.access_tokens TO authenticated;
GRANT ALL ON public.access_tokens TO service_role;

ALTER TABLE public.access_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins read tokens" ON public.access_tokens FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));
CREATE POLICY "admins insert tokens" ON public.access_tokens FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "user marks own token used" ON public.access_tokens FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_access_tokens_token ON public.access_tokens(token);
CREATE INDEX IF NOT EXISTS idx_access_tokens_user ON public.access_tokens(user_id, created_at DESC);

-- RPC: approve payment AND issue 32-char access token in one call
CREATE OR REPLACE FUNCTION public.approve_payment_with_token(_payment_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSONB;
  v_user UUID;
  v_token TEXT;
  v_chars TEXT := 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  i INT;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'Forbidden'; END IF;

  v_result := public.approve_payment(_payment_id);
  IF NOT COALESCE((v_result->>'ok')::boolean, false) THEN
    RETURN v_result;
  END IF;

  SELECT user_id INTO v_user FROM public.payment_requests WHERE id = _payment_id;

  v_token := '';
  FOR i IN 1..32 LOOP
    v_token := v_token || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
  END LOOP;

  INSERT INTO public.access_tokens (token, user_id, payment_id, created_by)
  VALUES (v_token, v_user, _payment_id, auth.uid());

  RETURN v_result || jsonb_build_object('token', v_token, 'user_id', v_user);
END; $$;
