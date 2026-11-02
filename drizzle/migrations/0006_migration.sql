DROP POLICY IF EXISTS "Anyone can view product images" ON storage.objects;
CREATE POLICY "Owners can read their product images" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'product-images' AND owner_id = (select auth.uid()::text));