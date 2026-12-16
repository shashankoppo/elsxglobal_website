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
| Email / website-builder / backup / domain-.com/.in SKUs | `email-*`, `website-builder-starter`, `backup-daily`, `domain-com`, `domain-in` |
| Retainer hour ledger | `retainer_hour_ledgers` + `burn-retainer-hours` + portal `/api/portal/retainers` |
| Sales quotes | `sales_quotes` + admin `create-sales-quote` |
| Renewal payment-link dunning | `renewalPaymentLinks.ts` (wired into reminder collector) |
| Category entitlements | workers/storage/tunnel/AI/containers/DB/analytics + prior DNS/Pages/KV/Queues |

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

### P0 (ops remaining)
1. Coolify redeploy + migrate (sync_plans + retainer/quotes migration).
2. Re-run `bash scripts/cron-setup.sh` (usage-invoice + meters).
3. SMTP on auth+app; `validate-prod` + smoke-test.

### P1 (still open)
4. Org usage budgets + alerts.
5. Reseller-hosting SKU / white-label panel packs.
6. Full registrar commerce for TLDs beyond .com/.in (adapters exist; checkout not wired).
7. Admin UI surfaces for quotes / retainer burn (API exists).
8. Higher registry tiers only when capability ships (no phantom `*-pro`).

### P2
9. White-label MoR domain.
10. Marketplace / private offers.
11. Wave D: VMware / RHEL / ISP.
12. CDN / WAF sold products after capability.
13. Bank payout automation (UTR still human).
14. Saved-card auto-renew (payment links cover dunning for now).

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
