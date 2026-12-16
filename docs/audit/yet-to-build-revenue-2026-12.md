# Yet-to-build inventory + revenue R&D

**Date:** 2026-12-16 (complete pass)  
**Companion:** `docs/ops/revenue-generation-model.md`

---

## Shipped (code complete)

| Area | Evidence |
|------|----------|
| Core commerce | Razorpay → claim → fulfill; plan-registry SSOT |
| Edge / data SKUs + entitlements | DNS/Pages/KV/Queues/Workers/Storage/Tunnel/AI/DB/Containers/Analytics |
| Email / builder / backup / reseller hosting | Registry SKUs |
| All DOMAIN_PRICING TLDs | `domain-*` plans generated into registry + checkout |
| Usage → invoice | Admin + cron `/api/platform/usage/invoice` |
| Retainer hour ledger | Migration + fulfill hook + admin `/admin/retainers` + portal API |
| Sales quotes | `sales_quotes` + `/admin/quotes` |
| Renewal payment-link dunning | Wired into reminder collector |
| Org usage budgets + alerts | `org_usage_budgets` + portal org UI + daily collect |
| Reseller webhooks / brand / statements | Prior ship |

---

## Ops only (not code)

1. Coolify **redeploy** `main` (runs migrations including sync_plans + budgets/retainers/quotes).
2. `bash scripts/cron-setup.sh` on host (meters, usage-invoice, notifications/budgets).
3. SMTP on **auth** + **app**; `ENABLE_EMAIL_AUTOCONFIRM=false`.
4. `npm run validate-prod` then `npm run smoke-test -- https://www.elsxglobal.com`.

---

## Intentionally deferred (capability / legal)

| Item | Why deferred |
|------|----------------|
| White-label MoR custom domain | Legal + DNS + payment MoR agreement — config surface only later |
| Marketplace / private offers | Needs catalog + contracts after live adapters operated |
| Wave D: VMware / RHEL / ISP | Connectors marked `later` until four live adapters are operated |
| CDN / WAF as sold SKUs | No live edge WAF/CDN product plane yet (marketing ≠ SKU) |
| Bank payout auto-rail | UTR remains human; ledger already records payouts |
| Saved-card auto-renew | Payment links cover dunning; card vault is a separate PCI scope |

---

## Operator SOP (short)

```
Qualify lead → create quote (admin/quotes) → customer checkout
Claim → fulfill → retainer ledger opens if retainer SKU
Weekly: invoice-unbilled-usage (or cron)
Daily cron: renewals + payment links + org budget alerts
Monthly: export-gstr1 + reseller payouts (UTR human)
```
