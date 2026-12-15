-- Platform SOPs / runbooks — manageable, API-first, synced with KB + Action Gateway
-- Idempotent. Does not write confirmed_at.

CREATE TABLE IF NOT EXISTS public.platform_sops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'ops'
    CHECK (category IN (
      'ops', 'security', 'billing', 'reseller', 'fulfillment', 'incident', 'ai', 'connector', 'compliance'
    )),
  audience TEXT NOT NULL DEFAULT 'staff'
    CHECK (audience IN ('staff', 'reseller', 'customer', 'partner', 'public')),
  risk_tier INTEGER NOT NULL DEFAULT 0 CHECK (risk_tier BETWEEN 0 AND 3),
  status TEXT NOT NULL DEFAULT 'published'
    CHECK (status IN ('draft', 'published', 'retired')),
  summary TEXT NOT NULL DEFAULT '',
  kb_slug TEXT,
  connector_id TEXT,
  target_service TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 100,
  source TEXT NOT NULL DEFAULT 'registry'
    CHECK (source IN ('registry', 'admin', 'import')),
  created_by UUID,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_platform_sops_category ON public.platform_sops (category, status, sort_order);
CREATE INDEX IF NOT EXISTS idx_platform_sops_audience ON public.platform_sops (audience, status);
CREATE INDEX IF NOT EXISTS idx_platform_sops_kb ON public.platform_sops (kb_slug);

CREATE TABLE IF NOT EXISTS public.platform_sop_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sop_id UUID NOT NULL REFERENCES public.platform_sops(id) ON DELETE CASCADE,
  step_order INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  action_hint TEXT,
  is_human_gate BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (sop_id, step_order)
);

CREATE INDEX IF NOT EXISTS idx_platform_sop_steps_sop ON public.platform_sop_steps (sop_id, step_order);

CREATE TABLE IF NOT EXISTS public.platform_sop_formats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sop_id UUID NOT NULL REFERENCES public.platform_sops(id) ON DELETE CASCADE,
  format_key TEXT NOT NULL,
  label TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT 'text/plain',
  template_body TEXT NOT NULL,
  UNIQUE (sop_id, format_key)
);

ALTER TABLE public.platform_sops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_sop_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_sop_formats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "platform_sops_service" ON public.platform_sops;
CREATE POLICY "platform_sops_service" ON public.platform_sops
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "platform_sops_read_published" ON public.platform_sops;
CREATE POLICY "platform_sops_read_published" ON public.platform_sops
  FOR SELECT TO authenticated
  USING (
    status = 'published'
    AND audience IN ('public', 'customer', 'reseller', 'partner', 'staff')
  );

DROP POLICY IF EXISTS "platform_sop_steps_service" ON public.platform_sop_steps;
CREATE POLICY "platform_sop_steps_service" ON public.platform_sop_steps
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "platform_sop_steps_read" ON public.platform_sop_steps;
CREATE POLICY "platform_sop_steps_read" ON public.platform_sop_steps
  FOR SELECT TO authenticated
  USING (
    sop_id IN (
      SELECT id FROM public.platform_sops
      WHERE status = 'published'
    )
  );

DROP POLICY IF EXISTS "platform_sop_formats_service" ON public.platform_sop_formats;
CREATE POLICY "platform_sop_formats_service" ON public.platform_sop_formats
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "platform_sop_formats_read" ON public.platform_sop_formats;
CREATE POLICY "platform_sop_formats_read" ON public.platform_sop_formats
  FOR SELECT TO authenticated
  USING (
    sop_id IN (
      SELECT id FROM public.platform_sops
      WHERE status = 'published'
    )
  );

GRANT SELECT ON public.platform_sops TO authenticated;
GRANT SELECT ON public.platform_sop_steps TO authenticated;
GRANT SELECT ON public.platform_sop_formats TO authenticated;
GRANT ALL ON public.platform_sops TO postgres, service_role, authenticator;
GRANT ALL ON public.platform_sop_steps TO postgres, service_role, authenticator;
GRANT ALL ON public.platform_sop_formats TO postgres, service_role, authenticator;

NOTIFY pgrst, 'reload schema';
