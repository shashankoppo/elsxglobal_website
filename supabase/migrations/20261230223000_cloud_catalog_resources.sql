-- Account catalog resources, state, and events for desks that run on this deployment.
CREATE TABLE IF NOT EXISTS public.cloud_catalog_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'recorded',
  environment TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind, name)
);

CREATE INDEX IF NOT EXISTS idx_cloud_catalog_resources_user_kind
  ON public.cloud_catalog_resources (user_id, kind, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_cloud_catalog_resources_kind_name
  ON public.cloud_catalog_resources (kind, name);

ALTER TABLE public.cloud_catalog_resources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "catalog_resources_select_own" ON public.cloud_catalog_resources;
CREATE POLICY "catalog_resources_select_own" ON public.cloud_catalog_resources
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "catalog_resources_write_own" ON public.cloud_catalog_resources;
CREATE POLICY "catalog_resources_write_own" ON public.cloud_catalog_resources
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.cloud_catalog_state (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  resource_id UUID NOT NULL REFERENCES public.cloud_catalog_resources(id) ON DELETE CASCADE,
  state_key TEXT NOT NULL,
  state_value TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (resource_id, state_key)
);

CREATE INDEX IF NOT EXISTS idx_cloud_catalog_state_resource
  ON public.cloud_catalog_state (resource_id, state_key);

ALTER TABLE public.cloud_catalog_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "catalog_state_select_own" ON public.cloud_catalog_state;
CREATE POLICY "catalog_state_select_own" ON public.cloud_catalog_state
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "catalog_state_write_own" ON public.cloud_catalog_state;
CREATE POLICY "catalog_state_write_own" ON public.cloud_catalog_state
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.cloud_catalog_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  resource_id UUID REFERENCES public.cloud_catalog_resources(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  action TEXT NOT NULL,
  outcome TEXT NOT NULL DEFAULT 'info',
  detail TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cloud_catalog_events_user_created
  ON public.cloud_catalog_events (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_cloud_catalog_events_kind
  ON public.cloud_catalog_events (user_id, kind, created_at DESC);

ALTER TABLE public.cloud_catalog_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "catalog_events_select_own" ON public.cloud_catalog_events;
CREATE POLICY "catalog_events_select_own" ON public.cloud_catalog_events
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "catalog_events_write_own" ON public.cloud_catalog_events;
CREATE POLICY "catalog_events_write_own" ON public.cloud_catalog_events
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
