-- Company seats can read owner retainer hours, wallet balances, and mutate owner mailboxes.

DROP POLICY IF EXISTS "select_own_retainer_ledgers" ON public.retainer_hour_ledgers;
CREATE POLICY "select_own_retainer_ledgers" ON public.retainer_hour_ledgers
  FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
  );

DROP POLICY IF EXISTS "select_own_retainer_entries" ON public.retainer_hour_entries;
CREATE POLICY "select_own_retainer_entries" ON public.retainer_hour_entries
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.retainer_hour_ledgers l
      WHERE l.id = ledger_id
        AND (
          l.user_id = auth.uid()
          OR public.is_active_customer_seat(l.user_id::text, ARRAY['operator', 'billing', 'viewer'])
        )
    )
  );

DROP POLICY IF EXISTS "credit_balances_select_policy" ON public.credit_balances;
CREATE POLICY "credit_balances_select_policy" ON public.credit_balances
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator', 'billing', 'viewer'])
    OR is_admin_user(auth.uid())
    OR is_reseller_for_customer(auth.uid(), user_id)
  );

DROP POLICY IF EXISTS "update_own_email_accounts" ON public.email_accounts;
CREATE POLICY "update_own_email_accounts" ON public.email_accounts
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  )
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

DROP POLICY IF EXISTS "delete_own_email_accounts" ON public.email_accounts;
CREATE POLICY "delete_own_email_accounts" ON public.email_accounts
  FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['operator'])
  );

GRANT SELECT ON TABLE public.retainer_hour_ledgers TO authenticated;
GRANT SELECT ON TABLE public.retainer_hour_entries TO authenticated;
GRANT SELECT ON TABLE public.credit_balances TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.email_accounts TO authenticated;

NOTIFY pgrst, 'reload schema';
