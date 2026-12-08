-- =============================================================================
-- Advanced schema harden — idempotent policy/grant/claim repair
-- =============================================================================
-- Fixes:
-- 1. payment/site settings always present + PostgREST grants
-- 2. admin_users / cloud_databases / provisioning_settings policies DROP-first
-- 3. claim_order_for_fulfillment accepts pending_payment
-- 4. hosting_orders payment_status + RLS aligned with checkout
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;

-- ── payment_settings ─────────────────────────────────────────────────────────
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
INSERT INTO public.payment_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

DROP VIEW IF EXISTS public.public_payment_settings;
CREATE VIEW public.public_payment_settings AS
SELECT
  id, razorpay_enabled, razorpay_key_id, razorpay_mode,
  stripe_enabled, stripe_publishable_key,
  upi_enabled, upi_id, upi_display_name,
  bank_transfer_enabled, bank_details,
  bank_account_name, bank_account_number, bank_ifsc, bank_name,
  custom_qr_image_url, updated_at
FROM public.payment_settings;
GRANT SELECT ON public.public_payment_settings TO anon, authenticated, service_role;

-- ── site_settings ────────────────────────────────────────────────────────────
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
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public_read_site_settings" ON public.site_settings;
CREATE POLICY "public_read_site_settings" ON public.site_settings
  FOR SELECT TO anon, authenticated USING (true);
GRANT ALL ON TABLE public.site_settings TO postgres, service_role, authenticator;
GRANT SELECT ON TABLE public.site_settings TO anon, authenticated;
GRANT INSERT, UPDATE ON TABLE public.site_settings TO authenticated;
INSERT INTO public.site_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ── provisioning_settings ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.provisioning_settings (
  id integer PRIMARY KEY CHECK (id = 1),
  pterodactyl_enabled boolean DEFAULT false,
  pterodactyl_url text,
  pterodactyl_api_key text,
  proxmox_enabled boolean DEFAULT false,
  proxmox_url text,
  proxmox_token_id text,
  proxmox_secret text,
  proxmox_token_secret text,
  proxmox_node text,
  cpanel_enabled boolean DEFAULT false,
  cpanel_url text,
  cpanel_username text,
  cpanel_api_token text,
  hestiacp_url text,
  hestiacp_user text,
  cyberpanel_url text,
  default_game_adapter text DEFAULT 'pterodactyl',
  default_vps_adapter text DEFAULT 'proxmox',
  default_shared_adapter text DEFAULT 'cpanel',
  updated_at timestamptz DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.provisioning_settings ADD COLUMN IF NOT EXISTS proxmox_token_secret text;
ALTER TABLE public.provisioning_settings ADD COLUMN IF NOT EXISTS hestiacp_url text;
ALTER TABLE public.provisioning_settings ADD COLUMN IF NOT EXISTS hestiacp_user text;
ALTER TABLE public.provisioning_settings ADD COLUMN IF NOT EXISTS cyberpanel_url text;
ALTER TABLE public.provisioning_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.provisioning_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Admins can view provisioning settings" ON public.provisioning_settings;
DROP POLICY IF EXISTS "Admins can update provisioning settings" ON public.provisioning_settings;
DROP POLICY IF EXISTS "provisioning_settings_service_role" ON public.provisioning_settings;
CREATE POLICY "provisioning_settings_service_role" ON public.provisioning_settings
  FOR ALL TO service_role USING (true) WITH CHECK (true);
GRANT ALL ON TABLE public.provisioning_settings TO postgres, service_role, authenticator;

DO $$
BEGIN
  IF to_regclass('public.admin_users') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE $p$
    CREATE POLICY "Admins can view provisioning settings"
      ON public.provisioning_settings FOR SELECT TO authenticated
      USING (EXISTS (SELECT 1 FROM public.admin_users au WHERE au.user_id = auth.uid() AND au.is_active = true))
  $p$;
  EXECUTE $p$
    CREATE POLICY "Admins can update provisioning settings"
      ON public.provisioning_settings FOR UPDATE TO authenticated
      USING (EXISTS (SELECT 1 FROM public.admin_users au WHERE au.user_id = auth.uid() AND au.is_active = true))
      WITH CHECK (EXISTS (SELECT 1 FROM public.admin_users au WHERE au.user_id = auth.uid() AND au.is_active = true))
  $p$;
END $$;

-- ── admin_users RLS (DROP-first) ─────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.admin_users') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'DROP POLICY IF EXISTS "read_admin_users" ON public.admin_users';
  EXECUTE 'DROP POLICY IF EXISTS "admin_users_service_role_all" ON public.admin_users';
  EXECUTE 'DROP POLICY IF EXISTS "admin_users_authenticated_deny" ON public.admin_users';
  EXECUTE 'DROP POLICY IF EXISTS "admin_users_anon_deny" ON public.admin_users';
  EXECUTE $p$
    CREATE POLICY "admin_users_service_role_all" ON public.admin_users
      FOR ALL TO service_role USING (true) WITH CHECK (true)
  $p$;
  EXECUTE $p$
    CREATE POLICY "admin_users_authenticated_deny" ON public.admin_users
      FOR ALL TO authenticated USING (false)
  $p$;
  EXECUTE $p$
    CREATE POLICY "admin_users_anon_deny" ON public.admin_users
      FOR ALL TO anon USING (false)
  $p$;
  EXECUTE 'GRANT ALL ON TABLE public.admin_users TO postgres, service_role, authenticator';
END $$;

-- ── cloud_databases policies (DROP-first) ────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.cloud_databases') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'DROP POLICY IF EXISTS "cloud_db_select_own" ON public.cloud_databases';
  EXECUTE 'DROP POLICY IF EXISTS "cloud_db_insert_own" ON public.cloud_databases';
  EXECUTE 'DROP POLICY IF EXISTS "cloud_db_update_own" ON public.cloud_databases';
  EXECUTE 'DROP POLICY IF EXISTS "cloud_db_delete_own" ON public.cloud_databases';
  EXECUTE 'DROP POLICY IF EXISTS "cloud_db_service_role" ON public.cloud_databases';
  EXECUTE $p$
    CREATE POLICY "cloud_db_select_own" ON public.cloud_databases FOR SELECT
      TO authenticated USING (auth.uid() = user_id)
  $p$;
  EXECUTE $p$
    CREATE POLICY "cloud_db_insert_own" ON public.cloud_databases FOR INSERT
      TO authenticated WITH CHECK (auth.uid() = user_id)
  $p$;
  EXECUTE $p$
    CREATE POLICY "cloud_db_update_own" ON public.cloud_databases FOR UPDATE
      TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)
  $p$;
  EXECUTE $p$
    CREATE POLICY "cloud_db_delete_own" ON public.cloud_databases FOR DELETE
      TO authenticated USING (auth.uid() = user_id)
  $p$;
  EXECUTE $p$
    CREATE POLICY "cloud_db_service_role" ON public.cloud_databases FOR ALL
      TO service_role USING (true) WITH CHECK (true)
  $p$;
  EXECUTE 'GRANT ALL ON TABLE public.cloud_databases TO postgres, service_role, authenticator';
