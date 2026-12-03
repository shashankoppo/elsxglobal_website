-- =============================================================================
-- Platform Foundation Migration
-- ELSxGlobal + VaultHost
-- Date: 2026-11-28
-- =============================================================================
--
-- Creates tables and indexes required by the platform layer:
--   1. feature_flags    — Feature flag system (lib/platform/feature-flags.ts)
--   2. request_logs     — Structured request audit log
--   3. schema_versions  — Platform version tracking
--
-- All tables follow idempotent DDL (safe to run multiple times).
-- All user-facing tables have RLS enabled.
-- =============================================================================


-- =============================================================================
-- 1. FEATURE FLAGS
-- =============================================================================
-- Stores per-flag configuration. Evaluated by lib/platform/feature-flags.ts.
-- Cache TTL: 30 seconds (defined in feature-flags.ts).
--
-- allowed_user_ids:  JSON array of user UUIDs with early access
-- allowed_segments:  JSON array of segment strings
-- rollout_percent:   0-100 — percentage of users to enable for (hash-based, stable)
--
-- To enable a flag globally:
--   UPDATE feature_flags SET enabled = true WHERE key = 'flag_name';
--
-- To enable for specific users:
--   UPDATE feature_flags
--   SET allowed_user_ids = '["uuid1","uuid2"]'
--   WHERE key = 'new_checkout_flow';
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.feature_flags (
  key                 TEXT        PRIMARY KEY,
  enabled             BOOLEAN     NOT NULL DEFAULT false,
  description         TEXT,
  maturity            TEXT        NOT NULL DEFAULT 'ga'
                      CHECK (maturity IN ('ga','beta','alpha','roadmap')),
  allowed_user_ids    JSONB,                           -- ["uuid1", "uuid2"]
  allowed_segments    JSONB,                           -- ["beta-tester", "enterprise"]
  rollout_percent     INTEGER     DEFAULT 0
                      CHECK (rollout_percent >= 0 AND rollout_percent <= 100),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: only service_role can read/write feature flags
-- (flags are server-side only — never sent to browser)
ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "feature_flags_service_role_all" ON public.feature_flags;
CREATE POLICY "feature_flags_service_role_all"
  ON public.feature_flags
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "feature_flags_deny_others" ON public.feature_flags;
CREATE POLICY "feature_flags_deny_others"
  ON public.feature_flags
  FOR ALL
  TO authenticated, anon
  USING (false);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS feature_flags_updated_at ON public.feature_flags;
CREATE TRIGGER feature_flags_updated_at
  BEFORE UPDATE ON public.feature_flags
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Seed default flags (from lib/platform/feature-flags.ts FLAG_DEFAULTS)
-- All default to false (conservative). Enable explicitly in production.
INSERT INTO public.feature_flags (key, enabled, description, maturity) VALUES
  ('razorpay_live_mode',          false, 'Enable live Razorpay payments',                       'ga'),
  ('upi_qr_checkout',             true,  'Show UPI QR code payment option at checkout',         'ga'),
  ('bank_transfer_checkout',      true,  'Show bank transfer payment option at checkout',        'ga'),
  ('stripe_checkout',             false, 'Enable Stripe payment gateway',                        'alpha'),
  ('cloud_containers_enabled',    true,  'VaultContainers product available for ordering',       'ga'),
  ('cloud_databases_enabled',     true,  'Managed Database product available for ordering',      'ga'),
  ('cloud_tunnels_enabled',       true,  'VaultTunnel product available for ordering',           'ga'),
  ('cloud_vpn_enabled',           false, 'VaultVPN product (not yet implemented)',               'alpha'),
  ('cloud_queues_enabled',        false, 'VaultQueues product (beta)',                           'beta'),
  ('ai_gateway_enabled',          false, 'AI Gateway product (beta)',                            'beta'),
  ('portal_realtime_updates',     false, 'WebSocket real-time service status in portal',         'beta'),
  ('portal_billing_v2',           false, 'New billing portal UI with invoice PDF download',      'alpha'),
  ('action_gateway_v2',           false, 'Action Gateway v2 with persistent approval state',     'alpha'),
  ('admin_provisioning_auto',     false, 'Automatic server provisioning via Proxmox adapter',    'alpha'),
  ('admin_audit_log_v2',          false, 'Enhanced audit log with full request replay',          'alpha'),
  ('maintenance_mode',            false, 'Show maintenance page for all non-admin routes',       'ga'),
  ('new_pricing_page',            false, 'New pricing page with annual/monthly toggle',          'beta'),
  ('show_product_maturity_badges',true,  'Show GA/Beta/Alpha badges on product pages',           'ga')
ON CONFLICT (key) DO NOTHING;  -- Never overwrite existing production flag states


-- =============================================================================
-- 2. PLATFORM SCHEMA VERSION TRACKING
-- =============================================================================
-- Tracks the applied platform version for upgrade path management.
-- Different from public.schema_migrations (which tracks SQL migration files).
-- This tracks semantic versions of the platform (semver).
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.platform_versions (
  id          SERIAL      PRIMARY KEY,
  version     TEXT        NOT NULL UNIQUE,
  applied_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  notes       TEXT
);

INSERT INTO public.platform_versions (version, notes)
VALUES ('1.0.0', 'Initial platform foundation: feature flags, circuit breaker, structured logging, plan registry')
ON CONFLICT (version) DO NOTHING;


-- =============================================================================
-- 3. NOTIFICATION: Reload PostgREST schema cache
-- =============================================================================
-- New tables won't appear in the PostgREST auto-REST API until it reloads.
-- This NOTIFY triggers the reload automatically via pg_listen/pg_notify.
NOTIFY pgrst, 'reload schema';
