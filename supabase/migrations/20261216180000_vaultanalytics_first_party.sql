-- First-party VaultAnalytics (competitor Mixpanel is NOT integrated)
CREATE TABLE IF NOT EXISTS public.analytics_sites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  org_id UUID,
  reseller_id UUID,
  name TEXT NOT NULL,
  domain TEXT,
  write_key_hash TEXT NOT NULL,
  write_key_prefix TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analytics_sites_user ON public.analytics_sites (user_id);
CREATE INDEX IF NOT EXISTS idx_analytics_sites_org ON public.analytics_sites (org_id);
CREATE INDEX IF NOT EXISTS idx_analytics_sites_reseller ON public.analytics_sites (reseller_id);

CREATE TABLE IF NOT EXISTS public.analytics_events (
  id BIGSERIAL PRIMARY KEY,
  site_id UUID NOT NULL REFERENCES public.analytics_sites(id) ON DELETE CASCADE,
  event_name TEXT NOT NULL DEFAULT 'pageview',
  path TEXT,
  referrer TEXT,
  properties JSONB NOT NULL DEFAULT '{}'::jsonb,
  visitor_id TEXT,
  session_id TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analytics_events_site_time
  ON public.analytics_events (site_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_name
  ON public.analytics_events (site_id, event_name, occurred_at DESC);

ALTER TABLE public.analytics_sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "analytics_sites_owner_select" ON public.analytics_sites;
CREATE POLICY "analytics_sites_owner_select" ON public.analytics_sites
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    OR (auth.jwt() -> 'app_metadata' ->> 'reseller_id') IS NOT NULL
       AND reseller_id::text = (auth.jwt() -> 'app_metadata' ->> 'reseller_id')
  );

DROP POLICY IF EXISTS "analytics_sites_owner_insert" ON public.analytics_sites;
CREATE POLICY "analytics_sites_owner_insert" ON public.analytics_sites
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

DROP POLICY IF EXISTS "analytics_sites_owner_update" ON public.analytics_sites;
CREATE POLICY "analytics_sites_owner_update" ON public.analytics_sites
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

DROP POLICY IF EXISTS "analytics_events_owner_select" ON public.analytics_events;
CREATE POLICY "analytics_events_owner_select" ON public.analytics_events
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.analytics_sites s
      WHERE s.id = site_id
        AND (
          s.user_id = auth.uid()
          OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
        )
    )
  );

-- Ingest uses service role / write-key path (no direct client INSERT on events)
GRANT SELECT, INSERT, UPDATE ON public.analytics_sites TO authenticated;
GRANT SELECT ON public.analytics_events TO authenticated;
GRANT ALL ON public.analytics_sites TO service_role;
GRANT ALL ON public.analytics_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.analytics_events_id_seq TO service_role;
