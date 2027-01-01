CREATE TABLE public.login_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email_hash text NOT NULL,
  ip_hash text NOT NULL,
  failed_attempts integer NOT NULL DEFAULT 0,
  first_failed_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (email_hash, ip_hash)
);

GRANT ALL ON public.login_attempts TO service_role;
ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.login_attempts IS 'Compteur privé des échecs de connexion. Aucun accès direct anon ou authenticated.';

CREATE OR REPLACE FUNCTION public.check_login_allowed(_email text, _ip text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_row public.login_attempts;
  v_email_hash text := encode(extensions.digest(lower(trim(_email)), 'sha256'), 'hex');
  v_ip_hash text := encode(extensions.digest(trim(_ip), 'sha256'), 'hex');
BEGIN
  SELECT * INTO v_row
  FROM public.login_attempts
  WHERE email_hash = v_email_hash AND ip_hash = v_ip_hash;

  IF v_row.locked_until IS NOT NULL AND v_row.locked_until > now() THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'retry_after', GREATEST(1, ceil(extract(epoch FROM (v_row.locked_until - now())))::integer),
      'locked_until', v_row.locked_until
    );
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'remaining', GREATEST(0, 5 - COALESCE(v_row.failed_attempts, 0))
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.record_login_failure(_email text, _ip text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_row public.login_attempts;
  v_email_hash text := encode(extensions.digest(lower(trim(_email)), 'sha256'), 'hex');
  v_ip_hash text := encode(extensions.digest(trim(_ip), 'sha256'), 'hex');
BEGIN
  INSERT INTO public.login_attempts (
    email_hash, ip_hash, failed_attempts, first_failed_at, locked_until, updated_at
  )
  VALUES (v_email_hash, v_ip_hash, 1, now(), NULL, now())
  ON CONFLICT (email_hash, ip_hash) DO UPDATE SET
    failed_attempts = CASE
      WHEN public.login_attempts.locked_until > now() THEN public.login_attempts.failed_attempts
      WHEN public.login_attempts.first_failed_at < now() - interval '15 minutes' THEN 1
      ELSE public.login_attempts.failed_attempts + 1
    END,
    first_failed_at = CASE
      WHEN public.login_attempts.locked_until > now() THEN public.login_attempts.first_failed_at
      WHEN public.login_attempts.first_failed_at < now() - interval '15 minutes' THEN now()
      ELSE public.login_attempts.first_failed_at
    END,
    locked_until = CASE
      WHEN public.login_attempts.locked_until > now() THEN public.login_attempts.locked_until
      WHEN public.login_attempts.first_failed_at < now() - interval '15 minutes' THEN NULL
      WHEN public.login_attempts.failed_attempts + 1 >= 5 THEN now() + interval '15 minutes'
      ELSE NULL
    END,
    updated_at = now()
  RETURNING * INTO v_row;

  DELETE FROM public.login_attempts WHERE updated_at < now() - interval '1 day';

  IF v_row.locked_until IS NOT NULL AND v_row.locked_until > now() THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'retry_after', GREATEST(1, ceil(extract(epoch FROM (v_row.locked_until - now())))::integer),
      'locked_until', v_row.locked_until
    );
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'remaining', GREATEST(0, 5 - v_row.failed_attempts),
    'failed_attempts', v_row.failed_attempts
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.record_login_success(_email text, _ip text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  DELETE FROM public.login_attempts
  WHERE email_hash = encode(extensions.digest(lower(trim(_email)), 'sha256'), 'hex')
    AND ip_hash = encode(extensions.digest(trim(_ip), 'sha256'), 'hex');
  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.check_login_allowed(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_login_failure(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_login_success(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_login_allowed(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_login_failure(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_login_success(text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('admin', 'super_admin')
  )
  AND COALESCE(auth.jwt() ->> 'aal', '') = 'aal2'
$$;

REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "admins manage roles" ON public.user_roles;
CREATE POLICY "admins manage roles" ON public.user_roles
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin') AND public.is_admin(auth.uid()))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin') AND public.is_admin(auth.uid()));