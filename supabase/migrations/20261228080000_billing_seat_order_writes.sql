-- Billing and operator seats can insert and update company owner orders.
-- Viewers keep read access. Payment status still fails closed on sensitive columns.

DROP POLICY IF EXISTS "insert_own_hosting_orders" ON public.hosting_orders;
CREATE POLICY "insert_own_hosting_orders" ON public.hosting_orders
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_active_customer_seat(user_id::text, ARRAY['billing', 'operator'])
  );

DROP POLICY IF EXISTS "update_own_hosting_orders" ON public.hosting_orders;
CREATE POLICY "update_own_hosting_orders" ON public.hosting_orders
  FOR UPDATE TO authenticated
  USING (
    status IN ('pending', 'pending_payment')
    AND (
      user_id = auth.uid()
      OR public.is_active_customer_seat(user_id::text, ARRAY['billing', 'operator'])
    )
  )
  WITH CHECK (
    status IN ('pending', 'pending_payment', 'pending_verification', 'cancelled')
    AND (
      user_id = auth.uid()
      OR public.is_active_customer_seat(user_id::text, ARRAY['billing', 'operator'])
    )
  );

GRANT SELECT, INSERT, UPDATE ON TABLE public.hosting_orders TO authenticated;

NOTIFY pgrst, 'reload schema';