END $$;

-- ── hosting_orders payment_status + claim + RLS ──────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.hosting_orders') IS NULL THEN
    RETURN;
  END IF;

  EXECUTE 'ALTER TABLE public.hosting_orders ADD COLUMN IF NOT EXISTS payment_status text DEFAULT ''unpaid''';
  EXECUTE 'ALTER TABLE public.hosting_orders ADD COLUMN IF NOT EXISTS razorpay_order_id text';
  EXECUTE 'ALTER TABLE public.hosting_orders ADD COLUMN IF NOT EXISTS razorpay_payment_id text';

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

  EXECUTE 'GRANT EXECUTE ON FUNCTION public.claim_order_for_fulfillment(UUID) TO service_role, authenticated';

  EXECUTE 'DROP POLICY IF EXISTS "update_own_hosting_orders" ON public.hosting_orders';
  EXECUTE $p$
    CREATE POLICY "update_own_hosting_orders" ON public.hosting_orders FOR UPDATE
      TO authenticated
      USING (auth.uid() = user_id AND status IN ('pending', 'pending_payment'))
      WITH CHECK (
        auth.uid() = user_id
        AND status IN ('pending', 'pending_payment', 'cancelled')
      )
  $p$;

  EXECUTE 'GRANT ALL ON TABLE public.hosting_orders TO postgres, service_role, authenticator';
END $$;

-- ── Critical grants sweep ────────────────────────────────────────────────────
DO $$
DECLARE
  t text;
  critical text[] := ARRAY[
    'payment_settings','site_settings','provisioning_settings',
    'hosting_plans','hosting_orders','hosting_services','hosting_invoices',
    'hosting_addons','hosting_coupons','admin_users','admin_activity_log',
    'infrastructure_nodes','integrations','support_tickets','api_keys',
    'usage_records','tax_records','cloud_databases'
  ];
BEGIN
  FOREACH t IN ARRAY critical LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('GRANT ALL ON TABLE public.%I TO postgres, service_role, authenticator', t);
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    END IF;
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
NOTIFY pgrst, 'reload config';
