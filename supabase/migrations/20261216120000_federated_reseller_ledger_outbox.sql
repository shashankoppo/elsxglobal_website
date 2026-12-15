-- Federated Control Plane v1.2: dual-track reseller ledger, outbox, denormalized reseller_id, GST/TDS payouts
-- Idempotent. Does not write confirmed_at.

-- ─── 1. Reseller dual-track caches + settlement ───────────────────────────────
ALTER TABLE public.resellers
  ADD COLUMN IF NOT EXISTS commission_payable_paise INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS credit_used_paise INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS allow_commission_offset BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS settlement_mode TEXT NOT NULL DEFAULT 'commission_payout';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'resellers_settlement_mode_check'
  ) THEN
    ALTER TABLE public.resellers
      ADD CONSTRAINT resellers_settlement_mode_check
      CHECK (settlement_mode IN ('commission_payout', 'wholesale_invoice'));
  END IF;
END $$;

-- Backfill credit_used from legacy balance if credit_used still zero and balance negative convention unused
-- Legacy balance_paise remains for display compat; new code uses dual-track caches only.

-- ─── 2. Append-only ledger (SSOT) ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.reseller_ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id UUID NOT NULL REFERENCES public.resellers(id) ON DELETE CASCADE,
  account_type TEXT NOT NULL CHECK (account_type IN ('commission', 'credit')),
  entry_type TEXT NOT NULL CHECK (entry_type IN (
    'accrual', 'payout', 'clawback', 'drawdown', 'repayment', 'adjustment', 'offset'
  )),
  amount_paise INTEGER NOT NULL,
  reference_type TEXT CHECK (reference_type IN ('order', 'payout', 'manual', 'invite', 'offset')),
  reference_id TEXT,
  idempotency_key TEXT NOT NULL,
  created_by UUID,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_reseller_ledger_reseller_account
  ON public.reseller_ledger_entries (reseller_id, account_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reseller_ledger_reference
  ON public.reseller_ledger_entries (reference_type, reference_id);

ALTER TABLE public.reseller_ledger_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reseller_ledger_service" ON public.reseller_ledger_entries;
CREATE POLICY "reseller_ledger_service" ON public.reseller_ledger_entries
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "reseller_ledger_own_select" ON public.reseller_ledger_entries;
CREATE POLICY "reseller_ledger_own_select" ON public.reseller_ledger_entries
  FOR SELECT TO authenticated
  USING (
    reseller_id IN (SELECT id FROM public.resellers WHERE user_id = auth.uid())
    OR (auth.jwt() -> 'app_metadata' ->> 'reseller_id')::uuid = reseller_id
  );

GRANT SELECT ON public.reseller_ledger_entries TO authenticated;
GRANT ALL ON public.reseller_ledger_entries TO postgres, service_role, authenticator;

-- Cache maintenance trigger
CREATE OR REPLACE FUNCTION public.reseller_ledger_apply_cache()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.account_type = 'commission' THEN
      UPDATE public.resellers
      SET commission_payable_paise = commission_payable_paise + NEW.amount_paise
      WHERE id = NEW.reseller_id;
    ELSIF NEW.account_type = 'credit' THEN
      UPDATE public.resellers
      SET credit_used_paise = credit_used_paise + NEW.amount_paise
      WHERE id = NEW.reseller_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reseller_ledger_cache ON public.reseller_ledger_entries;
CREATE TRIGGER trg_reseller_ledger_cache
  AFTER INSERT ON public.reseller_ledger_entries
  FOR EACH ROW EXECUTE FUNCTION public.reseller_ledger_apply_cache();

-- Race-safe ledger insert RPC
CREATE OR REPLACE FUNCTION public.reseller_ledger_post(
  p_reseller_id UUID,
  p_account_type TEXT,
  p_entry_type TEXT,
  p_amount_paise INTEGER,
  p_idempotency_key TEXT,
  p_reference_type TEXT DEFAULT NULL,
  p_reference_id TEXT DEFAULT NULL,
  p_created_by UUID DEFAULT NULL,
  p_note TEXT DEFAULT NULL
)
RETURNS public.reseller_ledger_entries
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.reseller_ledger_entries;
  v_used INTEGER;
  v_limit INTEGER;
BEGIN
  IF p_account_type = 'credit' AND p_entry_type = 'drawdown' AND p_amount_paise > 0 THEN
    SELECT credit_used_paise, credit_limit_paise INTO v_used, v_limit
    FROM public.resellers WHERE id = p_reseller_id FOR UPDATE;
    IF v_used IS NULL THEN
      RAISE EXCEPTION 'reseller-missing';
    END IF;
    IF v_used + p_amount_paise > v_limit THEN
      RAISE EXCEPTION 'insufficient-credit';
    END IF;
  END IF;

  INSERT INTO public.reseller_ledger_entries (
    reseller_id, account_type, entry_type, amount_paise,
    reference_type, reference_id, idempotency_key, created_by, note
  ) VALUES (
    p_reseller_id, p_account_type, p_entry_type, p_amount_paise,
    p_reference_type, p_reference_id, p_idempotency_key, p_created_by, p_note
  )
  ON CONFLICT (idempotency_key) DO NOTHING
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    SELECT * INTO v_row FROM public.reseller_ledger_entries WHERE idempotency_key = p_idempotency_key;
  END IF;
  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.reseller_ledger_post TO service_role;

-- ─── 3. Invites ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.reseller_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id UUID NOT NULL REFERENCES public.resellers(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_user_id UUID,
  organization_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (reseller_id, email)
);

CREATE INDEX IF NOT EXISTS idx_reseller_invites_reseller
  ON public.reseller_invites (reseller_id, created_at DESC);

ALTER TABLE public.reseller_invites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "reseller_invites_service" ON public.reseller_invites;
CREATE POLICY "reseller_invites_service" ON public.reseller_invites
  FOR ALL TO service_role USING (true) WITH CHECK (true);
GRANT ALL ON public.reseller_invites TO postgres, service_role, authenticator;

ALTER TABLE public.reseller_customers
  ADD COLUMN IF NOT EXISTS organization_id UUID;

-- ─── 4. Denormalized reseller_id ──────────────────────────────────────────────
ALTER TABLE public.hosting_orders
  ADD COLUMN IF NOT EXISTS reseller_id UUID;
ALTER TABLE public.hosting_services
  ADD COLUMN IF NOT EXISTS reseller_id UUID;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'organizations') THEN
    ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS reseller_id UUID;
    CREATE INDEX IF NOT EXISTS idx_organizations_reseller ON public.organizations (reseller_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_hosting_orders_reseller ON public.hosting_orders (reseller_id);
CREATE INDEX IF NOT EXISTS idx_hosting_services_reseller ON public.hosting_services (reseller_id);

-- Action gateway audit / logs if present
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'action_gateway_logs') THEN
    ALTER TABLE public.action_gateway_logs ADD COLUMN IF NOT EXISTS reseller_id UUID;
    CREATE INDEX IF NOT EXISTS idx_action_gateway_logs_reseller ON public.action_gateway_logs (reseller_id);
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'action_gateway_audit_logs') THEN
    ALTER TABLE public.action_gateway_audit_logs ADD COLUMN IF NOT EXISTS reseller_id UUID;
  END IF;
