# Yet-to-build inventory + revenue R&D

**Date:** 2026-12-16 (completeness re-audit)  
**Companion:** `docs/ops/revenue-generation-model.md`  
**% report:** `docs/audit/repo-completeness-2026-12.md` → **MSP weighted 84%**

---

## Shipped (code complete)

| Area | Evidence |
|------|----------|
| Core commerce | Razorpay → claim → fulfill; plan-registry SSOT |
| Webhook idempotency | `payment_webhook_events` + claim before fulfill |
| Edge / data SKUs + entitlements | DNS/Pages/KV/Queues/Workers/Storage/Tunnel/AI/DB/Containers/Analytics |
| Email / builder / backup / reseller hosting | Registry SKUs |
| All DOMAIN_PRICING TLDs | `domain-*` plans generated into registry + checkout |
| Usage → invoice | Admin + cron `/api/platform/usage/invoice` |
| Cost explorer | `/portal/usage` + `/api/portal/usage/explorer` |
| Retainer hour ledger | Migration + fulfill hook + admin `/admin/retainers` + portal API |
| Sales quotes | `sales_quotes` + `/admin/quotes` |
| Renewal payment-link dunning | Wired into reminder collector |
| Org usage budgets + alerts | `org_usage_budgets` + portal org UI + daily collect |
| Intl tax / FX / regions | Tax profiles · indicative FX · India GA honesty |
| Stripe MoR (INR) | `lib/payments` + `/api/webhooks/stripe` · admin enable + sk_ key |
| Marketplace / App Store | `lib/marketplace` · portal + admin · private offers |
| CDN / WAF control plane | Beta SKUs + policy APIs · edge adapters `later` |
| i18n | en-IN / en-GB / en-US dictionaries |
| Reseller webhooks / brand / statements | Prior ship |

---

## Ops only (not code)

1. Coolify **redeploy** `main` (marketplace/edge migrations + sync_plans).
2. `bash scripts/cron-setup.sh` on host (meters, usage-invoice, notifications/budgets).
3. SMTP on **auth** + **app**; `ENABLE_EMAIL_AUTOCONFIRM=false`.
4. `npm run validate-prod` then `npm run smoke-test -- https://www.elsxglobal.com`.
5. Optional: Stripe keys + enable for alternate INR processor.

---

## Intentionally deferred (capability / legal)

| Item | Why deferred |
|------|----------------|
| White-label MoR custom domain | Legal + DNS + payment MoR agreement |
| Live CDN/WAF edge push | Connectors `edge-cdn` / `edge-waf` stay `later` until vendor/node online |
| Wave D: VMware / RHEL / ISP drivers | Slots only until four live adapters are operated |
| Bank payout auto-rail | UTR remains human; `lib/payments/payouts.ts` documents honesty |
| Saved-card auto-renew | Payment links cover dunning; card vault is separate PCI scope |
| Full multi-locale UI routing | Dictionaries exist; App Router `[locale]` later |

---

## Operator SOP (short)

```
Qualify lead → create quote (admin/quotes) → customer checkout
Claim → fulfill → retainer ledger opens if retainer SKU
Weekly: invoice-unbilled-usage (or cron)
Daily cron: renewals + payment links + org budget alerts
Monthly: export-gstr1 + reseller payouts (UTR human)
```
