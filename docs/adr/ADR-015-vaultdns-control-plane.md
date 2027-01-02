# ADR-015: VaultDNS Control Plane

**Status:** Accepted
**Date:** 2027-01-02
**Deciders:** ELSxGlobal Engineering

## Context

VaultDNS stores zones and records in `cloud_dns_zones` / `cloud_dns_records` and optionally publishes them to a single PowerDNS adapter. Registrar-hosted DNS remains a separate plane on `/api/portal/domains`. The previous control plane failed closed after Action Gateway confirmation, ignored API-key callers under cookie RLS, and could leave Postgres and PowerDNS out of sync.

This deployment is a single-node authoritative adapter. It is not an anycast fleet.

## Decision

1. Keep VaultDNS and registrar DNS separate. Delegated zones use VaultDNS. Registrar default nameservers keep record edits on the domain console.
2. Persist through the desk route after Action Gateway approval (`routePersists` for DNS write verbs).
3. API-key requests use a service-role client only after the hashed key resolves to an owner, then every query is bound to `listCloudDeskOwnerIds` and seat-role checks.
4. When PowerDNS is configured, publish or delete on the adapter before treating inventory as successful. Failed adapter deletes keep the Postgres row and set `sync_status`.
5. Nameservers resolve from `DNS_NAMESERVERS`, then `provisioning_settings.dns_nameservers`, then `ns1.vaulthost.cloud` / `ns2.vaulthost.cloud`. Empty arrays are not stored.
6. Records stay `proxied: false` and are labeled DNS-only until an L7 proxy exists.
7. A scheduled collector checks public NS/SOA, reconciles PowerDNS, and meters `dns_queries` only when a real statistics source can be attributed without splitting a server-wide counter across tenants. Query meters use the delta since the last counter, never the lifetime total.
8. PowerDNS publishes keep sibling RRset values. CNAME names stay exclusive. MCP `vaulthost_dns_manage` stays read-only.

## Evolution

1. Promote `deploy/docker-compose.dns.yml` into the primary production topology: PowerDNS auth 4.8, dedicated Postgres, health checks, API port 8081 bound internally, and backups of the `pdns` database.
2. Place dnsdist in front of PowerDNS for packet cache, QPS limits, and per-zone telemetry that can feed `dns_queries`.
3. Grow from one node to secondary authoritative servers with TSIG AXFR/IXFR, then consider anycast only after live PoP health exists. Admin probes stay `fleet: false` and `anycast: false` until that is true.
4. Keep public copy honest: publication is not public resolution until the registrar delegates.

## Consequences

- Confirmation and step-up now complete DNS writes instead of returning `handler_unregistered`.
- Cross-tenant zone IDs still return 404 after owner filtering.
- Legacy `/api/portal/server-action` DNS writes return 410. Existing `dns_zones` rows remain readable until copied into `cloud_dns_*`.
