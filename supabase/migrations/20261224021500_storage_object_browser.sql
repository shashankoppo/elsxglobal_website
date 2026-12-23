-- Object storage console: tenant-unique bucket names, region repair,
-- and a private platform file-store bucket for portal uploads.

UPDATE public.cloud_storage_buckets
SET region = CASE
  WHEN region ILIKE '%frankfurt%' OR region ILIKE '%eu%west%' THEN 'eu_west_frankfurt'
  WHEN region ILIKE '%virginia%' OR region ILIKE '%us%east%' THEN 'us_east_virginia'
  WHEN region ILIKE '%anycast%' OR region ILIKE '%auto%' THEN 'auto_anycast'
  ELSE 'ap_south_mumbai'
END
WHERE region IS NULL
   OR region NOT IN ('auto_anycast', 'ap_south_mumbai', 'eu_west_frankfurt', 'us_east_virginia');

ALTER TABLE public.cloud_storage_buckets DROP CONSTRAINT IF EXISTS cloud_storage_buckets_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_cloud_storage_buckets_tenant_name
  ON public.cloud_storage_buckets (tenant_id, name);

DROP POLICY IF EXISTS "Tenants manage own storage_buckets" ON public.cloud_storage_buckets;
CREATE POLICY "Tenants manage own storage_buckets" ON public.cloud_storage_buckets
  FOR ALL TO authenticated
  USING (tenant_id = auth.uid()::text)
  WITH CHECK (tenant_id = auth.uid()::text);

DROP POLICY IF EXISTS "Tenants manage own storage_objects" ON public.cloud_storage_objects;
CREATE POLICY "Tenants manage own storage_objects" ON public.cloud_storage_objects
  FOR ALL TO authenticated
  USING (tenant_id = auth.uid()::text)
  WITH CHECK (tenant_id = auth.uid()::text);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    INSERT INTO storage.buckets (id, name, public)
    VALUES ('vaulthost-objects', 'vaulthost-objects', false)
    ON CONFLICT (id) DO NOTHING;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'objects'
  ) THEN
    DROP POLICY IF EXISTS "tenant_vaulthost_objects_select" ON storage.objects;
    CREATE POLICY "tenant_vaulthost_objects_select" ON storage.objects
      FOR SELECT TO authenticated
      USING (
        bucket_id = 'vaulthost-objects'
        AND split_part(name, '/', 1) = auth.uid()::text
      );

    DROP POLICY IF EXISTS "tenant_vaulthost_objects_insert" ON storage.objects;
    CREATE POLICY "tenant_vaulthost_objects_insert" ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'vaulthost-objects'
        AND split_part(name, '/', 1) = auth.uid()::text
      );

    DROP POLICY IF EXISTS "tenant_vaulthost_objects_update" ON storage.objects;
    CREATE POLICY "tenant_vaulthost_objects_update" ON storage.objects
      FOR UPDATE TO authenticated
      USING (
        bucket_id = 'vaulthost-objects'
        AND split_part(name, '/', 1) = auth.uid()::text
      )
      WITH CHECK (
        bucket_id = 'vaulthost-objects'
        AND split_part(name, '/', 1) = auth.uid()::text
      );

    DROP POLICY IF EXISTS "tenant_vaulthost_objects_delete" ON storage.objects;
    CREATE POLICY "tenant_vaulthost_objects_delete" ON storage.objects
      FOR DELETE TO authenticated
      USING (
        bucket_id = 'vaulthost-objects'
        AND split_part(name, '/', 1) = auth.uid()::text
      );
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
