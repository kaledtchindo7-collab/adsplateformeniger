
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  is_founder BOOLEAN := lower(NEW.email) = 'khaled227@ads-platform.com';
BEGIN
  INSERT INTO public.profiles (id, full_name, phone, country, status, validated_at)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data ->> 'full_name',
    NEW.raw_user_meta_data ->> 'phone',
    NEW.raw_user_meta_data ->> 'country',
    CASE WHEN is_founder THEN 'active'::public.account_status ELSE 'pending'::public.account_status END,
    CASE WHEN is_founder THEN now() ELSE NULL END
  );

  INSERT INTO public.account_validations (user_id, status, decided_at)
  VALUES (
    NEW.id,
    CASE WHEN is_founder THEN 'active'::public.account_status ELSE 'pending'::public.account_status END,
    CASE WHEN is_founder THEN now() ELSE NULL END
  );

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user');
  IF is_founder THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin');
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin');
  END IF;

  RETURN NEW;
END; $$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
