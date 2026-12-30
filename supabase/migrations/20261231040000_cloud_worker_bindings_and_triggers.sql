-- Worker KV/queue/secret bindings and cron/queue trigger records.
-- Bindings table already exists; this adds seat-aware RLS and a triggers table.
-- Cron/queue fires are not scheduled by this migration.

CREATE TABLE IF NOT EXISTS public.cloud_worker_bindings (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id        UUID NOT NULL REFERENCES public.cloud_workers(id) ON DELETE CASCADE,
  binding_type     TEXT NOT NULL CHECK (binding_type IN ('kv_namespace', 'r2_bucket', 'd1_database', 'ai_gateway', 'queue', 'secret')),
  binding_name     TEXT NOT NULL,
  target_resource  TEXT NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(worker_id, binding_name)
);

CREATE TABLE IF NOT EXISTS public.cloud_worker_triggers (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id        UUID NOT NULL REFERENCES public.cloud_workers(id) ON DELETE CASCADE,
  trigger_type     TEXT NOT NULL CHECK (trigger_type IN ('cron', 'queue')),
  trigger_name     TEXT NOT NULL,
  schedule_or_resource TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'stored_not_scheduled'
                     CHECK (status IN ('stored_not_scheduled')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(worker_id, trigger_name)
);

CREATE INDEX IF NOT EXISTS idx_worker_bindings_worker
  ON public.cloud_worker_bindings (worker_id);

CREATE INDEX IF NOT EXISTS idx_worker_triggers_worker
  ON public.cloud_worker_triggers (worker_id);

ALTER TABLE public.cloud_worker_bindings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cloud_worker_triggers ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cloud_worker_bindings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cloud_worker_triggers TO authenticated;
GRANT ALL ON TABLE public.cloud_worker_bindings TO postgres, service_role;
GRANT ALL ON TABLE public.cloud_worker_triggers TO postgres, service_role;

DROP POLICY IF EXISTS "worker_bindings_select_seat" ON public.cloud_worker_bindings;
CREATE POLICY "worker_bindings_select_seat" ON public.cloud_worker_bindings
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.cloud_workers w
      WHERE w.id = cloud_worker_bindings.worker_id
        AND (
          w.tenant_id = auth.uid()::text
          OR public.is_active_customer_seat(w.tenant_id, ARRAY['operator', 'billing', 'viewer'])
        )
    )
  );

DROP POLICY IF EXISTS "worker_bindings_write_seat" ON public.cloud_worker_bindings;
CREATE POLICY "worker_bindings_write_seat" ON public.cloud_worker_bindings
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.cloud_workers w
      WHERE w.id = cloud_worker_bindings.worker_id
        AND (
          w.tenant_id = auth.uid()::text
          OR public.is_active_customer_seat(w.tenant_id, ARRAY['operator'])
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.cloud_workers w
      WHERE w.id = cloud_worker_bindings.worker_id
        AND (
          w.tenant_id = auth.uid()::text
          OR public.is_active_customer_seat(w.tenant_id, ARRAY['operator'])
        )
    )
  );

DROP POLICY IF EXISTS "worker_triggers_select_seat" ON public.cloud_worker_triggers;
CREATE POLICY "worker_triggers_select_seat" ON public.cloud_worker_triggers
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.cloud_workers w
      WHERE w.id = cloud_worker_triggers.worker_id
        AND (
          w.tenant_id = auth.uid()::text
          OR public.is_active_customer_seat(w.tenant_id, ARRAY['operator', 'billing', 'viewer'])
        )
    )
  );

DROP POLICY IF EXISTS "worker_triggers_write_seat" ON public.cloud_worker_triggers;
CREATE POLICY "worker_triggers_write_seat" ON public.cloud_worker_triggers
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.cloud_workers w
      WHERE w.id = cloud_worker_triggers.worker_id
        AND (
          w.tenant_id = auth.uid()::text
          OR public.is_active_customer_seat(w.tenant_id, ARRAY['operator'])
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.cloud_workers w
      WHERE w.id = cloud_worker_triggers.worker_id
        AND (
          w.tenant_id = auth.uid()::text
          OR public.is_active_customer_seat(w.tenant_id, ARRAY['operator'])
        )
    )
  );
