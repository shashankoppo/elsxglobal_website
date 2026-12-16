# Reseller Control Plane — Operator Guide

**Status:** Real for dual-track ledger, KPI overview, portal/API **order_create**, wholesale **credit drawdown**, brand kit, HMAC **webhooks**, statement CSV/JSON, `/api/v1/reseller`, partner API docs.  
**Not real yet:** White-label custom domain / MoR checkout, automatic bank transfer rails (UTR is staff-recorded), RHEL/ISP connectors (`later`). Mixpanel is excluded. VMware is Wave D.

## Surfaces

| Surface | Path |
|---|---|
| Portal console | `/portal/reseller` |
| Session API | `/api/reseller/console` |
| Partner API | `/api/v1/reseller` |
| Connectors | `/api/platform/connectors` |
| Admin matrix | `/admin/connectors` |
| Admin payouts | `/admin/billing` → Resellers |
| OpenAPI | `/api/openapi` |
| KB | `/vaulthost/kb/reseller-console-guide` |
| SOPs | `/portal/sops` · `/admin/sops` · `/api/platform/sops` |

## Invariants

1. Commission payable ≠ credit used (ADR-009).
2. Ledger is append-only; caches updated by trigger only.
3. Mutations require `Idempotency-Key` on `/api/v1/reseller`.
4. Prices from `lib/platform/plan-registry.ts` only.
5. Auth via `getUser()` / hashed API keys; privilege from `app_metadata.reseller_id`.

## Related ADRs

- ADR-007 Postgres outbox  
- ADR-008 Policy before OPA  
- ADR-009 Dual-track ledger  
- ADR-010 Universal Connector Registry  
