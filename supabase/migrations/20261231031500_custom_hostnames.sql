-- Custom hostname records. DNS and TLS status are observed, not issued here.
CREATE TABLE IF NOT EXISTS public.custom_hostnames (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  hostname TEXT NOT NULL,
  origin TEXT,
  environment TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  dns_status TEXT NOT NULL DEFAULT 'pending',
  dns_detail TEXT,
  cname_records TEXT[] NOT NULL DEFAULT '{}',
  addresses TEXT[] NOT NULL DEFAULT '{}',
  cert_status TEXT NOT NULL DEFAULT 'pending',
  cert_detail TEXT,
  cert_subject TEXT,
  cert_issuer TEXT,
  cert_not_after TIMESTAMPTZ,
  cert_fingerprint TEXT,
  last_checked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (hostname)
);

CREATE INDEX IF NOT EXISTS idx_custom_hostnames_user_updated
  ON public.custom_hostnames (user_id, updated_at DESC);

ALTER TABLE public.custom_hostnames ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "custom_hostnames_own" ON public.custom_hostnames;
CREATE POLICY "custom_hostnames_own" ON public.custom_hostnames
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.custom_hostnames TO authenticated;
GRANT ALL ON TABLE public.custom_hostnames TO postgres, service_role;

CREATE TABLE IF NOT EXISTS public.custom_hostname_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  hostname_id UUID REFERENCES public.custom_hostnames(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  outcome TEXT NOT NULL DEFAULT 'info',
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_custom_hostname_events_user_created
  ON public.custom_hostname_events (user_id, created_at DESC);

ALTER TABLE public.custom_hostname_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "custom_hostname_events_own" ON public.custom_hostname_events;
CREATE POLICY "custom_hostname_events_own" ON public.custom_hostname_events
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT ON TABLE public.custom_hostname_events TO authenticated;
GRANT ALL ON TABLE public.custom_hostname_events TO postgres, service_role;

NOTIFY pgrst, 'reload schema';
