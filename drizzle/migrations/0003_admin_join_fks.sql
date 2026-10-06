DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['wallets','user_roles','payment_requests','withdrawal_requests','account_validations'] LOOP
    IF to_regclass('public.'||t) IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = t||'_user_id_profiles_fkey') THEN
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE NOT VALID', t, t||'_user_id_profiles_fkey');
    END IF;
  END LOOP;
END $$;
NOTIFY pgrst, 'reload schema';