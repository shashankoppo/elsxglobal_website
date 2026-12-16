# ADR-013 — Platform app kernel (Odoo-class modules)

**Status:** Accepted  
**Date:** 2026-12-17

## Decision

Installable apps live in `lib/apps/registry.ts`. Deployment toggles persist in `platform_apps`. Portal/admin nav and API gates honor `enabled`.

## Consequences

Staff toggles via `/admin/apps` and `PATCH /api/platform/apps`. Missing DB row falls back to `defaultEnabled`.
