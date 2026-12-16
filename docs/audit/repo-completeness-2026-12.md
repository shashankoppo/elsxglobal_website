# Repo completeness audit (short)

**Date:** 2026-12-16 (marketplace / edge / payments plane)  
**Scope:** Sellable India-first MSP / VaultHost control plane (not AWS parity · not sci-fi)  
**Method:** Engineering judgment per plane — code present + honest ops path.

## Headline

| Lens | Score |
|------|------:|
| **MSP sellable (weighted)** | **84%** |
| Hyperscaler catalog families (matrix) | ~**42% have/building-weighted** · Marketplace/CDN/WAF now **building** |
| Intentionally deferred (live edge push, Wave D drivers, bank auto) | **~8%** |

## Planes (% complete)

| Plane | % | State |
|-------|--:|-------|
| Auth / JWT invariants | 92 | Done |
| Plan registry + sync | 96 | +CDN/WAF/marketplace SKUs |
| Checkout → claim → fulfill | 90 | Done |
| Webhook idempotency | 88 | Razorpay + Stripe |
| Payment providers (modular) | 78 | Razorpay live · Stripe INR optional |
| Marketplace / App Store | 72 | Catalog, installs, private offers, admin |
| Invoices / GST / credits | 86 | Done |
| Tax + INR settlement | 82 | Done |
| Portal hosting / billing / usage | 80 | Done |
| CDN control plane | 55 | Beta policy + SKU · adapter later |
| WAF control plane | 52 | Beta policy + SKU · adapter later |
| Org IAM + budgets | 76 | Done |
| Retainers / quotes / dunning | 80 | Done |
| Support SLA / macros | 74 | Done |
| Fulfillment adapters | 45 | Manual default |
| i18n (en-IN/GB/US) | 45 | Dictionaries · no full UI routing |
| Wave D (VMware/RHEL/ISP) | 15 | Connector slots only |
| Bank payout auto-rail | 10 | Manual UTR honesty |

## Status mix (MSP scope)

| Bucket | Share |
|--------|------:|
| Complete / GA-in-code | 66% |
| Partial / beta control plane | 26% |
| Missing / deferred drivers | 8% |

## Ops still required

1. Coolify redeploy `main` (marketplace + edge migrations + sync_plans)
2. Host cron · SMTP · `validate-prod` · `smoke-test`
3. Optional: Stripe keys + enable toggle for MoR path

## Not claiming

Global Anycast CDN fleets, planet-scale scrubbing networks, or multi-currency MoR without legal agreements. Architecture is modular so those adapters plug in when real.
