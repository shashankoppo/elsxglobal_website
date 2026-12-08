-- Customer lifecycle notes: offboard requests and staff confirmations.
-- Writing a row does not terminate a service or delete invoices.

CREATE TABLE IF NOT EXISTS public.account_lifecycle_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  journey TEXT NOT NULL,
  stage TEXT NOT NULL,
  actor TEXT NOT NULL CHECK (actor IN ('customer', 'staff')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_account_lifecycle_events_user
  ON public.account_lifecycle_events (user_id, created_at DESC);

ALTER TABLE public.account_lifecycle_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "lifecycle_events_select_own" ON public.account_lifecycle_events;
CREATE POLICY "lifecycle_events_select_own" ON public.account_lifecycle_events
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "lifecycle_events_insert_offboard" ON public.account_lifecycle_events;
CREATE POLICY "lifecycle_events_insert_offboard" ON public.account_lifecycle_events
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND actor = 'customer'
    AND journey = 'offboard'
    AND stage = 'offboard_requested'
  );

DROP POLICY IF EXISTS "lifecycle_events_service" ON public.account_lifecycle_events;
CREATE POLICY "lifecycle_events_service" ON public.account_lifecycle_events
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

GRANT SELECT, INSERT ON TABLE public.account_lifecycle_events TO authenticated;
GRANT ALL ON TABLE public.account_lifecycle_events TO postgres, service_role, authenticator;

NOTIFY pgrst, 'reload schema';