END $$;

DROP POLICY IF EXISTS "orders_select_reseller_subtree" ON public.hosting_orders;
CREATE POLICY "orders_select_reseller_subtree" ON public.hosting_orders
  FOR SELECT TO authenticated
  USING (
    reseller_id IS NOT NULL
    AND (
      reseller_id IN (SELECT id FROM public.resellers WHERE user_id = auth.uid())
      OR (auth.jwt() -> 'app_metadata' ->> 'reseller_id')::uuid = reseller_id
    )
  );

DROP POLICY IF EXISTS "services_select_reseller_subtree" ON public.hosting_services;
CREATE POLICY "services_select_reseller_subtree" ON public.hosting_services
  FOR SELECT TO authenticated
  USING (
    reseller_id IS NOT NULL
    AND (
      reseller_id IN (SELECT id FROM public.resellers WHERE user_id = auth.uid())
      OR (auth.jwt() -> 'app_metadata' ->> 'reseller_id')::uuid = reseller_id
    )
  );

-- ─── 5. GST / TDS payout columns ──────────────────────────────────────────────
ALTER TABLE public.reseller_payouts
  ADD COLUMN IF NOT EXISTS gross_paise INTEGER,
  ADD COLUMN IF NOT EXISTS tds_paise INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gst_paise INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_paid_paise INTEGER,
  ADD COLUMN IF NOT EXISTS reseller_invoice_no TEXT,
  ADD COLUMN IF NOT EXISTS bank_utr TEXT;

