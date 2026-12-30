-- ResellerClub registration fields and platform mail provider selector.
-- VaultHost is a reseller. These columns store reseller API settings only.

ALTER TABLE public.provisioning_settings
  ADD COLUMN IF NOT EXISTS domains_reseller_id TEXT,
  ADD COLUMN IF NOT EXISTS domains_customer_id TEXT,
  ADD COLUMN IF NOT EXISTS domains_reg_contact_id TEXT,
  ADD COLUMN IF NOT EXISTS domains_admin_contact_id TEXT,
  ADD COLUMN IF NOT EXISTS domains_tech_contact_id TEXT,
  ADD COLUMN IF NOT EXISTS domains_billing_contact_id TEXT,
  ADD COLUMN IF NOT EXISTS domains_nameservers TEXT,
  ADD COLUMN IF NOT EXISTS resellerclub_sandbox BOOLEAN DEFAULT false;

ALTER TABLE public.platform_controls
  ADD COLUMN IF NOT EXISTS mail_provider TEXT;

NOTIFY pgrst, 'reload schema';
