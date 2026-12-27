-- Partner operations desk: infra / delivery / reseller work items.
-- Approval still does not attach nodes or unsupervised delivery.
-- Owners read and write their own rows; staff operate through the admin API.

CREATE TABLE IF NOT EXISTS public.partner_ops_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  application_id UUID,
  program TEXT NOT NULL CHECK (program IN ('reseller', 'infra', 'delivery')),
  kind TEXT NOT NULL CHECK (kind IN ('capacity_update', 'work_request', 'escalation', 'support')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  region TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'waiting', 'closed')),
  staff_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_partner_ops_items_user
  ON public.partner_ops_items(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_partner_ops_items_status
  ON public.partner_ops_items(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_partner_ops_items_program
  ON public.partner_ops_items(program, status);

ALTER TABLE public.partner_ops_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "partner_ops_items_service" ON public.partner_ops_items;
CREATE POLICY "partner_ops_items_service" ON public.partner_ops_items
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "partner_ops_items_own_select" ON public.partner_ops_items;
CREATE POLICY "partner_ops_items_own_select" ON public.partner_ops_items
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "partner_ops_items_own_insert" ON public.partner_ops_items;
CREATE POLICY "partner_ops_items_own_insert" ON public.partner_ops_items
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND status = 'open' AND staff_note IS NULL);

DROP POLICY IF EXISTS "partner_ops_items_own_update" ON public.partner_ops_items;
CREATE POLICY "partner_ops_items_own_update" ON public.partner_ops_items
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT ALL ON TABLE public.partner_ops_items TO postgres, service_role, authenticator;
GRANT SELECT, INSERT ON TABLE public.partner_ops_items TO authenticated;
GRANT UPDATE (title, body, region, status, updated_at) ON TABLE public.partner_ops_items TO authenticated;

NOTIFY pgrst, 'reload schema';
