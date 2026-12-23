-- Containers console: per-account namespace names and workload inventory.
-- No orchestrator is provisioned by this migration.

UPDATE public.cloud_containers c
SET namespace = left(COALESCE(c.namespace, c.name, 'ns'), 50) || '-' || left(replace(c.id::text, '-', ''), 8)
WHERE EXISTS (
  SELECT 1
  FROM public.cloud_containers o
  WHERE o.user_id = c.user_id
    AND COALESCE(o.namespace, o.name) = COALESCE(c.namespace, c.name)
    AND o.id < c.id
);

ALTER TABLE public.cloud_containers DROP CONSTRAINT IF EXISTS cloud_containers_namespace_key;
DROP INDEX IF EXISTS public.cloud_containers_namespace_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_cloud_containers_user_namespace
  ON public.cloud_containers (user_id, namespace);

CREATE TABLE IF NOT EXISTS public.cloud_container_workloads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  namespace_id UUID NOT NULL REFERENCES public.cloud_containers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  image TEXT NOT NULL,
  requested_replicas INTEGER,
  container_port INTEGER,
  status TEXT NOT NULL DEFAULT 'recorded',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cloud_container_workloads_ns_name
  ON public.cloud_container_workloads (namespace_id, name);

CREATE INDEX IF NOT EXISTS idx_cloud_container_workloads_user_id
  ON public.cloud_container_workloads (user_id);

CREATE INDEX IF NOT EXISTS idx_cloud_container_workloads_namespace_id
  ON public.cloud_container_workloads (namespace_id);

ALTER TABLE public.cloud_containers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cloud_container_workloads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own cloud_containers" ON public.cloud_containers;
CREATE POLICY "Users can manage own cloud_containers" ON public.cloud_containers
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can manage own cloud_container_workloads" ON public.cloud_container_workloads;
CREATE POLICY "Users can manage own cloud_container_workloads" ON public.cloud_container_workloads
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

NOTIFY pgrst, 'reload schema';
