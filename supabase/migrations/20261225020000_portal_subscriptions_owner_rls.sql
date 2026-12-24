-- Portal subscription reads and renewal toggles use the signed-in client.
-- Tables already enable RLS; re-assert owner policies and authenticated grants.

ALTER TABLE public.hosting_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_hosting_subscriptions" ON public.hosting_subscriptions;
CREATE POLICY "select_own_hosting_subscriptions" ON public.hosting_subscriptions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "insert_own_hosting_subscriptions" ON public.hosting_subscriptions;
CREATE POLICY "insert_own_hosting_subscriptions" ON public.hosting_subscriptions
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "update_own_hosting_subscriptions" ON public.hosting_subscriptions;
CREATE POLICY "update_own_hosting_subscriptions" ON public.hosting_subscriptions
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE ON TABLE public.hosting_subscriptions TO authenticated;
GRANT ALL ON TABLE public.hosting_subscriptions TO postgres, service_role, authenticator;

NOTIFY pgrst, 'reload schema';
