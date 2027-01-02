# VaultDNS legacy `dns_zones` migration

The retired host action `add_dns_record` wrote `dns_zones` / `dns_records`. New writes go to `/api/cloud/dns` and `/api/v1/dns`.

One-time copy, local or a planned maintenance window only:

1. For each `dns_zones` row, insert `cloud_dns_zones` with `tenant_id = user_id`, `domain`, `status = pending_delegation`, and platform nameservers.
2. Copy `dns_records` into `cloud_dns_records` with `content = value`, `proxied = false`.
3. If PowerDNS is configured and healthy, create the zone and records through `PowerDNSClient`.
4. Leave the legacy tables in place until the copy is verified. Do not drop them in the same change.

Do not run this against production from an agent session.
