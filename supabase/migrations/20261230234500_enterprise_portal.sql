-- Enterprise portal records. Unlocked only when the account holds an enterprise-tier plan.
CREATE TABLE IF NOT EXISTS public.enterprise_portal_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'recorded',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  revision BIGINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind, name)
);

CREATE INDEX IF NOT EXISTS idx_enterprise_portal_records_user_kind
  ON public.enterprise_portal_records (user_id, kind, updated_at DESC);

ALTER TABLE public.enterprise_portal_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "enterprise_portal_records_own" ON public.enterprise_portal_records;
CREATE POLICY "enterprise_portal_records_own" ON public.enterprise_portal_records
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.enterprise_portal_records TO authenticated;
GRANT ALL ON TABLE public.enterprise_portal_records TO postgres, service_role;

NOTIFY pgrst, 'reload schema';
