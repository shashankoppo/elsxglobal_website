-- =============================================================================
-- Industry schema bootstrap (idempotent recovery / production harden)
-- =============================================================================
-- Purpose: recover from partial migration boots and enforce PostgREST-ready
-- grants for billing/admin critical path. Safe to re-run.
-- Does NOT replace historical migrations; expands/ensures only.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;

-- ── site_settings (no FK deps; was only in the payment+transactions bundle) ──
CREATE TABLE IF NOT EXISTS public.site_settings (
  id int PRIMARY KEY DEFAULT 1,
  org_name text NOT NULL DEFAULT 'EvolucentSphere',
  tagline text DEFAULT 'Enterprise Technology Solutions',
  support_email text DEFAULT 'contact@evolucentsphere.com',
  support_phone text DEFAULT '+917247558873',
  trust_badges jsonb NOT NULL DEFAULT '[]'::jsonb,
  seo_defaults jsonb DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_settings_single_row CHECK (id = 1)
);

ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS org_name text;
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS tagline text;
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS support_email text;
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS support_phone text;
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS trust_badges jsonb DEFAULT '[]'::jsonb;
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS seo_defaults jsonb DEFAULT '{}'::jsonb;
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_site_settings" ON public.site_settings;
CREATE POLICY "public_read_site_settings" ON public.site_settings
  FOR SELECT TO anon, authenticated USING (true);

GRANT ALL ON TABLE public.site_settings TO postgres, service_role, authenticator;
GRANT SELECT ON TABLE public.site_settings TO anon, authenticated;
GRANT INSERT, UPDATE ON TABLE public.site_settings TO authenticated;

INSERT INTO public.site_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- ── payment_settings (belt-and-suspenders; also in 20261208140000) ───────────
CREATE TABLE IF NOT EXISTS public.payment_settings (
  id int PRIMARY KEY DEFAULT 1,
  razorpay_enabled boolean NOT NULL DEFAULT false,
  razorpay_key_id text DEFAULT '',
  razorpay_key_secret text DEFAULT '',
  razorpay_mode text NOT NULL DEFAULT 'sandbox',
  razorpay_webhook_secret text DEFAULT '',
  upi_enabled boolean NOT NULL DEFAULT true,
  upi_id text DEFAULT '',
  upi_display_name text DEFAULT 'ELSxGlobal',
  bank_transfer_enabled boolean NOT NULL DEFAULT false,
  bank_details jsonb DEFAULT '{}'::jsonb,
  bank_account_name text DEFAULT '',
  bank_account_number text DEFAULT '',
  bank_ifsc text DEFAULT '',
  bank_name text DEFAULT '',
  custom_qr_image_url text DEFAULT '',
  stripe_enabled boolean NOT NULL DEFAULT false,
  stripe_publishable_key text DEFAULT '',
  stripe_secret_key text DEFAULT '',
  stripe_webhook_secret text DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payment_settings_single_row CHECK (id = 1)
);

ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS razorpay_webhook_secret text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS bank_account_name text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS bank_account_number text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS bank_ifsc text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS bank_name text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS stripe_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS stripe_publishable_key text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS stripe_secret_key text DEFAULT '';
ALTER TABLE public.payment_settings ADD COLUMN IF NOT EXISTS stripe_webhook_secret text DEFAULT '';

ALTER TABLE public.payment_settings ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.payment_settings TO postgres, service_role, authenticator;
GRANT SELECT, INSERT, UPDATE ON TABLE public.payment_settings TO authenticated;

INSERT INTO public.payment_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

DROP VIEW IF EXISTS public.public_payment_settings;
CREATE VIEW public.public_payment_settings AS
SELECT
  id,
  razorpay_enabled,
  razorpay_key_id,
  razorpay_mode,
  stripe_enabled,
  stripe_publishable_key,
  upi_enabled,
  upi_id,
  upi_display_name,
  bank_transfer_enabled,
  bank_details,
  bank_account_name,
  bank_account_number,
  bank_ifsc,
  bank_name,
  custom_qr_image_url,
  updated_at
FROM public.payment_settings;

GRANT SELECT ON public.public_payment_settings TO anon, authenticated, service_role;

-- ── Atomic order claim (billing invariant) ───────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.hosting_orders') IS NULL THEN
    RAISE NOTICE 'hosting_orders missing — skip claim_order_for_fulfillment';
    RETURN;
  END IF;

  EXECUTE $fn$
    CREATE OR REPLACE FUNCTION public.claim_order_for_fulfillment(p_order_id UUID)
    RETURNS public.hosting_orders
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = public
    AS $body$
    DECLARE
      v_order public.hosting_orders;
    BEGIN
      UPDATE public.hosting_orders
      SET
        status         = 'provisioning',
        payment_status = 'paid',
        updated_at     = now()
      WHERE id = p_order_id
        AND status IN ('pending', 'pending_payment', 'processing')
      RETURNING * INTO v_order;

      RETURN v_order;
    END;
    $body$;
  $fn$;

  GRANT EXECUTE ON FUNCTION public.claim_order_for_fulfillment(UUID) TO service_role, authenticated;
END $$;

-- ── Critical table grants (only if relation exists) ──────────────────────────
DO $$
DECLARE
  t text;
  critical text[] := ARRAY[
    'hosting_plans',
    'hosting_orders',
    'hosting_services',
    'hosting_invoices',
    'hosting_addons',
    'hosting_coupons',
    'admin_users',
    'admin_activity_log',
    'infrastructure_nodes',
    'provisioning_settings',
    'integrations',
    'support_tickets',
    'api_keys',
    'usage_records',
    'tax_records',
    'subscriptions',
    'credit_balances',
    'credit_ledger',
    'action_gateway_logs',
    'action_gateway_approvals',
    'action_gateway_pending_approvals',
    'payment_settings',
    'site_settings'
  ];
BEGIN
  FOREACH t IN ARRAY critical LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('GRANT ALL ON TABLE public.%I TO postgres, service_role, authenticator', t);
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    END IF;
  END LOOP;
END $$;

-- ── tax_records.invoice_id ↔ hosting_invoices.id (uuid) ──────────────────────
DO $$
BEGIN
  IF to_regclass('public.tax_records') IS NULL OR to_regclass('public.hosting_invoices') IS NULL THEN
    RETURN;
  END IF;

  -- Align type when safe (empty or already uuid)
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'tax_records'
      AND column_name = 'invoice_id' AND data_type = 'text'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'hosting_invoices'
      AND column_name = 'id' AND data_type = 'uuid'
  ) THEN
    BEGIN
      ALTER TABLE public.tax_records
        ALTER COLUMN invoice_id TYPE uuid USING NULLIF(invoice_id, '')::uuid;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'tax_records.invoice_id uuid cast skipped: %', SQLERRM;
    END;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'tax_records'
      AND column_name = 'invoice_id' AND udt_name = 'uuid'
  ) THEN
    ALTER TABLE public.tax_records DROP CONSTRAINT IF EXISTS tax_records_invoice_id_fkey;
    BEGIN
      ALTER TABLE public.tax_records
        ADD CONSTRAINT tax_records_invoice_id_fkey
        FOREIGN KEY (invoice_id) REFERENCES public.hosting_invoices(id) ON DELETE SET NULL;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'tax_records FK skipped: %', SQLERRM;
    END;
  END IF;
END $$;

-- ── PostgREST schema/config reload ───────────────────────────────────────────
NOTIFY pgrst, 'reload schema';
NOTIFY pgrst, 'reload config';
