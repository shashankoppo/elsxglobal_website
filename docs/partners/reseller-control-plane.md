# Reseller Control Plane — Operator Guide

**Status:** Real for dual-track ledger, KPI overview, portal/API **order_create**, wholesale **credit drawdown**, brand kit → **portal chrome**, HMAC **webhooks**, statement CSV/JSON, `/api/v1/reseller`, partner API docs, invite email + `/portal/reseller-invite/` accept. Pending customer payment is the existing hosting order from portal Billing.  
**Real:** Hostname attach, DNS TXT/CNAME verify, and verified-host rewrite for the partner website. Checkout still runs on VaultHost.
**Not real yet:** Merchant-of-record checkout on the custom hostname, TLS attach on the edge (ops after verify), automatic bank transfer rails (UTR is staff-recorded), public capacity marketplace, unsupervised delivery, RHEL/ISP connectors (`later`). Mixpanel is excluded. VMware is Wave D.

Infrastructure and delivery desks open after staff approval at `/portal/partners/infra` and `/portal/partners/delivery`. Partners save a program profile and submit work items. Staff review those profiles and the queue on `/admin/partners`. Published claims stay a deal-room attachment at `/portal/data-room`; they are not a customer sidebar page. Deal-room create needs a deal-room license or an approved partner desk, not a marketplace hosting plan.

## Surfaces

| Surface | Path |
|---|---|
| Portal console | `/portal/reseller` |
| Reseller office | `/reseller/` |
| Infrastructure desk | `/portal/partners/infra` |
| Delivery desk | `/portal/partners/delivery` |
| Customer invite accept | `/portal/reseller-invite/` |
| Brand kit (console tab) | `/portal/reseller` → Brand kit |
| Partner brand mirror | `/portal/partners/settings` |
| Portal chrome API | `GET /api/portal/brand` |
| Brand resolver | `lib/reseller/brandContext.ts` |
| Session API | `/api/reseller/console` |
| Partner API | `/api/v1/reseller` |
| Modules (entitlements) | `/portal/marketplace` |
| Connectors | `/api/platform/connectors` |
| Admin matrix | `/admin/connectors` |
| Admin payouts | `/admin/billing` → Resellers |
| OpenAPI | `/api/openapi` |
| KB | `/vaulthost/kb/reseller-console-guide` · `/vaulthost/kb/reseller-brand-portal-chrome` · `/vaulthost/kb/marketplace-enable-modules` |
| SOPs | `/portal/sops` · `/admin/sops` · `/api/platform/sops` |

## Brand → portal chrome workflow

1. Reseller saves brand kit (https logo, `#RRGGBB`, support email, tagline).
2. Customer is linked via `reseller_customers`.
3. Customer session → `GET /api/portal/brand` → `resolvePortalBrand` (signed-in client; brand-only view; commercial reseller columns stay closed).
4. Portal layout applies logo / name / accent / support email.
5. Custom hostname can attach and verify for the partner website. Merchant-of-record checkout stays on VaultHost. TLS on the custom host is still edge ops after verify.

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
