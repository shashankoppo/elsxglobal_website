-- Durable consumer deliveries for the platform event bus.
ALTER TABLE public.platform_bus_events
  ADD COLUMN IF NOT EXISTS envelope_id UUID,
  ADD COLUMN IF NOT EXISTS schema_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published';

CREATE TABLE IF NOT EXISTS public.platform_bus_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID REFERENCES public.platform_bus_events(id) ON DELETE CASCADE,
  consumer TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, consumer)
);

CREATE INDEX IF NOT EXISTS idx_platform_bus_deliveries_status
  ON public.platform_bus_deliveries (status, updated_at DESC);

ALTER TABLE public.platform_bus_deliveries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "platform_bus_deliveries_staff_select" ON public.platform_bus_deliveries;
CREATE POLICY "platform_bus_deliveries_staff_select" ON public.platform_bus_deliveries
  FOR SELECT TO authenticated
  USING (public.is_admin_user(auth.uid()));

DROP POLICY IF EXISTS "platform_bus_deliveries_service" ON public.platform_bus_deliveries;
CREATE POLICY "platform_bus_deliveries_service" ON public.platform_bus_deliveries
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

GRANT SELECT ON TABLE public.platform_bus_deliveries TO authenticated;
GRANT ALL ON TABLE public.platform_bus_deliveries TO postgres, service_role;

NOTIFY pgrst, 'reload schema';
