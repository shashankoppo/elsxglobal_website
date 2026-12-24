-- Company seats are customer IAM bindings on the signed-in account.
-- Authenticated owners list and write only rows whose entity_id is their user id.

ALTER TABLE public.iam_bindings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "iam_bindings_customer_owner_select" ON public.iam_bindings;
CREATE POLICY "iam_bindings_customer_owner_select" ON public.iam_bindings
  FOR SELECT TO authenticated
  USING (
    entity_type = 'customer'
    AND entity_id = auth.uid()::text
  );

DROP POLICY IF EXISTS "iam_bindings_customer_owner_insert" ON public.iam_bindings;
CREATE POLICY "iam_bindings_customer_owner_insert" ON public.iam_bindings
  FOR INSERT TO authenticated
  WITH CHECK (
    entity_type = 'customer'
    AND entity_id = auth.uid()::text
    AND granted_by = auth.uid()
    AND user_id <> auth.uid()
    AND role IN ('operator', 'billing', 'viewer')
  );

DROP POLICY IF EXISTS "iam_bindings_customer_owner_update" ON public.iam_bindings;
CREATE POLICY "iam_bindings_customer_owner_update" ON public.iam_bindings
  FOR UPDATE TO authenticated
  USING (
    entity_type = 'customer'
    AND entity_id = auth.uid()::text
  )
  WITH CHECK (
    entity_type = 'customer'
    AND entity_id = auth.uid()::text
    AND granted_by = auth.uid()
    AND user_id <> auth.uid()
    AND role IN ('operator', 'billing', 'viewer')
  );

DROP POLICY IF EXISTS "iam_bindings_customer_owner_delete" ON public.iam_bindings;
CREATE POLICY "iam_bindings_customer_owner_delete" ON public.iam_bindings
  FOR DELETE TO authenticated
  USING (
    entity_type = 'customer'
    AND entity_id = auth.uid()::text
    AND user_id <> auth.uid()
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.iam_bindings TO authenticated;
GRANT ALL ON TABLE public.iam_bindings TO postgres, service_role, authenticator;

NOTIFY pgrst, 'reload schema';
