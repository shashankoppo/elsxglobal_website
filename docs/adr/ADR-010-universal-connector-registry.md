# ADR-010: Universal Connector Registry

**Status:** Accepted  
**Date:** 2026-12-16  
**Deciders:** ELSxGlobal Engineering, VaultHost Platform Team

## Context

ELSxGlobal wins by owning the control plane above heterogeneous backends (Proxmox, Hestia, RHEL, PostHog, first-party VaultAnalytics, ISP analytics). Hardcoding `if (provider === 'proxmox')` and claiming every vendor is live are both failure modes. Mixpanel is a competitor and must not be integrated or marketed as a connector.

## Decision

1. Single registry at `lib/modules/connectors` with families: hypervisor, panel, os_fleet, analytics, isp, observability, payment, dns, storage.
2. Every connector exports a `ConnectorManifest` with `capabilities`, `auth`, and `healthcheck`.
3. UI, Action Gateway, and MCP gate tools on capabilities — never vendor string checks.
4. Adopt-before-build: official APIs + customer credentials only; license ADR for AGPL/SSPL/BSL.
5. STATUS honesty: VaultAnalytics is first-party `[REAL]`; Mixpanel is excluded (competitor); RHEL Satellite and ISP RADIUS stay stubs until `[REAL]`.
6. Existing ProvisioningEngine adapters become Hypervisor/Panel connectors without a rewrite.

## Consequences

- Industry absorption without a microservices zoo.
- Marketing must not list Mixpanel; RHEL/ISP stay off feature lists until STATUS flips.
- Proto/public SDK can generate from the same Capabilities shape later.
