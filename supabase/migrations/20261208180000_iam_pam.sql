-- IAM bindings (entity scope) and PAM grants (time-boxed privilege).
-- Staff role remains app_metadata. These tables do not grant admin.

CREATE TABLE IF NOT EXISTS public.iam_bindings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('customer', 'partner', 'reseller', 'service')),
  entity_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'operator', 'billing', 'viewer')),
  granted_by UUID,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, entity_type, entity_id, role)
);

CREATE TABLE IF NOT EXISTS public.pam_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  action TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'revoked', 'expired')),
  expires_at TIMESTAMPTZ,
  approved_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_iam_bindings_user ON public.iam_bindings(user_id);
CREATE INDEX IF NOT EXISTS idx_pam_grants_user ON public.pam_grants(user_id, status);

ALTER TABLE public.iam_bindings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pam_grants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "iam_bindings_service" ON public.iam_bindings;
CREATE POLICY "iam_bindings_service" ON public.iam_bindings
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "iam_bindings_own_select" ON public.iam_bindings;
CREATE POLICY "iam_bindings_own_select" ON public.iam_bindings
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "pam_grants_service" ON public.pam_grants;
CREATE POLICY "pam_grants_service" ON public.pam_grants
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "pam_grants_own_select" ON public.pam_grants;
CREATE POLICY "pam_grants_own_select" ON public.pam_grants
  FOR SELECT TO authenticated USING (user_id = auth.uid());

GRANT ALL ON TABLE public.iam_bindings TO postgres, service_role, authenticator;
GRANT SELECT ON TABLE public.iam_bindings TO authenticated;
GRANT ALL ON TABLE public.pam_grants TO postgres, service_role, authenticator;
GRANT SELECT ON TABLE public.pam_grants TO authenticated;

NOTIFY pgrst, 'reload schema';
