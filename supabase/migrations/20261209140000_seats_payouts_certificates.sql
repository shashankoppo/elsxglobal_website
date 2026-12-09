-- Company seats use iam_bindings. These tables record reseller payouts
-- and certificate requests. A row is not a bank transfer or a live certificate.

CREATE TABLE IF NOT EXISTS public.reseller_payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id UUID NOT NULL,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  status TEXT NOT NULL DEFAULT 'recorded' CHECK (status IN ('recorded')),
  note TEXT NOT NULL,
  recorded_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reseller_payouts_reseller
  ON public.reseller_payouts (reseller_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.certificate_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  service_id UUID,
  domain TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('issued', 'failed')),
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_certificate_requests_user
  ON public.certificate_requests (user_id, created_at DESC);

ALTER TABLE public.reseller_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reseller_payouts_service" ON public.reseller_payouts;
CREATE POLICY "reseller_payouts_service" ON public.reseller_payouts
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "certificate_requests_own" ON public.certificate_requests;
CREATE POLICY "certificate_requests_own" ON public.certificate_requests
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "certificate_requests_service" ON public.certificate_requests;
CREATE POLICY "certificate_requests_service" ON public.certificate_requests
  FOR ALL TO service_role USING (true) WITH CHECK (true);

GRANT ALL ON TABLE public.reseller_payouts TO postgres, service_role, authenticator;
GRANT SELECT ON TABLE public.certificate_requests TO authenticated;
GRANT ALL ON TABLE public.certificate_requests TO postgres, service_role, authenticator;

NOTIFY pgrst, 'reload schema';
