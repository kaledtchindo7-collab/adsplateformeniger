
-- 1. FORMATIONS
CREATE TABLE IF NOT EXISTS public.formations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  titre TEXT NOT NULL,
  description TEXT,
  type_fichier TEXT,
  url_stockage TEXT,
  cover_url TEXT,
  prix NUMERIC(14,2) NOT NULL DEFAULT 0,
  prix_promo NUMERIC(14,2),
  countdown_end TIMESTAMPTZ,
  niveau TEXT DEFAULT 'debutant',
  statut TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.formations TO authenticated;
GRANT ALL ON public.formations TO service_role;
ALTER TABLE public.formations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Formations visibles par tous les authentifies" ON public.formations;
CREATE POLICY "Formations visibles par tous les authentifies"
  ON public.formations FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Createurs gerent leurs formations" ON public.formations;
CREATE POLICY "Createurs gerent leurs formations"
  ON public.formations FOR ALL TO authenticated
  USING (auth.uid() = creator_id OR public.is_admin(auth.uid()))
  WITH CHECK (auth.uid() = creator_id OR public.is_admin(auth.uid()));
DROP TRIGGER IF EXISTS trg_formations_updated ON public.formations;
CREATE TRIGGER trg_formations_updated BEFORE UPDATE ON public.formations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. COURS
CREATE TABLE IF NOT EXISTS public.cours (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  formation_id UUID NOT NULL REFERENCES public.formations(id) ON DELETE CASCADE,
  titre TEXT NOT NULL,
  description TEXT,
  url_media TEXT,
  type_fichier TEXT,
  ordre INT NOT NULL DEFAULT 0,
  duree_minutes INT DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cours TO authenticated;
GRANT ALL ON public.cours TO service_role;
ALTER TABLE public.cours ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Cours visibles par tous les authentifies" ON public.cours;
CREATE POLICY "Cours visibles par tous les authentifies"
  ON public.cours FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Createur de formation gere ses cours" ON public.cours;
CREATE POLICY "Createur de formation gere ses cours"
  ON public.cours FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.formations f WHERE f.id = cours.formation_id AND (f.creator_id = auth.uid() OR public.is_admin(auth.uid()))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.formations f WHERE f.id = cours.formation_id AND (f.creator_id = auth.uid() OR public.is_admin(auth.uid()))));
DROP TRIGGER IF EXISTS trg_cours_updated ON public.cours;
CREATE TRIGGER trg_cours_updated BEFORE UPDATE ON public.cours
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. PROGRESSIONS
CREATE TABLE IF NOT EXISTS public.progressions_formations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  formation_id UUID NOT NULL REFERENCES public.formations(id) ON DELETE CASCADE,
  cours_id UUID REFERENCES public.cours(id) ON DELETE CASCADE,
  progression_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  termine BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, formation_id, cours_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.progressions_formations TO authenticated;
GRANT ALL ON public.progressions_formations TO service_role;
ALTER TABLE public.progressions_formations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Utilisateur gere sa progression" ON public.progressions_formations;
CREATE POLICY "Utilisateur gere sa progression"
  ON public.progressions_formations FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP TRIGGER IF EXISTS trg_progressions_updated ON public.progressions_formations;
CREATE TRIGGER trg_progressions_updated BEFORE UPDATE ON public.progressions_formations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. ADS CONNECT POSTS
CREATE TABLE IF NOT EXISTS public.ads_connect_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'annonce',
  titre TEXT,
  contenu TEXT NOT NULL,
  media_url TEXT,
  prix NUMERIC(14,2),
  contact TEXT,
  likes_count INT NOT NULL DEFAULT 0,
  comments_count INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ads_connect_posts TO authenticated;
GRANT ALL ON public.ads_connect_posts TO service_role;
ALTER TABLE public.ads_connect_posts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Posts visibles par tous les authentifies" ON public.ads_connect_posts;
CREATE POLICY "Posts visibles par tous les authentifies"
  ON public.ads_connect_posts FOR SELECT TO authenticated
  USING (status = 'active' OR author_id = auth.uid() OR public.is_admin(auth.uid()));
DROP POLICY IF EXISTS "Authentifies peuvent poster" ON public.ads_connect_posts;
CREATE POLICY "Authentifies peuvent poster"
  ON public.ads_connect_posts FOR INSERT TO authenticated WITH CHECK (auth.uid() = author_id);
DROP POLICY IF EXISTS "Auteur modifie son post" ON public.ads_connect_posts;
CREATE POLICY "Auteur modifie son post"
  ON public.ads_connect_posts FOR UPDATE TO authenticated
  USING (auth.uid() = author_id OR public.is_admin(auth.uid()))
  WITH CHECK (auth.uid() = author_id OR public.is_admin(auth.uid()));
DROP POLICY IF EXISTS "Auteur supprime son post" ON public.ads_connect_posts;
CREATE POLICY "Auteur supprime son post"
  ON public.ads_connect_posts FOR DELETE TO authenticated
  USING (auth.uid() = author_id OR public.is_admin(auth.uid()));
DROP TRIGGER IF EXISTS trg_ads_connect_updated ON public.ads_connect_posts;
CREATE TRIGGER trg_ads_connect_updated BEFORE UPDATE ON public.ads_connect_posts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. ADMIN TOKENS
CREATE TABLE IF NOT EXISTS public.admin_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL UNIQUE,
  label TEXT,
  purpose TEXT NOT NULL DEFAULT 'invite',
  max_uses INT NOT NULL DEFAULT 1,
  uses INT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_tokens TO authenticated;
GRANT ALL ON public.admin_tokens TO service_role;
ALTER TABLE public.admin_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins gerent les tokens" ON public.admin_tokens;
CREATE POLICY "Admins gerent les tokens"
  ON public.admin_tokens FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

-- 6. AUTO-VALIDATION PRODUITS
CREATE OR REPLACE FUNCTION public.auto_activate_product()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status IS NULL OR NEW.status = 'pending' THEN
    NEW.status := 'active';
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_products_auto_activate ON public.products;
CREATE TRIGGER trg_products_auto_activate
  BEFORE INSERT ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.auto_activate_product();
UPDATE public.products SET status = 'active' WHERE status = 'pending';

-- 7. REALTIME (ajout conditionnel)
DO $$
DECLARE t TEXT;
BEGIN
  FOR t IN SELECT unnest(ARRAY['payment_requests','withdrawal_requests','profiles','orders','ads_connect_posts','formations']) LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
