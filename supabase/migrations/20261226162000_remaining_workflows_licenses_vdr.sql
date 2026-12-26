-- Remaining workflows: license backfill, deal-room invite hashes, document ACL,
-- append-only audit hash chain, VDR download ACL, managed-db query secret.
-- Idempotent. Does not invent customers.

-- ── Backfill module_licenses for paid module holders ────────────────────────
DO $$
BEGIN
  IF to_regclass('public.module_licenses') IS NULL THEN
    RETURN;
  END IF;

  -- User-held products from paid hosting_orders
  IF to_regclass('public.hosting_orders') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'hosting_orders' AND column_name = 'payment_status'
    ) THEN
      ALTER TABLE public.hosting_orders ADD COLUMN IF NOT EXISTS payment_status text;
    END IF;
    INSERT INTO public.module_licenses (
      product_id, holder_type, holder_id, tier, status,
      issued_at, expires_at, grace_until, seats, feature_flags,
      white_label_enabled, hide_platform_brand, sku_id, meter_product
    )
    SELECT
      m.product_id,
      'user',
      o.user_id::text,
      m.tier,
      'active',
      now(),
      GREATEST(COALESCE(o.created_at, now()) + interval '365 days', now() + interval '30 days'),
      GREATEST(COALESCE(o.created_at, now()) + interval '372 days', now() + interval '37 days'),
      m.seats,
      m.feature_flags,
      m.white_label,
      false,
      m.sku_id,
      m.meter_product
    FROM public.hosting_orders o
    JOIN (
      VALUES
        ('analytics-starter', 'analytics', 'starter', 5, '{"ingest":true,"query":true,"funnels":false,"retention":false,"white_label":false,"dedicated_instance":false}'::jsonb, false, 'analytics_events'),
        ('analytics-license-pro', 'analytics', 'pro', 25, '{"ingest":true,"query":true,"funnels":true,"retention":true,"white_label":true,"dedicated_instance":false}'::jsonb, true, 'analytics_events'),
        ('analytics-license-business', 'analytics', 'business', 100, '{"ingest":true,"query":true,"funnels":true,"retention":true,"white_label":true,"dedicated_instance":true}'::jsonb, true, 'analytics_events'),
        ('deal-room-license-starter', 'deal_room', 'starter', 3, '{"rooms":true,"invites":true,"documents":true,"nda_gate":true,"oss_bind":false,"white_label":false,"dedicated_instance":false}'::jsonb, false, 'deal_room_seats'),
        ('deal-room-license-pro', 'deal_room', 'pro', 15, '{"rooms":true,"invites":true,"documents":true,"nda_gate":true,"oss_bind":true,"white_label":true,"dedicated_instance":false}'::jsonb, true, 'deal_room_seats'),
        ('deal-room-license-business', 'deal_room', 'business', 50, '{"rooms":true,"invites":true,"documents":true,"nda_gate":true,"oss_bind":true,"white_label":true,"dedicated_instance":true}'::jsonb, true, 'deal_room_seats'),
        ('vdr-coneshare-starter', 'vdr', 'starter', 3, '{"rooms":true,"watermark":true,"nda_gate":true,"download_lock":true,"audit":true,"white_label":false,"dedicated_instance":false}'::jsonb, false, 'vdr_views'),
        ('vdr-license-pro', 'vdr', 'pro', 15, '{"rooms":true,"watermark":true,"nda_gate":true,"download_lock":true,"audit":true,"white_label":true,"dedicated_instance":false}'::jsonb, true, 'vdr_views'),
        ('vdr-license-business', 'vdr', 'business', 50, '{"rooms":true,"watermark":true,"nda_gate":true,"download_lock":true,"audit":true,"white_label":true,"dedicated_instance":true}'::jsonb, true, 'vdr_views')
    ) AS m(sku_id, product_id, tier, seats, feature_flags, white_label, meter_product)
      ON o.plan_id = m.sku_id
    WHERE o.user_id IS NOT NULL
      AND (
        lower(COALESCE(o.payment_status, '')) = 'paid'
        OR lower(COALESCE(o.status, '')) IN ('provisioning', 'paid', 'active', 'completed')
      )
    ON CONFLICT (product_id, holder_type, holder_id) DO NOTHING;
  END IF;

  -- User-held products from hosting_services linked to paid module orders
  IF to_regclass('public.hosting_services') IS NOT NULL AND to_regclass('public.hosting_orders') IS NOT NULL THEN
    INSERT INTO public.module_licenses (
      product_id, holder_type, holder_id, tier, status,
      issued_at, expires_at, grace_until, seats, feature_flags,
      white_label_enabled, hide_platform_brand, sku_id, meter_product
    )
    SELECT
      m.product_id,
      'user',
      s.user_id::text,
      m.tier,
      'active',
      now(),
      GREATEST(COALESCE(s.created_at, now()) + interval '365 days', now() + interval '30 days'),
      GREATEST(COALESCE(s.created_at, now()) + interval '372 days', now() + interval '37 days'),
      m.seats,
      m.feature_flags,
      m.white_label,
      false,
      m.sku_id,
      m.meter_product
    FROM public.hosting_services s
    JOIN public.hosting_orders o ON o.id = s.order_id
    JOIN (
      VALUES
        ('analytics-starter', 'analytics', 'starter', 5, '{"ingest":true,"query":true,"funnels":false,"retention":false,"white_label":false,"dedicated_instance":false}'::jsonb, false, 'analytics_events'),
        ('analytics-license-pro', 'analytics', 'pro', 25, '{"ingest":true,"query":true,"funnels":true,"retention":true,"white_label":true,"dedicated_instance":false}'::jsonb, true, 'analytics_events'),
        ('analytics-license-business', 'analytics', 'business', 100, '{"ingest":true,"query":true,"funnels":true,"retention":true,"white_label":true,"dedicated_instance":true}'::jsonb, true, 'analytics_events'),
        ('deal-room-license-starter', 'deal_room', 'starter', 3, '{"rooms":true,"invites":true,"documents":true,"nda_gate":true,"oss_bind":false,"white_label":false,"dedicated_instance":false}'::jsonb, false, 'deal_room_seats'),
        ('deal-room-license-pro', 'deal_room', 'pro', 15, '{"rooms":true,"invites":true,"documents":true,"nda_gate":true,"oss_bind":true,"white_label":true,"dedicated_instance":false}'::jsonb, true, 'deal_room_seats'),
        ('deal-room-license-business', 'deal_room', 'business', 50, '{"rooms":true,"invites":true,"documents":true,"nda_gate":true,"oss_bind":true,"white_label":true,"dedicated_instance":true}'::jsonb, true, 'deal_room_seats'),
        ('vdr-coneshare-starter', 'vdr', 'starter', 3, '{"rooms":true,"watermark":true,"nda_gate":true,"download_lock":true,"audit":true,"white_label":false,"dedicated_instance":false}'::jsonb, false, 'vdr_views'),
        ('vdr-license-pro', 'vdr', 'pro', 15, '{"rooms":true,"watermark":true,"nda_gate":true,"download_lock":true,"audit":true,"white_label":true,"dedicated_instance":false}'::jsonb, true, 'vdr_views'),
        ('vdr-license-business', 'vdr', 'business', 50, '{"rooms":true,"watermark":true,"nda_gate":true,"download_lock":true,"audit":true,"white_label":true,"dedicated_instance":true}'::jsonb, true, 'vdr_views')
    ) AS m(sku_id, product_id, tier, seats, feature_flags, white_label, meter_product)
      ON COALESCE(s.plan_id::text, o.plan_id) = m.sku_id
    WHERE s.user_id IS NOT NULL
      AND lower(COALESCE(s.status, '')) NOT IN ('cancelled', 'terminated', 'deleted')
    ON CONFLICT (product_id, holder_type, holder_id) DO NOTHING;
  END IF;

  -- Reseller panel: holder is the resellers.id, never the user id.
  -- Paid SKUs first so a later starter backfill cannot pin a paid Pro/Business holder to starter.
  IF to_regclass('public.resellers') IS NOT NULL THEN
    IF to_regclass('public.hosting_orders') IS NOT NULL THEN
      INSERT INTO public.module_licenses (
        product_id, holder_type, holder_id, tier, status,
        issued_at, expires_at, grace_until, seats, feature_flags,
        white_label_enabled, hide_platform_brand, sku_id, meter_product
      )
      SELECT
        'reseller_panel',
        'reseller',
        r.id::text,
        CASE
          WHEN o.plan_id = 'reseller-panel-license-business' THEN 'business'
          WHEN o.plan_id = 'reseller-panel-license-pro' THEN 'pro'
          ELSE 'starter'
        END,
        'active',
        now(),
        GREATEST(COALESCE(o.created_at, now()) + interval '365 days', now() + interval '30 days'),
        GREATEST(COALESCE(o.created_at, now()) + interval '372 days', now() + interval '37 days'),
        CASE
          WHEN o.plan_id = 'reseller-panel-license-business' THEN 25
          WHEN o.plan_id = 'reseller-panel-license-pro' THEN 10
          ELSE 2
        END,
        CASE
          WHEN o.plan_id = 'reseller-panel-license-business' THEN
            '{"console":true,"customers":true,"orders":true,"catalog":true,"storefront":true,"ledger":true,"api_keys":true,"webhooks":true,"white_label":true,"custom_domain":true,"hide_platform_brand":true,"modules":true,"dedicated_instance":true}'::jsonb
          WHEN o.plan_id = 'reseller-panel-license-pro' THEN
            '{"console":true,"customers":true,"orders":true,"catalog":true,"storefront":true,"ledger":true,"api_keys":true,"webhooks":true,"white_label":true,"custom_domain":true,"hide_platform_brand":true,"modules":true,"dedicated_instance":false}'::jsonb
          ELSE
            '{"console":true,"customers":true,"orders":true,"catalog":true,"storefront":true,"ledger":true,"api_keys":true,"webhooks":false,"white_label":true,"custom_domain":false,"hide_platform_brand":false,"modules":false,"dedicated_instance":false}'::jsonb
        END,
        true,
        CASE WHEN o.plan_id IN ('reseller-panel-license-pro', 'reseller-panel-license-business') THEN true ELSE false END,
        o.plan_id,
        'reseller_api'
      FROM public.hosting_orders o
      JOIN public.resellers r ON r.user_id = o.user_id
      WHERE o.plan_id IN (
        'reseller-panel-license-starter',
        'reseller-panel-license-pro',
        'reseller-panel-license-business'
      )
        AND (
          lower(COALESCE(o.payment_status, '')) = 'paid'
          OR lower(COALESCE(o.status, '')) IN ('provisioning', 'paid', 'active', 'completed')
        )
      ON CONFLICT (product_id, holder_type, holder_id) DO NOTHING;
    END IF;

    INSERT INTO public.module_licenses (
      product_id, holder_type, holder_id, tier, status,
      issued_at, expires_at, grace_until, seats, feature_flags,
      white_label_enabled, hide_platform_brand, sku_id, meter_product
    )
    SELECT
      'reseller_panel',
      'reseller',
      r.id::text,
      'starter',
      'active',
      now(),
      now() + interval '365 days',
      now() + interval '372 days',
      2,
      '{"console":true,"customers":true,"orders":true,"catalog":true,"storefront":true,"ledger":true,"api_keys":true,"webhooks":false,"white_label":true,"custom_domain":false,"hide_platform_brand":false,"modules":false,"dedicated_instance":false}'::jsonb,
      true,
      false,
      'reseller-panel-license-starter',
      'reseller_api'
    FROM public.resellers r
    WHERE r.status = 'active'
    ON CONFLICT (product_id, holder_type, holder_id) DO NOTHING;
  END IF;
