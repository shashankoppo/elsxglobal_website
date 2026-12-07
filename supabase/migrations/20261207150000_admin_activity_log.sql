-- Ops activity log for admin control-plane actions (suspend, refund, provision, etc.)
CREATE TABLE IF NOT EXISTS public.admin_activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_email text,
  admin_user_id uuid,
  type text NOT NULL,
  description text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_activity_log_created_at
  ON public.admin_activity_log (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_activity_log_type
  ON public.admin_activity_log (type);

ALTER TABLE public.admin_activity_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin_activity_log_service_all" ON public.admin_activity_log;
CREATE POLICY "admin_activity_log_service_all" ON public.admin_activity_log
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

GRANT ALL ON public.admin_activity_log TO service_role;
GRANT SELECT ON public.admin_activity_log TO authenticated;
