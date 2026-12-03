-- Boutiques
ALTER POLICY "Admins gèrent les boutiques" ON public.boutiques TO authenticated;
ALTER POLICY "Boutiques publiques" ON public.boutiques TO authenticated;
CREATE POLICY "Visiteurs voient les boutiques actives" ON public.boutiques FOR SELECT TO anon USING (active = true);

-- Annonces admin
ALTER POLICY "active broadcasts read" ON public.admin_broadcasts TO authenticated;
CREATE POLICY "Visiteurs voient les annonces actives" ON public.admin_broadcasts FOR SELECT TO anon USING (active = true);

-- Produits (anon n'a pas d'accès direct à la table ; lecture publique via products_publics)
ALTER POLICY "Produits actifs visibles publiquement" ON public.products TO authenticated;
ALTER POLICY "Vendeurs suppriment leurs produits" ON public.products TO authenticated;
ALTER POLICY "Vendeurs modifient leurs produits" ON public.products TO authenticated;

-- Autres tables réservées aux comptes connectés
ALTER POLICY "Parties voient leurs commandes" ON public.orders TO authenticated;
ALTER POLICY "Vendeurs répondent, admins modèrent" ON public.product_reviews TO authenticated;
ALTER POLICY "Admins suppriment les avis" ON public.product_reviews TO authenticated;
ALTER POLICY "Voir mes parrainages" ON public.referrals TO authenticated;