END $$;

-- ── Deal-room hashed invite tokens ──────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.deal_room_participants') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'ALTER TABLE public.deal_room_participants ADD COLUMN IF NOT EXISTS invite_token_hash text';
  EXECUTE 'ALTER TABLE public.deal_room_participants ADD COLUMN IF NOT EXISTS invite_token_prefix text';
  EXECUTE 'CREATE INDEX IF NOT EXISTS deal_room_participants_invite_hash_idx ON public.deal_room_participants (invite_token_hash)';
END $$;

-- ── Per-document ACL ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.deal_room_document_acl (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL,
  email TEXT NOT NULL,
  can_view BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (document_id, email)
);

CREATE INDEX IF NOT EXISTS deal_room_document_acl_doc_idx
  ON public.deal_room_document_acl (document_id);

ALTER TABLE public.deal_room_document_acl ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "deal_room_document_acl_no_direct" ON public.deal_room_document_acl;
CREATE POLICY "deal_room_document_acl_no_direct"
  ON public.deal_room_document_acl
  FOR ALL
  TO authenticated
  USING (false)
  WITH CHECK (false);

CREATE TABLE IF NOT EXISTS public.vdr_document_acl (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL,
  token_hash TEXT,
  email TEXT,
  can_view BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS vdr_document_acl_doc_idx
  ON public.vdr_document_acl (document_id);

ALTER TABLE public.vdr_document_acl ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "vdr_document_acl_no_direct" ON public.vdr_document_acl;
CREATE POLICY "vdr_document_acl_no_direct"
  ON public.vdr_document_acl
  FOR ALL
  TO authenticated
  USING (false)
  WITH CHECK (false);

-- ── Append-only audit hash chain ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.module_audit_chain (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id TEXT NOT NULL,
  room_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  prev_hash TEXT NOT NULL DEFAULT '',
  event_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS module_audit_chain_room_idx
  ON public.module_audit_chain (product_id, room_id, created_at ASC);

ALTER TABLE public.module_audit_chain ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "module_audit_chain_no_direct" ON public.module_audit_chain;
CREATE POLICY "module_audit_chain_no_direct"
  ON public.module_audit_chain
  FOR ALL
  TO authenticated
  USING (false)
  WITH CHECK (false);

-- ── Managed DB query secret (never returned by desk APIs) ────────────────────
DO $$
BEGIN
  IF to_regclass('public.cloud_databases') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'ALTER TABLE public.cloud_databases ADD COLUMN IF NOT EXISTS connection_secret text';
END $$;
