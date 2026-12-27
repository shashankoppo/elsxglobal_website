-- Company seats and org operators can read the account they were granted.
-- Operators may update service rows they operate. Credentials stay gated in the API.

DROP POLICY IF EXISTS "iam_bindings_customer_member_select" ON public.iam_bindings;
CREATE POLICY "iam_bindings_customer_member_select" ON public.iam_bindings
  FOR SELECT TO authenticated
  USING (
    entity_type = 'customer'
    AND user_id = auth.uid()
  );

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
    OR EXISTS (
      SELECT 1 FROM public.iam_bindings b
      WHERE b.entity_type = 'customer'
        AND b.user_id = auth.uid()
        AND b.entity_id = hosting_services.user_id::text
    )
  );

DROP POLICY IF EXISTS "update_own_hosting_services" ON public.hosting_services;
CREATE POLICY "update_own_hosting_services" ON public.hosting_services
  FOR UPDATE TO authenticated
  USING (
    user_id::text = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.iam_bindings b
      WHERE b.entity_type = 'customer'
        AND b.role = 'operator'
        AND b.user_id = auth.uid()
        AND b.entity_id = hosting_services.user_id::text
    )
    OR (
      org_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.organization_members m
        WHERE m.org_id = hosting_services.org_id
          AND m.user_id = auth.uid()
          AND m.status = 'active'
          AND m.role IN ('owner', 'operator')
      )
    )
  )
  WITH CHECK (
    user_id::text = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.iam_bindings b
      WHERE b.entity_type = 'customer'
        AND b.role = 'operator'
        AND b.user_id = auth.uid()
        AND b.entity_id = hosting_services.user_id::text
    )
    OR (
      org_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.organization_members m
        WHERE m.org_id = hosting_services.org_id
          AND m.user_id = auth.uid()
          AND m.status = 'active'
          AND m.role IN ('owner', 'operator')
      )
    )
  );

DROP POLICY IF EXISTS "select_own_hosting_orders" ON public.hosting_orders;
CREATE POLICY "select_own_hosting_orders" ON public.hosting_orders
  FOR SELECT TO authenticated
  USING (
    user_id::text = auth.uid()::text
    OR lower(coalesce(user_email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
    OR (
      org_id IS NOT NULL
      AND public.is_active_org_member(org_id)
    )
    OR EXISTS (
      SELECT 1 FROM public.iam_bindings b
      WHERE b.entity_type = 'customer'
        AND b.user_id = auth.uid()
        AND b.entity_id = hosting_orders.user_id::text
        AND b.role IN ('operator', 'billing', 'viewer')
    )
  );

DROP POLICY IF EXISTS "select_own_hosting_invoices" ON public.hosting_invoices;
CREATE POLICY "select_own_hosting_invoices" ON public.hosting_invoices
  FOR SELECT TO authenticated
  USING (
    user_id::text = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.iam_bindings b
      WHERE b.entity_type = 'customer'
        AND b.user_id = auth.uid()
        AND b.entity_id = hosting_invoices.user_id::text
        AND b.role IN ('billing', 'viewer', 'operator')
    )
  );

CREATE OR REPLACE FUNCTION public.prevent_hosting_service_owner_reassign()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id AND auth.role() = 'authenticated' THEN
    RAISE EXCEPTION 'service owner cannot be changed';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_hosting_service_owner_reassign ON public.hosting_services;
CREATE TRIGGER trg_prevent_hosting_service_owner_reassign
  BEFORE UPDATE ON public.hosting_services
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_hosting_service_owner_reassign();

GRANT SELECT ON TABLE public.hosting_services TO authenticated;
GRANT UPDATE ON TABLE public.hosting_services TO authenticated;
GRANT SELECT ON TABLE public.hosting_orders TO authenticated;
GRANT SELECT ON TABLE public.hosting_invoices TO authenticated;
GRANT SELECT ON TABLE public.iam_bindings TO authenticated;

NOTIFY pgrst, 'reload schema';
