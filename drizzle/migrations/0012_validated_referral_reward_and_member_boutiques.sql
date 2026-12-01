CREATE OR REPLACE FUNCTION public.ensure_member_boutique(_user_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_id uuid; v_name text; v_slug text;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('boutique:' || _user_id::text));
 SELECT id INTO v_id FROM public.boutiques WHERE owner_id=_user_id ORDER BY created_at,id LIMIT 1;
 IF v_id IS NOT NULL THEN RETURN v_id; END IF;
 SELECT coalesce(nullif(trim(full_name),''),'Vendeur ADS') INTO v_name FROM public.profiles WHERE id=_user_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Membre introuvable'; END IF;
 v_slug := coalesce(nullif(trim(both '-' from lower(regexp_replace(v_name,'[^a-zA-Z0-9]+','-','g'))),''),'boutique') || '-' || replace(_user_id::text,'-','');
 INSERT INTO public.boutiques(slug,name,owner_id,active,featured,sort_order) VALUES(v_slug,'Boutique '||v_name,_user_id,true,false,100) RETURNING id INTO v_id;
 RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.ensure_member_boutique(uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.ensure_my_boutique() RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Non connecté'; END IF;
 RETURN public.ensure_member_boutique(auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.ensure_my_boutique() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ensure_my_boutique() TO authenticated;
CREATE OR REPLACE FUNCTION public.create_member_boutique() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN PERFORM public.ensure_member_boutique(NEW.id); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.create_member_boutique() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER profiles_create_boutique AFTER INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.create_member_boutique();
DO $$ DECLARE r record; BEGIN FOR r IN SELECT id FROM public.profiles LOOP PERFORM public.ensure_member_boutique(r.id); END LOOP; END $$;
CREATE OR REPLACE FUNCTION public.protect_referral_identity() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.referred_by IS DISTINCT FROM OLD.referred_by OR NEW.referral_code IS DISTINCT FROM OLD.referral_code THEN RAISE EXCEPTION 'Le parrainage ne peut pas être modifié après inscription'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER profiles_protect_referral BEFORE UPDATE OF referred_by,referral_code ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.protect_referral_identity();
CREATE OR REPLACE FUNCTION public.credit_validated_referral() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_ref public.referrals; v_balance numeric;
BEGIN
 IF NEW.status <> 'active' OR OLD.status = 'active' THEN RETURN NEW; END IF;
 SELECT * INTO v_ref FROM public.referrals WHERE referred_id=NEW.id FOR UPDATE;
 IF NOT FOUND OR v_ref.reward_paid OR v_ref.referrer_id=NEW.id THEN RETURN NEW; END IF;
 UPDATE public.referrals SET reward_amount=500,reward_paid=true,paid_at=now() WHERE id=v_ref.id;
 INSERT INTO public.wallets(user_id) VALUES(v_ref.referrer_id) ON CONFLICT(user_id) DO NOTHING;
 UPDATE public.wallets SET balance=balance+500,total_earned=total_earned+500 WHERE user_id=v_ref.referrer_id RETURNING balance INTO v_balance;
 INSERT INTO public.wallet_transactions(user_id,type,status,amount,balance_after,description,related_id) VALUES(v_ref.referrer_id,'referral','completed',500,v_balance,'Commission parrainage : inscription validée',v_ref.id);
 UPDATE public.user_stats SET active_referrals=active_referrals+1,total_earned=total_earned+500,updated_at=now() WHERE user_id=v_ref.referrer_id;
 PERFORM public.notify_user(v_ref.referrer_id,'referral','Commission de parrainage reçue','Une inscription affiliée a été validée : +500 FCFA sur votre portefeuille.','/parrainage');
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.credit_validated_referral() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER profiles_credit_referral AFTER UPDATE OF status ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.credit_validated_referral();
GRANT SELECT ON public.boutiques TO anon,authenticated;
GRANT ALL ON public.boutiques TO service_role;