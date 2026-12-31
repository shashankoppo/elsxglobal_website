-- Additive Pages Functions / env vars and worker variables / custom hostname.
-- Existing rows stay readable. No destructive changes.

ALTER TABLE public.cloud_pages_projects
  ADD COLUMN IF NOT EXISTS functions JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.cloud_pages_projects
  ADD COLUMN IF NOT EXISTS env_vars JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.cloud_workers
  ADD COLUMN IF NOT EXISTS env_vars JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.cloud_workers
  ADD COLUMN IF NOT EXISTS custom_hostname TEXT;
