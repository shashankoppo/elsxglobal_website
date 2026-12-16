# Yet-to-build inventory + revenue R&D

**Date:** 2026-12-16  
**Companion:** `docs/ops/revenue-generation-model.md`

Deep scan of pages, portals, systems, and money loops. Maturity labels: **shipped** · **partial** · **stub** · **marketing-only**.

---

## A. Recently shipped (this cycle)

| Item | Evidence |
|------|----------|
| DNS / Pages / KV / Queues / Analytics starters | `plan-registry.ts` + `*_sync_plans.sql` |
| WordPress + Dedicated Metal SKUs | `wordpress-managed`, `dedicated-metal` |
| Usage → invoice | `lib/billing/usageInvoice.ts` + admin `invoice-unbilled-usage` |
| Checkout registry gate | `validatePlanForOrder` on `/api/checkout/create` |
| Pricing / compare drift kill | Registry IDs in DEFAULT_PLANS; phantom CTAs → `/contact` |
| ProductPricingSection honesty | Non-registry plan IDs → quote contact |
| Reseller webhooks / brand / statements | Prior ship (`20261216200000_*`) |

---

## B. Surfaces map

| Surface | Maturity | Revenue? | Next build |
|---------|----------|----------|------------|
| Retail checkout + Razorpay claim/fulfill | shipped | Yes | — |
| Shared / VPS / Workers / Storage / DB / Containers / Tunnel / AI / Retainers | shipped | Yes | AI out of beta |
| DNS / Pages / KV / Queues / Analytics | partial | Yes after migrate | Per-SKU entitlement callers |
| WordPress / Dedicated pages | partial | Yes | Honest CTAs → registry IDs |
| Portal billing / services / invoices | shipped | Yes | — |
| Portal cloud consoles | partial | Meter ≠ cash until invoice job | Wire category entitlement |
| Portal reseller + API + webhooks | shipped | Wholesale + commission | MoR domain |
| Admin billing / partners / lifecycle / nodes | shipped | Ops | Usage invoice in UI button |
| Email / website-builder / domains | marketing-only | No | Registry SKUs + registrar |
| VaultChat / Git / Automation / Managed-Supabase | marketing-only | Quote only | SKU or keep quote |
| Inference / Vectorize / Stream | marketing-only | Quote only | Capability then SKU |
| Security / CDN / WAF / Bot / Zero-trust | marketing-only | No | Real product then SKU |
| Action Gateway | shipped | Ops | — |
| Connectors Proxmox/Hestia/Ptero/CyberPanel | shipped | Fulfillment | Live nodes |
| RHEL / ISP / VMware | stub / later | No | Wave D |
| Marketing consultancy / industries | marketing-only | Lead-gen | Quote object |

---

## C. Open build backlog

### P0
1. Deploy migration for new SKUs; confirm `hosting_plans` rows.
2. Call `blockIfUnpaidCreate(..., { category })` from DNS/Pages/KV/Queues/Analytics APIs.
3. Cron or admin UI button for `invoice-unbilled-usage` (dry-run → commit).
4. Retainer hour burn-down table.
5. Coolify SMTP + host cron + validate-prod / smoke-test.

### P1
6. `email_hosting` + domain registrar SKUs.
7. Website-builder / reseller-hosting plans.
8. Higher tiers only after registry rows (no phantom `*-pro` checkout).
9. Renewal payment-link dunning.
10. Org usage budgets + alerts.
11. Lead → quote → checkout entity.
12. Customer-visible backup SKU (platform backup ≠ product).

### P2
13. White-label MoR domain.
14. Marketplace / private offers.
15. Wave D: VMware / RHEL / ISP.
16. CDN / WAF sold products after capability.
17. Bank payout automation (UTR still human).

---

## D. Revenue contribution model (by lever)

| Lever | Mechanism | Est. role |
|-------|-----------|-----------|
| Core compute (VPS/shared/dedicated/WP) | Subscription Razorpay | Primary ARR |
| Edge (workers/storage/tunnel) | Sub + overage meter → invoice | Growth + expansion |
| Data plane (DB/containers/KV/queues) | Subscription | Stickiness |
| DNS / Pages / Analytics | New starters | Attach / land |
| Retainers | Monthly SKU + hours (open) | Services margin |
| Reseller | Wholesale credit + commission | Channel |
| Email / domains (unbuilt) | High attach | Future ARPU |
| Consultancy / quote | Human deal → checkout | Enterprise |

**Cash recognition rule:** only post-claim paid orders + collected usage invoices count as revenue. Pending meters and abandoned checkouts do not.

---

## E. SOP one-pager (operator)

```
1. Confirm SKU in plan-registry (reject drift IDs)
2. Customer pays OR reseller draws credit
3. claim_order_for_fulfillment wins → fulfill
4. Invoice + tax_records written
5. Weekly: invoice-unbilled-usage (dryRun → live)
6. Monthly: export-gstr1 + reseller payouts (UTR)
7. Renewals: reminders → customer re-checkout
```

Full steps: `sop-revenue-lifecycle` in SOP registry.
