-- Reseller brand kit + signed partner webhooks (control-plane grade)

ALTER TABLE public.resellers
  ADD COLUMN IF NOT EXISTS brand_logo_url TEXT,
  ADD COLUMN IF NOT EXISTS brand_support_email TEXT,
  ADD COLUMN IF NOT EXISTS brand_primary_color TEXT,
  ADD COLUMN IF NOT EXISTS brand_tagline TEXT,
  ADD COLUMN IF NOT EXISTS brand_website_url TEXT;

CREATE TABLE IF NOT EXISTS public.reseller_webhook_endpoints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id UUID NOT NULL REFERENCES public.resellers(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  description TEXT,
  secret_hash TEXT NOT NULL,
  secret_prefix TEXT NOT NULL,
  secret_cipher TEXT,
  events TEXT[] NOT NULL DEFAULT ARRAY['order.created', 'order.paid', 'payout.recorded', 'customer.linked']::TEXT[],
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reseller_webhook_endpoints_reseller
  ON public.reseller_webhook_endpoints (reseller_id, is_active);

CREATE TABLE IF NOT EXISTS public.reseller_webhook_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id UUID NOT NULL REFERENCES public.resellers(id) ON DELETE CASCADE,
  endpoint_id UUID NOT NULL REFERENCES public.reseller_webhook_endpoints(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  response_status INTEGER,
  response_body TEXT,
  attempt INTEGER NOT NULL DEFAULT 1,
  success BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reseller_webhook_deliveries_reseller
  ON public.reseller_webhook_deliveries (reseller_id, created_at DESC);

ALTER TABLE public.reseller_webhook_endpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reseller_webhook_deliveries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reseller_webhook_endpoints_service" ON public.reseller_webhook_endpoints;
CREATE POLICY "reseller_webhook_endpoints_service" ON public.reseller_webhook_endpoints
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "reseller_webhook_endpoints_own" ON public.reseller_webhook_endpoints;
CREATE POLICY "reseller_webhook_endpoints_own" ON public.reseller_webhook_endpoints
  FOR ALL TO authenticated
  USING (
    reseller_id IN (SELECT id FROM public.resellers WHERE user_id = auth.uid())
    OR (auth.jwt() -> 'app_metadata' ->> 'reseller_id')::uuid = reseller_id
  )
  WITH CHECK (
    reseller_id IN (SELECT id FROM public.resellers WHERE user_id = auth.uid())
    OR (auth.jwt() -> 'app_metadata' ->> 'reseller_id')::uuid = reseller_id
  );

DROP POLICY IF EXISTS "reseller_webhook_deliveries_service" ON public.reseller_webhook_deliveries;
CREATE POLICY "reseller_webhook_deliveries_service" ON public.reseller_webhook_deliveries
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "reseller_webhook_deliveries_own_select" ON public.reseller_webhook_deliveries;
CREATE POLICY "reseller_webhook_deliveries_own_select" ON public.reseller_webhook_deliveries
  FOR SELECT TO authenticated
  USING (
    reseller_id IN (SELECT id FROM public.resellers WHERE user_id = auth.uid())
    OR (auth.jwt() -> 'app_metadata' ->> 'reseller_id')::uuid = reseller_id
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.reseller_webhook_endpoints TO authenticated;
GRANT SELECT ON public.reseller_webhook_deliveries TO authenticated;
GRANT ALL ON public.reseller_webhook_endpoints TO postgres, service_role, authenticator;
GRANT ALL ON public.reseller_webhook_deliveries TO postgres, service_role, authenticator;

NOTIFY pgrst, 'reload schema';
