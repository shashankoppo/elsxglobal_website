-- Operator company seats can open tickets on the company owner account.
-- Viewer and billing seats keep read access and cannot insert owner tickets.

DROP POLICY IF EXISTS "insert_own_support_tickets" ON public.support_tickets;
CREATE POLICY "insert_own_support_tickets" ON public.support_tickets
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

GRANT SELECT, INSERT, UPDATE ON TABLE public.support_tickets TO authenticated;

NOTIFY pgrst, 'reload schema';
