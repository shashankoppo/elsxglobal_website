-- Rollback for 20261218120000_infrastructure_nodes_status_check_wide.sql
-- Path: ops/rollbacks/ — OUTSIDE migrate.mjs scan root (supabase/migrations, non-recursive).
-- R1: scripts/migrate.mjs only reads supabase/migrations/*.sql via readdirSync (non-recursive).

DO $$
BEGIN
  IF to_regclass('public.infrastructure_nodes') IS NULL THEN
    RAISE NOTICE 'infrastructure_nodes absent — nothing to roll back';
    RETURN;
  END IF;

  ALTER TABLE public.infrastructure_nodes
    DROP CONSTRAINT IF EXISTS infrastructure_nodes_status_check_wide;
END
$$;
