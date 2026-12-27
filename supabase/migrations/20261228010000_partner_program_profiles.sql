-- Signed-in infra / delivery / reseller collaboration profiles.
-- Approval still does not attach nodes, a public marketplace, or a payout rail.

CREATE TABLE IF NOT EXISTS public.partner_program_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  application_id UUID,
  program TEXT NOT NULL CHECK (program IN ('reseller', 'infra', 'delivery')),
  regions TEXT,
  capacity_summary TEXT,
  facilities_note TEXT,
  noc_contact TEXT,
  named_leads TEXT,
  security_contact TEXT,
  delivery_scope TEXT,
  escalation_email TEXT,
  timezone TEXT DEFAULT 'Asia/Kolkata',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, program)
);

CREATE INDEX IF NOT EXISTS idx_partner_program_profiles_user
  ON public.partner_program_profiles (user_id, program);

ALTER TABLE public.partner_program_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "partner_program_profiles_service" ON public.partner_program_profiles;
CREATE POLICY "partner_program_profiles_service" ON public.partner_program_profiles
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "partner_program_profiles_own_select" ON public.partner_program_profiles;
CREATE POLICY "partner_program_profiles_own_select" ON public.partner_program_profiles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "partner_program_profiles_own_insert" ON public.partner_program_profiles;
CREATE POLICY "partner_program_profiles_own_insert" ON public.partner_program_profiles
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "partner_program_profiles_own_update" ON public.partner_program_profiles;
CREATE POLICY "partner_program_profiles_own_update" ON public.partner_program_profiles
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT ALL ON TABLE public.partner_program_profiles TO postgres, service_role, authenticator;
GRANT SELECT, INSERT, UPDATE ON TABLE public.partner_program_profiles TO authenticated;

NOTIFY pgrst, 'reload schema';
