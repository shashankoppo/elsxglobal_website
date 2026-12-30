-- Revision clocks and grants for catalog sync on this deployment.
ALTER TABLE public.cloud_catalog_resources
  ADD COLUMN IF NOT EXISTS revision BIGINT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS actor_id UUID;

ALTER TABLE public.cloud_catalog_state
  ADD COLUMN IF NOT EXISTS revision BIGINT NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cloud_catalog_resources_user_id_fkey'
  ) THEN
    ALTER TABLE public.cloud_catalog_resources
      ADD CONSTRAINT cloud_catalog_resources_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cloud_catalog_resources TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cloud_catalog_state TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cloud_catalog_events TO authenticated;
GRANT ALL ON TABLE public.cloud_catalog_resources TO postgres, service_role;
GRANT ALL ON TABLE public.cloud_catalog_state TO postgres, service_role;
GRANT ALL ON TABLE public.cloud_catalog_events TO postgres, service_role;

NOTIFY pgrst, 'reload schema';
