ALTER TABLE public.formations
  ADD COLUMN IF NOT EXISTS reference text,
  ADD COLUMN IF NOT EXISTS description_courte text,
  ADD COLUMN IF NOT EXISTS categorie text,
  ADD COLUMN IF NOT EXISTS langue text DEFAULT 'fr',
  ADD COLUMN IF NOT EXISTS duree_estimee text,
  ADD COLUMN IF NOT EXISTS content_name text,
  ADD COLUMN IF NOT EXISTS content_size bigint,
  ADD COLUMN IF NOT EXISTS content_path text,
  ADD COLUMN IF NOT EXISTS cover_path text,
  ADD COLUMN IF NOT EXISTS vues integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ventes integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gratuite boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS formations_reference_uidx ON public.formations (reference) WHERE reference IS NOT NULL;

-- Storage policies for the private 'formations' bucket: owner folder = first path segment
CREATE POLICY "formations_storage_owner_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'formations' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "formations_storage_owner_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'formations' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "formations_storage_owner_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'formations' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "formations_storage_owner_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'formations' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin(auth.uid())));