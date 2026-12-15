# RUNBOOK-004 — Platform SOPs control plane

## Purpose

Manage operating procedures as first-class data: DB tables, modular registry, admin UI, portal guides, OpenAPI, and MCP — synchronized with KB articles.

## Tables

- `platform_sops` — slug, category, audience, risk_tier, status, kb_slug, connector_id, target_service
- `platform_sop_steps` — ordered steps with `is_human_gate` and `action_hint`
- `platform_sop_formats` — CSV/checklist templates per SOP

## Surfaces

| Role | Path |
|---|---|
| Staff manage | `/admin/sops` |
| Customer/reseller read | `/portal/sops` |
| API | `/api/platform/sops` |
| MCP | `vaulthost_sop_runbook` |
| KB | `/vaulthost/kb/platform-sops-operating-book` |

## Sync

1. Code SSOT: `lib/modules/sops/registry.ts`
2. POST `{ "action": "sync_registry" }` as staff
3. Admin upserts become `source=admin` without deleting other rows

## Day-2 entry points

| Concern | Where |
|---|---|
| Host ops / backup / restore | `OPERATIONS.md` |
| Deploy | `RUNBOOK-002-deployment.md` |
| Incidents | `RUNBOOK-001-incident-response.md` |
| Action Gateway dual-control | `RUNBOOK-003-action-gateway-operations.md` |
| Connector health | `/admin/connectors` · `GET /api/platform/connectors?health=1` |
| Manual DR drill | `OPERATIONS.md` → Manual DR drill checklist |

## Related

ADR-007 outbox, ADR-009 reseller ledger, ADR-010 connectors, RUNBOOK-001/002/003.
