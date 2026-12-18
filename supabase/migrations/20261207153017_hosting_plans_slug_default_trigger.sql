-- =============================================================================
-- Forward-only compat: historical *_sync_plans.sql INSERT without `slug`.
-- hosting_plans.slug is UNIQUE NOT NULL (create_vaulthost_tables). Omitting it
-- fails fresh installs with:
--   ERROR: null value in column "slug" of relation "hosting_plans" violates not-null constraint
-- Do NOT edit historical sync_plans; this trigger fills slug from id when absent.
-- Generator (tools/sync-plans.mjs) now emits slug on NEW sync files only.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.tg_hosting_plans_default_slug()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.slug IS NULL OR btrim(NEW.slug) = '' THEN
    NEW.slug := NEW.id::text;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_hosting_plans_default_slug ON public.hosting_plans;
CREATE TRIGGER trg_hosting_plans_default_slug
  BEFORE INSERT OR UPDATE OF slug, id ON public.hosting_plans
  FOR EACH ROW
  EXECUTE FUNCTION public.tg_hosting_plans_default_slug();
