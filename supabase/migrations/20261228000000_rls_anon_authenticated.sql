-- ============================================================================
-- ADS Niger — Séparation stricte des règles visiteurs (anon) et connectés
-- (authenticated) : is_admin() n'est plus jamais appelé dans une règle
-- accessible aux visiteurs. Migration idempotente, sans rétrogradation
-- des boutiques déjà approuvées (aucune modification de données).
-- Tables concernées : products, orders, product_reviews, referrals.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- products : lecture publique simple pour les visiteurs,
-- écritures et vues internes réservées aux connectés.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Produits actifs visibles publiquement" ON public.products;
DROP POLICY IF EXISTS "Vendeurs créent leurs produits" ON public.products;
DROP POLICY IF EXISTS "Vendeurs modifient leurs produits" ON public.products;
DROP POLICY IF EXISTS "Vendeurs suppriment leurs produits" ON public.products;

CREATE POLICY "Visiteurs voient produits actifs" ON public.products
  FOR SELECT TO anon USING (status = 'active');

CREATE POLICY "Membres voient produits selon rôle" ON public.products
  FOR SELECT TO authenticated
  USING (status = 'active' OR seller_id = auth.uid() OR public.is_admin(auth.uid()));

CREATE POLICY "Vendeurs créent leurs produits" ON public.products
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = seller_id);

CREATE POLICY "Vendeurs modifient leurs produits" ON public.products
  FOR UPDATE TO authenticated
  USING (auth.uid() = seller_id OR public.is_admin(auth.uid()))
  WITH CHECK (auth.uid() = seller_id OR public.is_admin(auth.uid()));

CREATE POLICY "Vendeurs suppriment leurs produits" ON public.products
  FOR DELETE TO authenticated
  USING (auth.uid() = seller_id OR public.is_admin(auth.uid()));

-- ----------------------------------------------------------------------------
-- orders : aucune lecture pour les visiteurs.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Parties voient leurs commandes" ON public.orders;
CREATE POLICY "Parties voient leurs commandes" ON public.orders
  FOR SELECT TO authenticated
  USING (auth.uid() IN (buyer_id, seller_id, reseller_id) OR public.is_admin(auth.uid()));

-- ----------------------------------------------------------------------------
-- product_reviews : avis lisibles par tous, gestion réservée aux connectés.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Utilisateurs postent leurs avis" ON public.product_reviews;
DROP POLICY IF EXISTS "Vendeurs répondent, admins modèrent" ON public.product_reviews;
DROP POLICY IF EXISTS "Admins suppriment les avis" ON public.product_reviews;

CREATE POLICY "Utilisateurs postent leurs avis" ON public.product_reviews
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = reviewer_id);

CREATE POLICY "Vendeurs répondent, admins modèrent" ON public.product_reviews
  FOR UPDATE TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.products p
       WHERE p.id = product_id AND p.seller_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.products p
       WHERE p.id = product_id AND p.seller_id = auth.uid()
    )
  );

CREATE POLICY "Admins suppriment les avis" ON public.product_reviews
  FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

-- ----------------------------------------------------------------------------
-- referrals : données de parrainage réservées aux membres concernés et admins.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Voir mes parrainages" ON public.referrals;
CREATE POLICY "Voir mes parrainages" ON public.referrals
  FOR SELECT TO authenticated
  USING (auth.uid() IN (referrer_id, referred_id) OR public.is_admin(auth.uid()));
