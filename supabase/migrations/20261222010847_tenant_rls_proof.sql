-- PR-C: one tenant-scoped table proving RLS via app.current_tenant_id GUC
-- (set by lib/tenancy/pgSession.ts SET LOCAL in a single transaction).

CREATE TABLE IF NOT EXISTS public.tenant_isolation_proof (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id text NOT NULL,
  label text NOT NULL DEFAULT 'proof',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tenant_isolation_proof_tenant_idx
  ON public.tenant_isolation_proof (tenant_id);

ALTER TABLE public.tenant_isolation_proof ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_proof_select ON public.tenant_isolation_proof;
CREATE POLICY tenant_isolation_proof_select ON public.tenant_isolation_proof
  FOR SELECT
  USING (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')
    OR (
      auth.uid() IS NOT NULL
      AND tenant_id = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS tenant_isolation_proof_insert ON public.tenant_isolation_proof;
CREATE POLICY tenant_isolation_proof_insert ON public.tenant_isolation_proof
  FOR INSERT
  WITH CHECK (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')
    OR (
      auth.uid() IS NOT NULL
      AND tenant_id = auth.uid()::text
    )
  );

GRANT SELECT, INSERT ON public.tenant_isolation_proof TO authenticated;
GRANT ALL ON public.tenant_isolation_proof TO service_role;

NOTIFY pgrst, 'reload schema';
