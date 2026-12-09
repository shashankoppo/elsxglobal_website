-- Record the provider project id without inventing a host or key.
ALTER TABLE public.cloud_databases
  ADD COLUMN IF NOT EXISTS external_ref TEXT,
  ADD COLUMN IF NOT EXISTS api_url TEXT;

COMMENT ON COLUMN public.cloud_databases.external_ref IS 'Provider project reference returned by the database API. Null when no provider id exists.';
COMMENT ON COLUMN public.cloud_databases.api_url IS 'API URL returned by the provider. Null when the provider did not supply one.';
