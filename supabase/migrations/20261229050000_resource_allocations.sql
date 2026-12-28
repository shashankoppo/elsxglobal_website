-- Typed resource allocations with audit trail.
-- Idempotent for migrate.mjs re-runs.

CREATE TABLE IF NOT EXISTS public.resource_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_kind text NOT NULL DEFAULT 'customer',
  resource_kind text NOT NULL,
  grant_mode text NOT NULL DEFAULT 'one_time',
  quantity numeric NOT NULL DEFAULT 0,
  remaining numeric NOT NULL DEFAULT 0,
  unit text NOT NULL DEFAULT 'count',
  cycle text,
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  granted_by_email text,
  revoked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_at timestamptz,
  revoke_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT resource_allocations_kind_chk CHECK (
    recipient_kind IN ('customer', 'staff')
  ),
  CONSTRAINT resource_allocations_resource_chk CHECK (
    resource_kind IN ('seats', 'api_calls', 'storage', 'bandwidth', 'credits', 'wallet', 'iam', 'cloud')
  ),
  CONSTRAINT resource_allocations_mode_chk CHECK (
    grant_mode IN ('one_time', 'recurring', 'payg')
  ),
  CONSTRAINT resource_allocations_status_chk CHECK (
    status IN ('scheduled', 'active', 'expired', 'revoked', 'exhausted')
  )
);

CREATE INDEX IF NOT EXISTS idx_resource_allocations_recipient
  ON public.resource_allocations (recipient_user_id, status, resource_kind);
CREATE INDEX IF NOT EXISTS idx_resource_allocations_created
  ON public.resource_allocations (created_at DESC);

CREATE TABLE IF NOT EXISTS public.resource_allocation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  allocation_id uuid NOT NULL REFERENCES public.resource_allocations(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email text,
  reason text,
  remaining_after numeric,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_resource_allocation_events_alloc
  ON public.resource_allocation_events (allocation_id, created_at DESC);

ALTER TABLE public.resource_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_allocation_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "resource_allocations_select_own" ON public.resource_allocations;
CREATE POLICY "resource_allocations_select_own" ON public.resource_allocations
  FOR SELECT TO authenticated
  USING (recipient_user_id = auth.uid() OR public.is_admin_user(auth.uid()));

DROP POLICY IF EXISTS "resource_allocation_events_admin_select" ON public.resource_allocation_events;
CREATE POLICY "resource_allocation_events_admin_select" ON public.resource_allocation_events
  FOR SELECT TO authenticated
  USING (public.is_admin_user(auth.uid()));

GRANT SELECT ON public.resource_allocations TO authenticated;
