-- Restore org-member SELECT on hosting_services so portal purchases can use
-- the user-scoped client. 20261211120000 narrowed the policy to user_id only
-- while organization_members was still optional. Agency tables now exist.

DROP POLICY IF EXISTS "select_own_hosting_services" ON public.hosting_services;
CREATE POLICY "select_own_hosting_services" ON public.hosting_services
  FOR SELECT TO authenticated
  USING (
    user_id::text = auth.uid()::text
    OR (
      org_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.organization_members m
        WHERE m.org_id = hosting_services.org_id
          AND m.user_id = auth.uid()
          AND m.status = 'active'
      )
    )
  );

GRANT SELECT ON TABLE public.hosting_services TO authenticated;

NOTIFY pgrst, 'reload schema';
