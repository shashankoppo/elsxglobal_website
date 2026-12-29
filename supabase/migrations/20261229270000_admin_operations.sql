-- Admin operations: staff notes, record tags, daily tasks, incidents, saved views.

CREATE TABLE IF NOT EXISTS public.admin_ops_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity text NOT NULL,
  entity_id text NOT NULL,
  body text NOT NULL,
  author_id uuid,
  author_email text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_admin_ops_notes_entity ON public.admin_ops_notes (entity, entity_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.admin_ops_records (
  entity text NOT NULL,
  entity_id text NOT NULL,
  tags text[] NOT NULL DEFAULT '{}',
  owner_email text NOT NULL DEFAULT '',
  flagged boolean NOT NULL DEFAULT false,
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (entity, entity_id)
);

CREATE TABLE IF NOT EXISTS public.admin_ops_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  detail text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open',
  priority text NOT NULL DEFAULT 'normal',
  assignee_email text NOT NULL DEFAULT '',
  due_at timestamptz,
  entity text NOT NULL DEFAULT '',
  entity_id text NOT NULL DEFAULT '',
  href text NOT NULL DEFAULT '',
  created_by text NOT NULL DEFAULT '',
  completed_by text NOT NULL DEFAULT '',
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_admin_ops_tasks_status ON public.admin_ops_tasks (status, due_at);
CREATE INDEX IF NOT EXISTS idx_admin_ops_tasks_entity ON public.admin_ops_tasks (entity, entity_id);

CREATE TABLE IF NOT EXISTS public.admin_ops_incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  kind text NOT NULL DEFAULT 'incident',
  severity text NOT NULL DEFAULT 'minor',
  status text NOT NULL DEFAULT 'investigating',
  starts_at timestamptz,
  ends_at timestamptz,
  audience text NOT NULL DEFAULT 'internal',
  notified_count integer NOT NULL DEFAULT 0,
  created_by text NOT NULL DEFAULT '',
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_admin_ops_incidents_status ON public.admin_ops_incidents (status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.admin_ops_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  desk text NOT NULL,
  name text NOT NULL,
  state jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, desk, name)
);

ALTER TABLE public.admin_ops_notes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin_ops_notes_service_role" ON public.admin_ops_notes;
CREATE POLICY "admin_ops_notes_service_role" ON public.admin_ops_notes FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.admin_ops_notes FROM anon, authenticated;
GRANT ALL ON TABLE public.admin_ops_notes TO postgres, service_role;
ALTER TABLE public.admin_ops_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin_ops_records_service_role" ON public.admin_ops_records;
CREATE POLICY "admin_ops_records_service_role" ON public.admin_ops_records FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.admin_ops_records FROM anon, authenticated;
GRANT ALL ON TABLE public.admin_ops_records TO postgres, service_role;
ALTER TABLE public.admin_ops_tasks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin_ops_tasks_service_role" ON public.admin_ops_tasks;
CREATE POLICY "admin_ops_tasks_service_role" ON public.admin_ops_tasks FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.admin_ops_tasks FROM anon, authenticated;
GRANT ALL ON TABLE public.admin_ops_tasks TO postgres, service_role;
ALTER TABLE public.admin_ops_incidents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin_ops_incidents_service_role" ON public.admin_ops_incidents;
CREATE POLICY "admin_ops_incidents_service_role" ON public.admin_ops_incidents FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.admin_ops_incidents FROM anon, authenticated;
GRANT ALL ON TABLE public.admin_ops_incidents TO postgres, service_role;
ALTER TABLE public.admin_ops_views ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin_ops_views_service_role" ON public.admin_ops_views;
CREATE POLICY "admin_ops_views_service_role" ON public.admin_ops_views FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON TABLE public.admin_ops_views FROM anon, authenticated;
GRANT ALL ON TABLE public.admin_ops_views TO postgres, service_role;
NOTIFY pgrst, 'reload schema';
