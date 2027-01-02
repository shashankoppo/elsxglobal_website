-- VaultDNS additive control-plane metadata.
-- Keeps existing cloud_dns_zones status and dnssec_status CHECK constraints.

ALTER TABLE public.cloud_dns_zones
  ADD COLUMN IF NOT EXISTS sync_status TEXT,
  ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_sync_error TEXT,
  ADD COLUMN IF NOT EXISTS pdns_serial INTEGER,
  ADD COLUMN IF NOT EXISTS query_counter BIGINT;

ALTER TABLE public.provisioning_settings
  ADD COLUMN IF NOT EXISTS dns_nameservers TEXT;

NOTIFY pgrst, 'reload schema';
