-- Portal lifecycle reads the caller's own reseller status with the signed-in
-- client. RLS already limits SELECT to user_id = auth.uid(); authenticated
-- still needs table privilege so PostgREST can apply that policy.

ALTER TABLE public.resellers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "resellers_select_policy" ON public.resellers;
CREATE POLICY "resellers_select_policy" ON public.resellers
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR is_admin_user(auth.uid())
  );

GRANT SELECT ON TABLE public.resellers TO authenticated;
GRANT ALL ON TABLE public.resellers TO postgres, service_role, authenticator;

NOTIFY pgrst, 'reload schema';
