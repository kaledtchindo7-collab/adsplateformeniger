CREATE OR REPLACE FUNCTION public.decide_account_validation(_user_id uuid, _approve boolean, _reason text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_status public.account_status;
  v_token text := '';
  v_chars text := 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  i int;
  v_cur public.account_status;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'Forbidden'; END IF;

  SELECT status INTO v_cur FROM public.profiles WHERE id = _user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Utilisateur introuvable'; END IF;

  v_status := CASE WHEN _approve THEN 'active'::public.account_status ELSE 'rejected'::public.account_status END;

  UPDATE public.profiles
     SET status = v_status,
         validated_at = CASE WHEN _approve THEN now() ELSE NULL END,
         validated_by = auth.uid(),
         rejection_reason = CASE WHEN _approve THEN NULL ELSE _reason END
   WHERE id = _user_id;

  UPDATE public.account_validations
     SET status = v_status, decided_at = now(), decided_by = auth.uid(), reason = _reason
   WHERE user_id = _user_id;

  IF _approve THEN
    FOR i IN 1..32 LOOP
      v_token := v_token || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    END LOOP;
    INSERT INTO public.access_tokens (token, user_id, created_by)
    VALUES (v_token, _user_id, auth.uid());
    PERFORM public.notify_user(_user_id, 'account', 'Compte validé', 'Votre compte ADS est actif. Bienvenue !', '/dashboard');
  ELSE
    PERFORM public.notify_user(_user_id, 'account', 'Compte refusé', COALESCE(_reason, 'Votre demande a été refusée.'), '/en-attente');
  END IF;

  INSERT INTO public.admin_audit_log (admin_id, action, target_id, payload)
  VALUES (auth.uid(), CASE WHEN _approve THEN 'approve_account' ELSE 'reject_account' END, _user_id,
          jsonb_build_object('reason', _reason));

  RETURN jsonb_build_object('ok', true, 'status', v_status, 'token', NULLIF(v_token, ''));
END; $$;