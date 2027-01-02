-- ============================================================================
-- ADS Niger — Unicité du numéro de téléphone à l'inscription. Migration
-- idempotente.
-- Contenu :
--   1. normalize_phone : nettoyage systématique au format E.164
--      (+indicatif puis chiffres uniquement, ex. +227XXXXXXXX) — utilisé par
--      l'inscription, la base et le contrôle d'unicité.
--   2. Nettoyage des numéros existants (normalisation) puis résolution des
--      doublons SANS casser les comptes : le numéro reste sur le compte le
--      plus ancien, il est retiré (NULL) aux autres — la connexion par email
--      et tous les parcours existants restent intacts.
--   3. Index unique partiel sur le numéro normalisé + trigger de
--      normalisation : toute nouvelle écriture est au format E.164 et unique.
--   4. RPC is_phone_taken : contrôle préalable au signUp. Renvoie UNIQUEMENT
--      un booléen — jamais l'email ni le nom du compte existant.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Normalisation E.164 (identique côté client : src/lib/phone.ts).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.normalize_phone(_phone text)
RETURNS text
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  v_digits text;
  v_local text;
  v_intl boolean;
BEGIN
  IF _phone IS NULL THEN RETURN NULL; END IF;
  v_digits := regexp_replace(_phone, '[^0-9]', '', 'g');
  IF v_digits = '' THEN RETURN NULL; END IF;
  v_intl := _phone ~ '^\s*\+' OR (v_digits LIKE '00%' AND _phone !~ '^\s*\+');
  IF v_digits LIKE '00%' AND _phone !~ '^\s*\+' THEN
    v_digits := substr(v_digits, 3);
  END IF;
  IF NOT v_intl THEN
    -- Numéro national (sans indicatif) : indicatif Niger par défaut.
    v_local := regexp_replace(v_digits, '^0+', '');
    IF length(v_local) = 8 THEN
      v_digits := '227' || v_local;
    END IF;
  END IF;
  IF v_digits ~ '^[1-9][0-9]{7,14}$' THEN
    RETURN '+' || v_digits;
  END IF;
  RETURN NULL;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Nettoyage : normalisation, puis doublons résolus vers le compte le plus
--    ancien (les autres perdent le numéro, jamais leur compte).
-- ---------------------------------------------------------------------------
UPDATE public.profiles
SET phone = public.normalize_phone(phone)
WHERE phone IS NOT NULL
  AND public.normalize_phone(phone) IS DISTINCT FROM phone;

UPDATE public.profiles p
SET phone = NULL
WHERE p.phone IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.profiles q
    WHERE q.phone = p.phone
      AND q.id <> p.id
      AND (q.created_at, q.id) < (p.created_at, p.id)
  );

-- ---------------------------------------------------------------------------
-- 3. Unicité : index unique partiel + normalisation automatique à l'écriture.
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS profiles_phone_e164_unique
  ON public.profiles (phone)
  WHERE phone IS NOT NULL;

CREATE OR REPLACE FUNCTION public.profiles_normalize_phone()
RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.phone IS NOT NULL THEN
    NEW.phone := public.normalize_phone(NEW.phone);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS profiles_phone_normalized ON public.profiles;
CREATE TRIGGER profiles_phone_normalized
BEFORE INSERT OR UPDATE OF phone ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.profiles_normalize_phone();

-- ---------------------------------------------------------------------------
-- 4. Contrôle préalable au signUp : booléen strict, aucune donnée exposée.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_phone_taken(_phone text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE _phone IS NOT NULL
      AND phone IS NOT NULL
      AND phone = public.normalize_phone(_phone)
  );
$$;
REVOKE ALL ON FUNCTION public.is_phone_taken(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_phone_taken(text) TO anon, authenticated;
