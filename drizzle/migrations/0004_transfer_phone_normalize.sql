CREATE OR REPLACE FUNCTION public.transfer_funds(_recipient text, _amount numeric)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_sender uuid := auth.uid(); v_recipient uuid; v_fee numeric; v_net numeric;
  v_sender_bal numeric; v_recipient_bal numeric; v_sender_name text; v_digits text;
BEGIN
  IF v_sender IS NULL THEN RAISE EXCEPTION 'Non connecté'; END IF;
  IF _amount < 1000 THEN RAISE EXCEPTION 'Montant minimum: 1000 FCFA'; END IF;
  IF trim(_recipient) ~ '@' THEN
    SELECT id INTO v_recipient FROM auth.users WHERE lower(email) = lower(trim(_recipient)) LIMIT 1;
  ELSE
    v_digits := right(regexp_replace(_recipient, '\D', '', 'g'), 8);
    IF length(v_digits) < 8 THEN RAISE EXCEPTION 'Numéro invalide (8 chiffres)'; END IF;
    SELECT id INTO v_recipient FROM public.profiles
      WHERE right(regexp_replace(coalesce(phone,''), '\D', '', 'g'), 8) = v_digits LIMIT 1;
  END IF;
  IF v_recipient IS NULL THEN RAISE EXCEPTION 'Destinataire introuvable'; END IF;
  IF v_recipient = v_sender THEN RAISE EXCEPTION 'Transfert vers soi-même impossible'; END IF;
  v_fee := round(_amount * 0.01, 2); v_net := _amount - v_fee;
  UPDATE public.wallets SET balance = balance - _amount
    WHERE user_id = v_sender AND balance >= _amount RETURNING balance INTO v_sender_bal;
  IF v_sender_bal IS NULL THEN RAISE EXCEPTION 'Solde insuffisant'; END IF;
  UPDATE public.wallets SET balance = balance + v_net, total_earned = total_earned + v_net
    WHERE user_id = v_recipient RETURNING balance INTO v_recipient_bal;
  IF v_recipient_bal IS NULL THEN
    INSERT INTO public.wallets (user_id, balance, total_earned) VALUES (v_recipient, v_net, v_net)
      RETURNING balance INTO v_recipient_bal;
  END IF;
  SELECT full_name INTO v_sender_name FROM public.profiles WHERE id = v_sender;
  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description)
    VALUES (v_sender, 'adjustment', 'completed', -_amount, v_sender_bal, 'Transfert envoyé (frais ' || v_fee || ')');
  INSERT INTO public.wallet_transactions (user_id, type, status, amount, balance_after, description)
    VALUES (v_recipient, 'adjustment', 'completed', v_net, v_recipient_bal, 'Transfert reçu de ' || COALESCE(v_sender_name, 'utilisateur'));
  PERFORM public.notify_user(v_recipient, 'transfer', 'Transfert reçu', 'Vous avez reçu ' || v_net || ' FCFA', '/wallet');
  RETURN jsonb_build_object('ok', true, 'balance', v_sender_bal, 'fee', v_fee, 'net', v_net);
END; $function$;