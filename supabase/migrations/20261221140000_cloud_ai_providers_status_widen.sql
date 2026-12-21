-- AI Gateway inventory used status=active/suspended from admin UI + LiteLLM sync,
-- but the original CHECK only allowed operational|degraded|maintenance → constraint toast.
-- Widen safely; keep operational as the default "healthy" value.

DO $$
BEGIN
  IF to_regclass('public.cloud_ai_providers') IS NULL THEN
    RAISE NOTICE 'cloud_ai_providers absent — skip status widen';
    RETURN;
  END IF;

  ALTER TABLE public.cloud_ai_providers
    DROP CONSTRAINT IF EXISTS cloud_ai_providers_status_check;

  ALTER TABLE public.cloud_ai_providers
    ADD CONSTRAINT cloud_ai_providers_status_check
    CHECK (
      status IN (
        'operational',
        'degraded',
        'maintenance',
        'active',
        'suspended',
        'unavailable'
      )
    );
END $$;

COMMENT ON COLUMN public.cloud_ai_providers.status IS
  'Inventory health: operational/active = healthy; maintenance/suspended = paused; degraded/unavailable = impaired.';
