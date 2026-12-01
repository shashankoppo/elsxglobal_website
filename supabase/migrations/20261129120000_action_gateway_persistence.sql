-- =============================================================================
-- Action Gateway Persistence & Schema Alignment Migration
-- ELSxGlobal + VaultHost
-- Date: 2026-11-29
-- =============================================================================
--
-- Fixes B-02: Action Gateway approval state was stored in process memory
-- (globalThis Maps). Lost on every container restart — pending approvals
-- were wiped during deployments, forcing admins to re-initiate operations.
--
-- Also reconciles action_gateway_audit_logs CHECK constraints and column
-- compatibility between 20260927000000_create_action_gateway_tables.sql and
-- lib/action-gateway/audit-logger.ts.
--
-- RLS: service_role only on internal token/challenge/pending tables.
-- =============================================================================


-- =============================================================================
-- 1. PENDING APPROVALS
-- Stores Tier-3 (staff approval / dual-control) intent records.
-- Status lifecycle: pending -> approved | rejected | timed_out | cancelled
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.action_gateway_pending_approvals (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id          TEXT        NOT NULL UNIQUE,
  intent_id           TEXT        NOT NULL UNIQUE,
  intent_json         JSONB       NOT NULL,
  risk_tier           INTEGER     NOT NULL CHECK (risk_tier BETWEEN 1 AND 3),
  actor_id            TEXT        NOT NULL,
  tenant_id           TEXT        NOT NULL,
  action_verb         TEXT        NOT NULL,
  resource_uri        TEXT        NOT NULL,
  diff_preview        JSONB,

  -- Approval state
  status              TEXT        NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending','pending_staff_approval','approved','rejected','timed_out','cancelled','executing')),

  -- Dual-control: first approver
  approver1_id        TEXT,
  approver1_at        TIMESTAMPTZ,

  -- Dual-control: second approver (Tier-3 only)
  approver2_id        TEXT,
  approver2_at        TIMESTAMPTZ,

  -- Rejection tracking
  rejected_by         TEXT,
  rejected_at         TIMESTAMPTZ,
  rejection_reason    TEXT,

  -- TTL: auto-timeout after 24 hours if not actioned
  expires_at          TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '24 hours'),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.action_gateway_pending_approvals
  ADD COLUMN IF NOT EXISTS request_id TEXT UNIQUE;

CREATE INDEX IF NOT EXISTS idx_ag_pending_request_id  ON public.action_gateway_pending_approvals(request_id);
CREATE INDEX IF NOT EXISTS idx_ag_pending_status      ON public.action_gateway_pending_approvals(status);
CREATE INDEX IF NOT EXISTS idx_ag_pending_tenant      ON public.action_gateway_pending_approvals(tenant_id);
CREATE INDEX IF NOT EXISTS idx_ag_pending_expires     ON public.action_gateway_pending_approvals(expires_at);
CREATE INDEX IF NOT EXISTS idx_ag_pending_actor       ON public.action_gateway_pending_approvals(actor_id);

-- Auto-timeout expired approvals (run periodically, or on read)
CREATE OR REPLACE FUNCTION public.expire_pending_approvals()
RETURNS INTEGER AS $$
DECLARE
  expired_count INTEGER;
BEGIN
  UPDATE public.action_gateway_pending_approvals
  SET status = 'timed_out', updated_at = now()
  WHERE status IN ('pending', 'pending_staff_approval') AND expires_at < now();
  GET DIAGNOSTICS expired_count = ROW_COUNT;
  RETURN expired_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- =============================================================================
-- 2. CONFIRMATION TOKENS
-- One-time tokens sent for Tier-1 preview confirmation flows.
-- Expire after 15 minutes.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.action_gateway_confirmation_tokens (
  token               TEXT        PRIMARY KEY,
  intent_id           TEXT        NOT NULL,
  diff_preview        JSONB,
  expires_at          TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '15 minutes'),
  used_at             TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ag_tokens_intent_id  ON public.action_gateway_confirmation_tokens(intent_id);
CREATE INDEX IF NOT EXISTS idx_ag_tokens_expires    ON public.action_gateway_confirmation_tokens(expires_at);


-- =============================================================================
-- 3. STEP-UP AUTH CHALLENGES
-- MFA/step-up challenges issued before Tier-2 operations.
-- Expire after 10 minutes.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.action_gateway_step_up_challenges (
  token               TEXT        PRIMARY KEY,
  intent_id           TEXT        NOT NULL,
  actor_id            TEXT        NOT NULL,
  expires_at          TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '10 minutes'),
  verified_at         TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ag_stepup_intent  ON public.action_gateway_step_up_challenges(intent_id);
