DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

INSERT INTO public.profiles (id, full_name, phone, country, status)
SELECT u.id, u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'phone', u.raw_user_meta_data->>'country', 'pending'::public.account_status
FROM auth.users u WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = u.id);

INSERT INTO public.account_validations (user_id, status)
SELECT u.id, 'pending'::public.account_status FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.account_validations v WHERE v.user_id = u.id);

INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'user' FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id AND r.role = 'user');

INSERT INTO public.wallets (user_id) SELECT id FROM auth.users ON CONFLICT DO NOTHING;
INSERT INTO public.user_stats (user_id) SELECT id FROM auth.users ON CONFLICT DO NOTHING;