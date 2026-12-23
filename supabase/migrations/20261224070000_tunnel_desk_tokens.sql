-- Tunnel desk: hash connector tokens, keep planned hostnames unique,
-- and isolate rows to the signed-in owner.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE public.cloud_tunnels
  ADD COLUMN IF NOT EXISTS token_hash TEXT,
  ADD COLUMN IF NOT EXISTS token_prefix TEXT,
  ADD COLUMN IF NOT EXISTS connected_at TIMESTAMPTZ;

UPDATE public.cloud_tunnels
SET name = left(coalesce(nullif(name, ''), 'tunnel'), 50) || '-' || left(replace(id::text, '-', ''), 8)
WHERE EXISTS (
  SELECT 1
  FROM public.cloud_tunnels o
  WHERE o.user_id = public.cloud_tunnels.user_id
    AND o.name = public.cloud_tunnels.name
    AND o.id < public.cloud_tunnels.id
);

UPDATE public.cloud_tunnels
SET
  token_hash = COALESCE(NULLIF(token_hash, ''), encode(digest(convert_to(token, 'UTF8'), 'sha256'), 'hex')),
  token_prefix = COALESCE(NULLIF(token_prefix, ''), left(token, 8)),
  token = ''
WHERE coalesce(token, '') <> '';

UPDATE public.cloud_tunnels
SET status = CASE
  WHEN status IN ('connected', 'active', 'online') THEN 'offline'
  WHEN status IN ('disconnected', 'offline') THEN 'offline'
  WHEN status = 'error' THEN 'error'
  ELSE 'provisioning'
END
WHERE status IS NULL
   OR status NOT IN ('online', 'offline', 'provisioning', 'error')
   OR status IN ('connected', 'active', 'disconnected');

ALTER TABLE public.cloud_tunnels
  ALTER COLUMN token SET DEFAULT '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_cloud_tunnels_user_name
  ON public.cloud_tunnels (user_id, name);

CREATE INDEX IF NOT EXISTS idx_cloud_tunnels_token_hash
  ON public.cloud_tunnels (token_hash);

ALTER TABLE public.cloud_tunnels ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own cloud_tunnels" ON public.cloud_tunnels;
CREATE POLICY "Users can manage own cloud_tunnels" ON public.cloud_tunnels
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Service role bypass cloud_tunnels" ON public.cloud_tunnels;
CREATE POLICY "Service role bypass cloud_tunnels" ON public.cloud_tunnels
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

NOTIFY pgrst, 'reload schema';
