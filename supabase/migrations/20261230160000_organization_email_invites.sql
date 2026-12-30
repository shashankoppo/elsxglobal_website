-- Pending organization invites for emails that do not yet have a portal account.
CREATE TABLE IF NOT EXISTS public.organization_email_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'viewer',
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, email)
);

CREATE INDEX IF NOT EXISTS idx_org_email_invites_email
  ON public.organization_email_invites (lower(email));

ALTER TABLE public.organization_email_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "org_email_invites_select" ON public.organization_email_invites;
CREATE POLICY "org_email_invites_select" ON public.organization_email_invites
  FOR SELECT TO authenticated
  USING (
    lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    OR public.has_org_role(org_id, ARRAY['owner', 'operator', 'billing'])
  );

DROP POLICY IF EXISTS "org_email_invites_insert" ON public.organization_email_invites;
CREATE POLICY "org_email_invites_insert" ON public.organization_email_invites
  FOR INSERT TO authenticated
  WITH CHECK (
    invited_by = auth.uid()
    AND public.has_org_role(org_id, ARRAY['owner', 'operator', 'billing'])
    AND role IN ('owner', 'operator', 'billing', 'viewer')
  );

DROP POLICY IF EXISTS "org_email_invites_update" ON public.organization_email_invites;
CREATE POLICY "org_email_invites_update" ON public.organization_email_invites
  FOR UPDATE TO authenticated
  USING (
    lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    OR public.has_org_role(org_id, ARRAY['owner'])
  )
  WITH CHECK (
    lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    OR public.has_org_role(org_id, ARRAY['owner'])
  );

DROP POLICY IF EXISTS "org_email_invites_service" ON public.organization_email_invites;
CREATE POLICY "org_email_invites_service" ON public.organization_email_invites
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE ON TABLE public.organization_email_invites TO authenticated;
GRANT ALL ON TABLE public.organization_email_invites TO postgres, service_role;

DROP POLICY IF EXISTS "org_members_insert_email_claim" ON public.organization_members;
CREATE POLICY "org_members_insert_email_claim" ON public.organization_members
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND status = 'pending'
    AND EXISTS (
      SELECT 1 FROM public.organization_email_invites i
      WHERE i.org_id = organization_members.org_id
        AND lower(i.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        AND i.status = 'pending'
        AND i.role = organization_members.role
    )
  );

DROP POLICY IF EXISTS "org_members_update_own_invite" ON public.organization_members;
CREATE POLICY "org_members_update_own_invite" ON public.organization_members
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND status = 'pending')
  WITH CHECK (user_id = auth.uid() AND status IN ('pending', 'active', 'declined'));

