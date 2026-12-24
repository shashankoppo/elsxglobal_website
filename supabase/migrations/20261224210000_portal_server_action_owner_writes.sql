-- Portal server-action uses the signed-in owner client. Table grants let
-- PostgREST apply the existing owner INSERT/UPDATE policies. Certificate
-- request rows are recorded after a real panel attempt, not as fake issuance.

GRANT SELECT, INSERT, UPDATE ON TABLE public.hosting_services TO authenticated;

DROP POLICY IF EXISTS "certificate_requests_own_insert" ON public.certificate_requests;
CREATE POLICY "certificate_requests_own_insert" ON public.certificate_requests
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT ON TABLE public.certificate_requests TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.dns_zones TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.dns_records TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.email_accounts TO authenticated;

NOTIFY pgrst, 'reload schema';
