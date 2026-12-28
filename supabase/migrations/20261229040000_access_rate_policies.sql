-- Master-managed access rates: API/checkout/payment RPM, seat limits, usage caps.
-- Idempotent for migrate.mjs re-runs.

CREATE TABLE IF NOT EXISTS public.access_rate_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL,
  scope_key text NOT NULL,
  checkout_rpm integer,
  payment_rpm integer,
  api_rpm integer,
  seat_limit integer,
  usage_cap_paise integer,
  notes text,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT access_rate_policies_scope_chk CHECK (scope IN ('global', 'role', 'user', 'plan')),
  CONSTRAINT access_rate_policies_scope_key_uniq UNIQUE (scope, scope_key)
);

CREATE INDEX IF NOT EXISTS idx_access_rate_policies_scope
  ON public.access_rate_policies (scope, scope_key);

ALTER TABLE public.access_rate_policies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "access_rate_policies_admin_select" ON public.access_rate_policies;
CREATE POLICY "access_rate_policies_admin_select" ON public.access_rate_policies
  FOR SELECT TO authenticated
  USING (public.is_admin_user(auth.uid()));
