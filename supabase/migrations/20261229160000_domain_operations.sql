-- Append-only domain operation log for NameSilo mutations.
-- Auth codes stay on this table and are not copied into public ticket text.

CREATE TABLE IF NOT EXISTS public.domain_operations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id uuid,
  user_id uuid,
  domain text NOT NULL,
  operation text NOT NULL,
  idempotency_key text NOT NULL,
  status text NOT NULL DEFAULT 'started',
  request_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  auth_code text,
  response_code text,
  response_detail text,
  actor text NOT NULL DEFAULT 'system',
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS domain_operations_idempotency_uidx
  ON public.domain_operations (idempotency_key);

CREATE INDEX IF NOT EXISTS domain_operations_domain_idx
  ON public.domain_operations (domain, created_at DESC);

ALTER TABLE public.domain_operations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "domain_operations_service_role" ON public.domain_operations;
CREATE POLICY "domain_operations_service_role" ON public.domain_operations
  FOR ALL TO service_role USING (true) WITH CHECK (true);

GRANT ALL ON TABLE public.domain_operations TO postgres, service_role;

NOTIFY pgrst, 'reload schema';
