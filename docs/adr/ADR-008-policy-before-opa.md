# ADR-008: Policy in Action Gateway + Postgres Before OPA

**Status:** Accepted  
**Date:** 2026-12-16  
**Deciders:** ELSxGlobal Engineering, VaultHost Platform Team

## Context

Blueprint §4.2 calls for OPA for fine-grained authorization. An OPA sidecar adds another service, Rego authoring, and sync before reseller commercial flows exist.

## Decision

1. Keep coarse RBAC in `app_metadata` (admin roles, `reseller_id`).
2. Keep risk tiers, confirmations, and Tier 3 queues in Action Gateway + Postgres.
3. Encode reseller spend caps, API key scopes, and credit limits as data checked in gateway/module code.
4. Introduce OPA only when attribute rules (region, device posture, time windows) outgrow typed TypeScript checks.

## Consequences

- Faster path to sellable reseller controls.
- Policy logic must stay centralized in gateway/modules — no scattered `if` in UI.
- Future OPA policies can mirror the same tier and scope vocabulary.
