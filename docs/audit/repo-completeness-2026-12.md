# Repo completeness audit (short)

**Date:** 2026-12-16  
**Scope:** Sellable India-first MSP / VaultHost control plane (not AWS parity)  
**Method:** Engineering judgment per plane — code present + honest ops path. Ops redeploy not counted as code.

## Headline

| Lens | Score |
|------|------:|
| **MSP sellable (weighted)** | **78%** |
| Hyperscaler catalog families (matrix) | **37% have** (7/19) · weighted ~**60%** |
| Intentionally deferred / not started | **~12%** of MSP scope |

Weights favor money + auth (checkout, claim, tax, portal) over edge/CDN/MoR.

## Planes (% complete)

| Plane | % | State |
|-------|--:|-------|
| Auth / JWT invariants | 92 | Done |
| Plan registry + sync | 95 | 56 plans · 52 active |
| Checkout → claim → fulfill | 90 | Atomic claim + dual path |
| Webhook idempotency | 88 | `payment_webhook_events` |
| Invoices / GST / credits | 86 | Done |
| Tax profiles + INR settlement | 82 | IN_B2C/B2B/EXPORT · Razorpay INR |
| Indicative FX + regions honesty | 78 | Display only · India GA |
| Portal hosting / billing | 80 | Done |
| Usage meter → invoice | 72 | Writers + cron path |
| Cost explorer (portal) | 58 | Product rollup · not AWS CE |
| Org IAM + budgets | 76 | Done |
| Retainers / quotes / dunning | 80 | Done |
| Reseller / partners | 58 | Partial |
| Support SLA / macros | 74 | Done |
| Fulfillment adapters | 45 | Manual default · needs live nodes |
| Edge / CDN / WAF SKUs | 18 | Deferred honesty |
| Stripe / foreign MoR | 12 | Settings + honesty gate only |
| i18n (multi-locale) | 28 | en-IN dictionary skeleton |
| Wave D (VMware/RHEL/ISP) | 8 | Marked later |

## Status mix (MSP scope)

| Bucket | Share |
|--------|------:|
| Complete / GA-in-code | 62% |
| Partial | 26% |
| Missing / deferred | 12% |

## Ops still required (0% of score until done)

1. Coolify redeploy `main` (migrations + this ship)
2. Host cron (`scripts/cron-setup.sh`)
3. SMTP auth+app; `ENABLE_EMAIL_AUTOCONFIRM=false`
4. `validate-prod` + `smoke-test`

## Not building now (honest defer)

White-label MoR domain · marketplace · CDN/WAF sold SKUs · bank payout auto · saved-card vault · Wave D connectors.
