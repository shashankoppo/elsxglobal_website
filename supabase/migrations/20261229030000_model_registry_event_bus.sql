-- Platform event bus persistence. Model registry lives in code (lib/models/registry.ts).
-- Idempotent for migrate.mjs re-runs.

CREATE TABLE IF NOT EXISTS public.platform_bus_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel text NOT NULL,
  event_type text NOT NULL,
  model_id text,
  record_id text,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  audience text NOT NULL DEFAULT 'staff',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_platform_bus_events_created
  ON public.platform_bus_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_platform_bus_events_channel
  ON public.platform_bus_events (channel, created_at DESC);

ALTER TABLE public.platform_bus_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "platform_bus_events_staff_select" ON public.platform_bus_events;
CREATE POLICY "platform_bus_events_staff_select" ON public.platform_bus_events
  FOR SELECT TO authenticated
  USING (public.is_admin_user(auth.uid()));

DROP POLICY IF EXISTS "platform_bus_events_own_audience" ON public.platform_bus_events;
CREATE POLICY "platform_bus_events_own_audience" ON public.platform_bus_events
  FOR SELECT TO authenticated
  USING (
    audience = 'user'
    AND (payload->>'userId') = auth.uid()::text
  );
