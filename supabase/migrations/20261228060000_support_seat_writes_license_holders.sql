-- Operator company seats can reply on owner tickets and operate owner server rows.
-- Viewer and billing seats keep read access. License listing stays in the API.

DROP POLICY IF EXISTS "update_own_support_tickets" ON public.support_tickets;
CREATE POLICY "update_own_support_tickets" ON public.support_tickets
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  )
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "insert_own_ticket_replies" ON public.ticket_replies;
CREATE POLICY "insert_own_ticket_replies" ON public.ticket_replies
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.support_tickets t
      WHERE t.id = ticket_replies.ticket_id
        AND (
          t.user_id = auth.uid()
          OR public.is_active_customer_seat(t.user_id::text, ARRAY['operator'])
        )
    )
  );

DROP POLICY IF EXISTS "ticket_attachments_own_select" ON public.ticket_attachments;
CREATE POLICY "ticket_attachments_own_select" ON public.ticket_attachments
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.support_tickets t
      WHERE t.id = ticket_attachments.ticket_id
        AND (
          t.user_id = auth.uid()
          OR public.is_active_customer_seat(t.user_id::text, ARRAY['operator', 'billing', 'viewer'])
        )
    )
  );

DROP POLICY IF EXISTS "ticket_attachments_own_insert" ON public.ticket_attachments;
CREATE POLICY "ticket_attachments_own_insert" ON public.ticket_attachments
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.support_tickets t
      WHERE t.id = ticket_attachments.ticket_id
        AND t.user_id = ticket_attachments.user_id
        AND (
          t.user_id = auth.uid()
          OR public.is_active_customer_seat(t.user_id::text, ARRAY['operator'])
        )
    )
  );

DROP POLICY IF EXISTS "select_own_dns_zones" ON public.dns_zones;
CREATE POLICY "select_own_dns_zones" ON public.dns_zones
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );

DROP POLICY IF EXISTS "insert_own_dns_zones" ON public.dns_zones;
CREATE POLICY "insert_own_dns_zones" ON public.dns_zones
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "update_own_dns_zones" ON public.dns_zones;
CREATE POLICY "update_own_dns_zones" ON public.dns_zones
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  )
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "select_own_dns_records" ON public.dns_records;
CREATE POLICY "select_own_dns_records" ON public.dns_records
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );

DROP POLICY IF EXISTS "insert_own_dns_records" ON public.dns_records;
CREATE POLICY "insert_own_dns_records" ON public.dns_records
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "delete_own_dns_records" ON public.dns_records;
CREATE POLICY "delete_own_dns_records" ON public.dns_records
  FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "select_own_email_accounts" ON public.email_accounts;
CREATE POLICY "select_own_email_accounts" ON public.email_accounts
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );

DROP POLICY IF EXISTS "insert_own_email_accounts" ON public.email_accounts;
CREATE POLICY "insert_own_email_accounts" ON public.email_accounts
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "certificate_requests_own" ON public.certificate_requests;
CREATE POLICY "certificate_requests_own" ON public.certificate_requests
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );

DROP POLICY IF EXISTS "certificate_requests_own_insert" ON public.certificate_requests;
CREATE POLICY "certificate_requests_own_insert" ON public.certificate_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

GRANT SELECT, INSERT, UPDATE ON TABLE public.support_tickets TO authenticated;
GRANT SELECT, INSERT ON TABLE public.ticket_replies TO authenticated;
GRANT SELECT, INSERT ON TABLE public.ticket_attachments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.dns_zones TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.dns_records TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.email_accounts TO authenticated;
GRANT SELECT, INSERT ON TABLE public.certificate_requests TO authenticated;

NOTIFY pgrst, 'reload schema';
