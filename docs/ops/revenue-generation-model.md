# Revenue generation model & operating SOP

**Status:** live R&D + ops playbook · 2026-12-16  
**SSOT prices:** `lib/platform/plan-registry.ts` (paise) → `node tools/sync-plans.mjs --write`  
**Staff SOP:** `sop-revenue-lifecycle` in `lib/modules/sops/registry.ts`  
**Inventory audit:** `docs/audit/yet-to-build-revenue-2026-12.md`

---

## 1. How money enters (coded)

| Path | Entry | Recognition |
|------|--------|-------------|
| Retail Razorpay | `/api/checkout/create` → pay → verify + webhook | After **atomic** `claim_order_for_fulfillment` |
| Wholesale credit | Reseller `order_create` + `use_credit` when `wholesale_invoice` | Credit drawdown → claim → fulfill |
| Reseller-attributed retail | Same Razorpay; `reseller_id` on order | Commission accrual on post-claim outbox |
| Wallet | `use_credits` at checkout | Debit **after** claim only |
| Renewals | New checkout + `renewal_service_id` | New paid order (no saved-card auto-charge) |
| Usage overage | Meters → `usage_records` → admin `invoice-unbilled-usage` | Supplemental `hosting_invoices` (pending); staff collects — **not** auto Razorpay |

**Not revenue recognition:** checkout create alone, unpaid pending orders, `usage_records` with `invoiced: false`.

---

## 2. Who earns what

- **Platform:** list price; keeps `(100 − margin_percent)%` on commission-mode attributed orders; on wholesale, credit line / prepay economics.
- **Reseller (`commission_payout`):** `margin_percent` of paid order total (paise), staff payout with GST/TDS/UTR.
- **Reseller (`wholesale_invoice`):** off-platform margin vs drawn credit.
- **GST:** `hosting_invoices` + `tax_records` → `export-gstr1` (empty ≠ fake).

---

## 3. What bills today (registry SKUs)

**GA / beta subscriptions:** shared, VPS, workers, storage, managed DB (`db-*`), containers, tunnels, AI gateway (beta), retainers (+ hour ledger), **dns/pages/kv/queues/analytics starters**, **wordpress-managed**, **dedicated-metal**, **email-starter/business**, **website-builder-starter**, **backup-daily**, **reseller-hosting-starter**, **all DOMAIN_PRICING TLDs** (`domain-*`).

**Org budgets:** portal Agency page + daily alert collector (with renewals cron).

**Still storytelling / quote (no fake checkout):** VaultChat / VaultGit / VaultAutomation / Managed-Supabase, Inference / Vectorize / Stream, CDN/WAF until real product planes exist.

**Checkout honesty:** `validatePlanForOrder` rejects unknown IDs. `ProductPricingSection` sends non-registry tiers to `/contact?intent=quote`.

**Entitlement:** `lib/billing/entitlement.ts` — any paid order (or service) unlocks create by default; optional `category` gate for per-product SKUs.

---

## 4. Revenue generation SOP (cadence)

### Daily / continuous
1. Payment verify + webhook → claim → fulfill (auto or manual credentials).
2. Reseller webhook outbox delivery (HMAC).
3. Host cron: meter collectors + `notification-collect` (renewals).

### Weekly
1. Reconcile paid orders vs `hosting_invoices`; clear `pending_provisioning`.
2. Admin action **`invoice-unbilled-usage`** (dry-run first) → issue pending usage invoices → collect.
3. Partner applications + reseller credit utilization.

### Monthly
1. `export-gstr1`; reseller commission payout batch (UTR human).
2. Catalog: `node tools/sync-plans.mjs --check`.
3. Renewal reminder delivery health.

### Quarterly
1. Price review in `plan-registry` only → `--write` → deploy.
2. Register or retire marketing-only product pages.
3. Entitlement / SKU attach audit.

---

## 5. End-to-end staff chain (`sop-revenue-lifecycle`)

| Phase | System | Action |
|-------|--------|--------|
| Lead / partner | `leads`, `partner_applications` | Qualify; enterprise → human quote |
| SKU check | `plan-registry` | Only sell registry IDs |
| Checkout / wholesale | Razorpay or credit | Spend caps on reseller API |
| Claim | `claim_order_for_fulfillment` | Coupons/credits **after** claim |
| Fulfill | ProvisioningEngine or manual | Nodes online for auto |
| Invoice / GST | `hosting_invoices`, `export-gstr1` | Empty period = empty CSV |
| Usage | `invoice-unbilled-usage` | Flip `invoiced`; staff collect |
| Renewal | `notification-collect` | Customer re-checkouts |
| Reseller payout | ledger + `reseller_payouts` | GST/TDS + UTR human |

---

## 6. Where future revenue comes from (priority)

| Priority | Lever | Why |
|----------|-------|-----|
| P0 | Usage invoice ops + cron | Meters already write; cash loop was open |
| P0 | Per-SKU entitlement on DNS/Pages/KV/Queues | Stops free inventory after paid SKUs ship |
| P0 | Kill remaining marketing price drift | Broken checkout = lost trust |
| P1 | Email hosting + domains SKUs | High attach on shared/WP |
| P1 | Retainer hour ledger | Defend retainer ARPU |
| P1 | Renewal payment-link dunning | Reduce churn |
| P1 | Lead → quote → checkout object | Close consultancy / enterprise |
| P2 | MoR white-label domain | Reseller GTM |
| P2 | Backup / CDN / WAF SKUs | Only after real capability |
| P2 | Wave D (VMware / RHEL / ISP) | After four adapters are operated live |

---

## 7. Founder constraints (binding)

- Premium positioning — never “X% below AWS/Azure/GCP”.
- Contact only from `lib/contact.ts`.
- Claims only from `lib/claims/` with verified|estimated|target|roadmap|retired.
- “ISO 27001-aligned” not “Certified”; payments “PCI-DSS compliant payment processing via Razorpay”.

---

## 8. Ops (Coolify — not code)

- SMTP on **auth** + **app**; `ENABLE_EMAIL_AUTOCONFIRM=false`
- Host cron: `bash scripts/cron-setup.sh`
- Optional: `VAPID_*`, `TWILIO_*`, `GUACAMOLE_PUBLIC_URL`
- Every deploy: `npm run validate-prod` then `npm run smoke-test -- https://www.elsxglobal.com`
