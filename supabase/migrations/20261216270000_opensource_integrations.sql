-- Open-source integration plane (ConeShare VDR, Nextcloud, MinIO, OnlyOffice, Matrix)
-- Bindings map VaultHost deal rooms ↔ external OSS instances.

CREATE TABLE IF NOT EXISTS public.oss_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL
    CHECK (provider IN (
      'coneshare', 'nextcloud', 'minio', 'onlyoffice', 'collabora',
      'matrix', 'n8n', 'outline', 'other'
    )),
  name text NOT NULL,
  base_url text NOT NULL,
  status text NOT NULL DEFAULT 'configured'
    CHECK (status IN ('configured', 'online', 'degraded', 'disabled')),
  auth_mode text NOT NULL DEFAULT 'api_key'
    CHECK (auth_mode IN ('api_key', 'bearer', 'basic', 'oidc', 'none')),
  -- Secrets stored server-side only; never returned to browser unmasked
  api_key_cipher text,
  username text,
  password_cipher text,
  extra jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_health_at timestamptz,
  last_health_ok boolean,
  last_health_detail text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, name)
);

CREATE TABLE IF NOT EXISTS public.deal_room_oss_bindings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.deal_rooms(id) ON DELETE CASCADE,
  integration_id uuid NOT NULL REFERENCES public.oss_integrations(id) ON DELETE CASCADE,
  external_type text NOT NULL DEFAULT 'dataroom'
    CHECK (external_type IN ('dataroom', 'folder', 'document', 'share_link', 'space', 'channel')),
  external_id text,
  external_url text,
  share_url text,
  watermark boolean NOT NULL DEFAULT true,
  nda_gate boolean NOT NULL DEFAULT true,
  download_allowed boolean NOT NULL DEFAULT false,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (room_id, integration_id, external_type)
);

CREATE INDEX IF NOT EXISTS deal_room_oss_bindings_room_idx
  ON public.deal_room_oss_bindings (room_id);

CREATE TABLE IF NOT EXISTS public.oss_share_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  binding_id uuid REFERENCES public.deal_room_oss_bindings(id) ON DELETE SET NULL,
  room_id uuid REFERENCES public.deal_rooms(id) ON DELETE SET NULL,
  provider text NOT NULL,
  event_type text NOT NULL,
  viewer_email text,
  document_id text,
  page integer,
  duration_ms integer,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS oss_share_events_room_idx
  ON public.oss_share_events (room_id, created_at DESC);

ALTER TABLE public.deal_rooms
  ADD COLUMN IF NOT EXISTS oss_provider text;

ALTER TABLE public.deal_rooms
  ADD COLUMN IF NOT EXISTS oss_external_url text;

ALTER TABLE public.oss_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deal_room_oss_bindings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oss_share_events ENABLE ROW LEVEL SECURITY;

-- service_role manages integrations; participants can read bindings for their rooms
DROP POLICY IF EXISTS oss_bindings_participant_select ON public.deal_room_oss_bindings;
CREATE POLICY oss_bindings_participant_select ON public.deal_room_oss_bindings
  FOR SELECT TO authenticated
  USING (
    room_id IN (SELECT id FROM public.deal_rooms WHERE owner_user_id = auth.uid())
    OR room_id IN (
      SELECT room_id FROM public.deal_room_participants
      WHERE user_id = auth.uid() AND invite_status = 'accepted'
    )
  );

DROP POLICY IF EXISTS oss_events_participant_select ON public.oss_share_events;
CREATE POLICY oss_events_participant_select ON public.oss_share_events
  FOR SELECT TO authenticated
  USING (
    room_id IN (SELECT id FROM public.deal_rooms WHERE owner_user_id = auth.uid())
    OR room_id IN (
      SELECT room_id FROM public.deal_room_participants
      WHERE user_id = auth.uid() AND invite_status = 'accepted'
    )
  );

GRANT SELECT ON public.deal_room_oss_bindings TO authenticated;
GRANT SELECT ON public.oss_share_events TO authenticated;
GRANT ALL ON public.oss_integrations TO postgres, service_role, authenticator;
GRANT ALL ON public.deal_room_oss_bindings TO postgres, service_role, authenticator;
GRANT ALL ON public.oss_share_events TO postgres, service_role, authenticator;