UPDATE public.reseller_payouts
SET gross_paise = amount_paise
WHERE gross_paise IS NULL;

UPDATE public.reseller_payouts
SET net_paid_paise = COALESCE(gross_paise, amount_paise) - COALESCE(tds_paise, 0)
WHERE net_paid_paise IS NULL;

-- ─── 6. Orchestration outbox ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.orchestration_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending', 'running', 'completed', 'failed', 'dead_letter')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 8,
  next_run_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  step_checkpoint JSONB NOT NULL DEFAULT '{}'::jsonb,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_error TEXT,
  idempotency_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_orchestration_jobs_claim
  ON public.orchestration_jobs (state, next_run_at)
  WHERE state IN ('pending', 'failed');

ALTER TABLE public.orchestration_jobs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "orchestration_jobs_service" ON public.orchestration_jobs;
CREATE POLICY "orchestration_jobs_service" ON public.orchestration_jobs
  FOR ALL TO service_role USING (true) WITH CHECK (true);
GRANT ALL ON public.orchestration_jobs TO postgres, service_role, authenticator;

CREATE OR REPLACE FUNCTION public.claim_orchestration_jobs(p_limit INTEGER DEFAULT 5)
RETURNS SETOF public.orchestration_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH cte AS (
    SELECT id
    FROM public.orchestration_jobs
    WHERE state IN ('pending', 'failed')
      AND next_run_at <= now()
      AND attempts < max_attempts
    ORDER BY next_run_at ASC
    FOR UPDATE SKIP LOCKED
    LIMIT GREATEST(1, LEAST(p_limit, 50))
  )
  UPDATE public.orchestration_jobs j
  SET state = 'running',
      attempts = j.attempts + 1,
      updated_at = now()
  FROM cte
  WHERE j.id = cte.id
  RETURNING j.*;
END;
$$;

GRANT EXECUTE ON FUNCTION public.claim_orchestration_jobs TO service_role;

-- ─── 7. API key spend / scope extensions for reseller keys ────────────────────
ALTER TABLE public.api_keys
  ADD COLUMN IF NOT EXISTS reseller_id UUID,
  ADD COLUMN IF NOT EXISTS key_kind TEXT DEFAULT 'cloud',
  ADD COLUMN IF NOT EXISTS max_order_paise INTEGER,
  ADD COLUMN IF NOT EXISTS daily_spend_cap_paise INTEGER,
  ADD COLUMN IF NOT EXISTS daily_spend_used_paise INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS daily_spend_reset_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_api_keys_reseller ON public.api_keys (reseller_id);

-- Idempotency cache for mutating reseller/MCP calls
CREATE TABLE IF NOT EXISTS public.idempotency_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  request_hash TEXT,
  response_status INTEGER,
  response_body JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  UNIQUE (scope, key_hash)
);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires ON public.idempotency_keys (expires_at);

ALTER TABLE public.idempotency_keys ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "idempotency_keys_service" ON public.idempotency_keys;
CREATE POLICY "idempotency_keys_service" ON public.idempotency_keys
  FOR ALL TO service_role USING (true) WITH CHECK (true);
GRANT ALL ON public.idempotency_keys TO postgres, service_role, authenticator;

NOTIFY pgrst, 'reload schema';
