-- Universal Deal Room + partnership collaboration settings
-- One room model for partner / reseller / quote / marketplace / investor contexts.

CREATE TABLE IF NOT EXISTS public.deal_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  summary text,
  kind text NOT NULL DEFAULT 'general'
    CHECK (kind IN (
      'general', 'partner', 'reseller', 'infra', 'delivery',
      'sales_quote', 'marketplace', 'investor', 'procurement'
    )),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'negotiating', 'accepted', 'closed', 'archived')),
  owner_user_id uuid NOT NULL,
  org_id uuid,
  reseller_id uuid REFERENCES public.resellers(id) ON DELETE SET NULL,
  partner_application_id uuid REFERENCES public.partner_applications(id) ON DELETE SET NULL,
  quote_id uuid REFERENCES public.sales_quotes(id) ON DELETE SET NULL,
  private_offer_id uuid,
  nda_required boolean NOT NULL DEFAULT true,
  nda_version text DEFAULT 'elsx-nda-2026-1',
  amount_paise integer,
  currency text NOT NULL DEFAULT 'INR',
  closes_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS deal_rooms_owner_idx ON public.deal_rooms (owner_user_id);
CREATE INDEX IF NOT EXISTS deal_rooms_status_idx ON public.deal_rooms (status, kind);
CREATE INDEX IF NOT EXISTS deal_rooms_reseller_idx ON public.deal_rooms (reseller_id)
  WHERE reseller_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.deal_room_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.deal_rooms(id) ON DELETE CASCADE,
  user_id uuid,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'viewer'
    CHECK (role IN ('owner', 'seller', 'buyer', 'partner', 'counsel', 'investor', 'viewer', 'staff')),
  invite_status text NOT NULL DEFAULT 'pending'
    CHECK (invite_status IN ('pending', 'accepted', 'revoked')),
  nda_accepted_at timestamptz,
  invited_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (room_id, email)
);

CREATE INDEX IF NOT EXISTS deal_room_participants_user_idx
  ON public.deal_room_participants (user_id)
  WHERE user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.deal_room_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.deal_rooms(id) ON DELETE CASCADE,
  title text NOT NULL,
  doc_kind text NOT NULL DEFAULT 'note'
    CHECK (doc_kind IN (
      'note', 'term_sheet', 'nda', 'sow', 'quote', 'invoice',
      'claims', 'brand_kit', 'other'
    )),
  body text,
  storage_path text,
  external_url text,
  visibility text NOT NULL DEFAULT 'participants'
    CHECK (visibility IN ('participants', 'staff_only', 'public_claims')),
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS deal_room_documents_room_idx
  ON public.deal_room_documents (room_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.deal_room_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.deal_rooms(id) ON DELETE CASCADE,
  actor_user_id uuid,
  actor_email text,
  event_type text NOT NULL,
  message text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS deal_room_activity_room_idx
  ON public.deal_room_activity (room_id, created_at DESC);

-- Collaboration settings per partner/reseller identity (portal-editable)
CREATE TABLE IF NOT EXISTS public.partner_collaboration_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  reseller_id uuid REFERENCES public.resellers(id) ON DELETE CASCADE,
  program text NOT NULL DEFAULT 'reseller'
    CHECK (program IN ('reseller', 'infra', 'delivery')),
  display_name text,
  support_email text,
  escalation_email text,
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  preferred_locale text NOT NULL DEFAULT 'en-IN',
  notify_orders boolean NOT NULL DEFAULT true,
  notify_payouts boolean NOT NULL DEFAULT true,
  notify_deal_rooms boolean NOT NULL DEFAULT true,
  allow_customer_invites boolean NOT NULL DEFAULT true,
  allow_api_keys boolean NOT NULL DEFAULT true,
  brand_logo_url text,
  brand_primary_color text,
  brand_tagline text,
  brand_website_url text,
  notes text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, program)
);

CREATE INDEX IF NOT EXISTS partner_collab_settings_reseller_idx
  ON public.partner_collaboration_settings (reseller_id)
  WHERE reseller_id IS NOT NULL;

-- RLS
ALTER TABLE public.deal_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deal_room_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deal_room_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deal_room_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_collaboration_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS deal_rooms_participant_select ON public.deal_rooms;
CREATE POLICY deal_rooms_participant_select ON public.deal_rooms
  FOR SELECT TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR id IN (
      SELECT room_id FROM public.deal_room_participants
      WHERE user_id = auth.uid() AND invite_status = 'accepted'
    )
  );

DROP POLICY IF EXISTS deal_rooms_owner_write ON public.deal_rooms;
CREATE POLICY deal_rooms_owner_write ON public.deal_rooms
  FOR ALL TO authenticated
  USING (owner_user_id = auth.uid())
  WITH CHECK (owner_user_id = auth.uid());

DROP POLICY IF EXISTS deal_room_participants_select ON public.deal_room_participants;
CREATE POLICY deal_room_participants_select ON public.deal_room_participants
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR room_id IN (SELECT id FROM public.deal_rooms WHERE owner_user_id = auth.uid())
  );

DROP POLICY IF EXISTS deal_room_docs_select ON public.deal_room_documents;
CREATE POLICY deal_room_docs_select ON public.deal_room_documents
  FOR SELECT TO authenticated
  USING (
    room_id IN (SELECT id FROM public.deal_rooms WHERE owner_user_id = auth.uid())
    OR room_id IN (
      SELECT room_id FROM public.deal_room_participants
      WHERE user_id = auth.uid() AND invite_status = 'accepted'
    )
    OR visibility = 'public_claims'
  );

DROP POLICY IF EXISTS deal_room_activity_select ON public.deal_room_activity;
CREATE POLICY deal_room_activity_select ON public.deal_room_activity
  FOR SELECT TO authenticated
  USING (
    room_id IN (SELECT id FROM public.deal_rooms WHERE owner_user_id = auth.uid())
    OR room_id IN (
      SELECT room_id FROM public.deal_room_participants
      WHERE user_id = auth.uid() AND invite_status = 'accepted'
    )
  );

DROP POLICY IF EXISTS partner_collab_settings_own ON public.partner_collaboration_settings;
CREATE POLICY partner_collab_settings_own ON public.partner_collaboration_settings
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE ON public.deal_rooms TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.deal_room_participants TO authenticated;
GRANT SELECT, INSERT ON public.deal_room_documents TO authenticated;
GRANT SELECT, INSERT ON public.deal_room_activity TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.partner_collaboration_settings TO authenticated;
GRANT ALL ON public.deal_rooms TO postgres, service_role, authenticator;
GRANT ALL ON public.deal_room_participants TO postgres, service_role, authenticator;
GRANT ALL ON public.deal_room_documents TO postgres, service_role, authenticator;
GRANT ALL ON public.deal_room_activity TO postgres, service_role, authenticator;
GRANT ALL ON public.partner_collaboration_settings TO postgres, service_role, authenticator;