CREATE INDEX IF NOT EXISTS idx_ag_stepup_actor   ON public.action_gateway_step_up_challenges(actor_id);
CREATE INDEX IF NOT EXISTS idx_ag_stepup_expires ON public.action_gateway_step_up_challenges(expires_at);


-- =============================================================================
-- 4. RECONCILE action_gateway_audit_logs SCHEMA & CONSTRAINTS
-- Ensures both 20260927 schema columns and audit-logger.ts fields work cleanly.
-- =============================================================================

DO $$ BEGIN
  IF to_regclass('public.action_gateway_audit_logs') IS NOT NULL THEN
    -- Add extra metadata columns used by audit-logger.ts if not already present
    ALTER TABLE public.action_gateway_audit_logs
      ADD COLUMN IF NOT EXISTS log_id         TEXT,
      ADD COLUMN IF NOT EXISTS client_ip      TEXT,
      ADD COLUMN IF NOT EXISTS target_service TEXT,
      ADD COLUMN IF NOT EXISTS resource_uri   TEXT;

    -- Widen actor_type CHECK constraint to accept both 'user' and 'human_user'
    ALTER TABLE public.action_gateway_audit_logs
      DROP CONSTRAINT IF EXISTS action_gateway_audit_logs_actor_type_check;
    ALTER TABLE public.action_gateway_audit_logs
      ADD CONSTRAINT action_gateway_audit_logs_actor_type_check
      CHECK (actor_type IN ('user', 'human_user', 'ai_agent', 'system', 'scheduled_job'));

    -- Widen outcome CHECK constraint to accept both code and SQL outcome names
    ALTER TABLE public.action_gateway_audit_logs
      DROP CONSTRAINT IF EXISTS action_gateway_audit_logs_outcome_check;
    ALTER TABLE public.action_gateway_audit_logs
      ADD CONSTRAINT action_gateway_audit_logs_outcome_check
      CHECK (outcome IN ('executed', 'rejected', 'confirmed', 'cancelled', 'enqueued', 'enqueued_approval', 'approved', 'timed_out', 'denied'));

    -- Allow service_role full access for append/query
    DROP POLICY IF EXISTS "ag_audit_service_role_all" ON public.action_gateway_audit_logs;
    CREATE POLICY "ag_audit_service_role_all" ON public.action_gateway_audit_logs
      FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;


-- =============================================================================
-- 5. RLS: service_role only on all three state tables
-- =============================================================================

ALTER TABLE public.action_gateway_pending_approvals     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.action_gateway_confirmation_tokens   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.action_gateway_step_up_challenges    ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  -- pending_approvals
  DROP POLICY IF EXISTS "ag_pending_service_role" ON public.action_gateway_pending_approvals;
  CREATE POLICY "ag_pending_service_role" ON public.action_gateway_pending_approvals
    FOR ALL TO service_role USING (true) WITH CHECK (true);
  DROP POLICY IF EXISTS "ag_pending_deny_others" ON public.action_gateway_pending_approvals;
  CREATE POLICY "ag_pending_deny_others" ON public.action_gateway_pending_approvals
    FOR ALL TO authenticated, anon USING (false);

  -- confirmation_tokens
  DROP POLICY IF EXISTS "ag_tokens_service_role" ON public.action_gateway_confirmation_tokens;
  CREATE POLICY "ag_tokens_service_role" ON public.action_gateway_confirmation_tokens
    FOR ALL TO service_role USING (true) WITH CHECK (true);
  DROP POLICY IF EXISTS "ag_tokens_deny_others" ON public.action_gateway_confirmation_tokens;
  CREATE POLICY "ag_tokens_deny_others" ON public.action_gateway_confirmation_tokens
    FOR ALL TO authenticated, anon USING (false);

  -- step_up_challenges
  DROP POLICY IF EXISTS "ag_stepup_service_role" ON public.action_gateway_step_up_challenges;
  CREATE POLICY "ag_stepup_service_role" ON public.action_gateway_step_up_challenges
    FOR ALL TO service_role USING (true) WITH CHECK (true);
  DROP POLICY IF EXISTS "ag_stepup_deny_others" ON public.action_gateway_step_up_challenges;
  CREATE POLICY "ag_stepup_deny_others" ON public.action_gateway_step_up_challenges
    FOR ALL TO authenticated, anon USING (false);
END $$;

-- Trigger updated_at on pending_approvals
DROP TRIGGER IF EXISTS ag_pending_updated_at ON public.action_gateway_pending_approvals;
CREATE TRIGGER ag_pending_updated_at
  BEFORE UPDATE ON public.action_gateway_pending_approvals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Notify PostgREST to reload schema
NOTIFY pgrst, 'reload schema';
