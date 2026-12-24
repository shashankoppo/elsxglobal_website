-- First-party VaultVDR. ConeShare stays an optional adapter, not the product kernel.

CREATE TABLE IF NOT EXISTS public.vdr_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL,
  title TEXT NOT NULL,
  nda_required BOOLEAN NOT NULL DEFAULT true,
  watermark BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS vdr_rooms_owner_idx ON public.vdr_rooms (owner_user_id);

CREATE TABLE IF NOT EXISTS public.vdr_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.vdr_rooms(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  storage_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS vdr_documents_room_idx ON public.vdr_documents (room_id);

CREATE TABLE IF NOT EXISTS public.vdr_share_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.vdr_rooms(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  token_prefix TEXT NOT NULL,
  watermark BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS vdr_share_links_room_idx ON public.vdr_share_links (room_id);

ALTER TABLE public.vdr_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vdr_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vdr_share_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vdr_rooms_owner ON public.vdr_rooms;
CREATE POLICY vdr_rooms_owner
  ON public.vdr_rooms
  FOR ALL
  TO authenticated
  USING (owner_user_id = auth.uid())
  WITH CHECK (owner_user_id = auth.uid());

DROP POLICY IF EXISTS vdr_documents_owner ON public.vdr_documents;
CREATE POLICY vdr_documents_owner
  ON public.vdr_documents
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.vdr_rooms r
      WHERE r.id = room_id AND r.owner_user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.vdr_rooms r
      WHERE r.id = room_id AND r.owner_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS vdr_share_links_owner ON public.vdr_share_links;
CREATE POLICY vdr_share_links_owner
  ON public.vdr_share_links
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.vdr_rooms r
      WHERE r.id = room_id AND r.owner_user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.vdr_rooms r
      WHERE r.id = room_id AND r.owner_user_id = auth.uid()
    )
  );
