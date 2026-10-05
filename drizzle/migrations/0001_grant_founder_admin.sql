INSERT INTO public.user_roles (user_id, role) VALUES
 ('9f3e4f4e-98a1-49b6-85cf-501601de624f','admin'),
 ('9f3e4f4e-98a1-49b6-85cf-501601de624f','super_admin')
ON CONFLICT DO NOTHING;
UPDATE public.profiles SET status='active', validated_at=now() WHERE id='9f3e4f4e-98a1-49b6-85cf-501601de624f';
UPDATE public.account_validations SET status='active', decided_at=now() WHERE user_id='9f3e4f4e-98a1-49b6-85cf-501601de624f';