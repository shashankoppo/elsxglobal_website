-- Wave 0.2 — expand only: wide status CHECK, NOT VALID.
-- Allowed list = union of every value any code path / admin UI / script may produce
-- (see docs/architecture/node-status-usage.md + lib/platform/node-status.ts).
-- NO row UPDATEs. VALIDATE CONSTRAINT is a later operator-gated migration — not Wave 0.
-- Idempotent; guards if infrastructure_nodes is absent.

DO $$
BEGIN
  IF to_regclass('public.infrastructure_nodes') IS NULL THEN
    RAISE NOTICE 'infrastructure_nodes absent — skip status CHECK';
    RETURN;
  END IF;

  -- Drop prior Wave-0 attempt if re-run
  ALTER TABLE public.infrastructure_nodes
    DROP CONSTRAINT IF EXISTS infrastructure_nodes_status_check_wide;

  ALTER TABLE public.infrastructure_nodes
    ADD CONSTRAINT infrastructure_nodes_status_check_wide
    CHECK (
      status IS NULL
      OR status IN (
        'active',
        'online',
        'offline',
        'maintenance',
        'error',
        'degraded',
        'pending',
        'unknown',
        'draining',
        'disabled'
      )
    ) NOT VALID;
END
$$;
