-- Public contact leads: insert-only for anon and authenticated.
-- No SELECT/UPDATE/DELETE policy for those roles, so visitors cannot list leads.
-- Staff reads stay on service_role (RLS bypass).

ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "insert_leads_public" ON public.leads;
CREATE POLICY "insert_leads_public" ON public.leads
  FOR INSERT TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "select_leads_public" ON public.leads;
DROP POLICY IF EXISTS "leads_select_all" ON public.leads;
DROP POLICY IF EXISTS "leads_anon_select" ON public.leads;

GRANT INSERT ON TABLE public.leads TO anon, authenticated;
GRANT ALL ON TABLE public.leads TO postgres, service_role, authenticator;

NOTIFY pgrst, 'reload schema';
