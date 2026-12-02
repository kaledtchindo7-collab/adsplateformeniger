ALTER TABLE public.boutiques ADD COLUMN IF NOT EXISTS whatsapp text, ADD COLUMN IF NOT EXISTS city text, ADD COLUMN IF NOT EXISTS logo_url text;
GRANT SELECT ON public.boutiques TO anon, authenticated;
GRANT UPDATE(name,description,whatsapp,city,logo_url) ON public.boutiques TO authenticated;
GRANT ALL ON public.boutiques TO service_role;
CREATE POLICY "Owner reads own shop" ON public.boutiques FOR SELECT TO authenticated USING (owner_id=auth.uid());
CREATE POLICY "Owner edits own shop presentation" ON public.boutiques FOR UPDATE TO authenticated USING (owner_id=auth.uid()) WITH CHECK (owner_id=auth.uid());
CREATE OR REPLACE FUNCTION public.bind_product_to_seller_shop() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.boutique_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.boutiques WHERE id=NEW.boutique_id AND owner_id=NEW.seller_id) THEN
  NEW.boutique_id := public.ensure_member_boutique(NEW.seller_id);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER bind_product_shop BEFORE INSERT OR UPDATE OF boutique_id,seller_id ON public.products FOR EACH ROW EXECUTE FUNCTION public.bind_product_to_seller_shop();
UPDATE public.products p SET boutique_id=public.ensure_member_boutique(p.seller_id) WHERE p.boutique_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.boutiques b WHERE b.id=p.boutique_id AND b.owner_id=p.seller_id);