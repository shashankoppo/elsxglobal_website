-- Portal must list a buyer's own orders and services after checkout.
-- The org-scoped policy can fail closed if organization_members is missing.
-- Match the signed-in user by id or by the email stored on the order.

ALTER TABLE public.hosting_orders ADD COLUMN IF NOT EXISTS user_email text;

DROP POLICY IF EXISTS "select_own_hosting_orders" ON public.hosting_orders;
CREATE POLICY "select_own_hosting_orders" ON public.hosting_orders
  FOR SELECT TO authenticated
  USING (
    user_id::text = auth.uid()::text
    OR lower(coalesce(user_email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS "select_own_hosting_services" ON public.hosting_services;
CREATE POLICY "select_own_hosting_services" ON public.hosting_services
  FOR SELECT TO authenticated
  USING (user_id::text = auth.uid()::text);

GRANT SELECT ON TABLE public.hosting_orders TO authenticated;
GRANT SELECT ON TABLE public.hosting_services TO authenticated;
GRANT SELECT ON TABLE public.hosting_invoices TO authenticated;

NOTIFY pgrst, 'reload schema';
