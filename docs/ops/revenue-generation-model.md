# Revenue generation model & build backlog

**Status:** R&D snapshot (file-backed) · Dec 2026  
**SSOT prices:** `lib/platform/plan-registry.ts` (paise)  
**Canvas:** Cursor `canvases/revenue-gap-rnd.canvas.tsx`  
**Staff SOP:** `sop-revenue-lifecycle` in `lib/modules/sops/registry.ts`

---

## 1. How money enters (coded)

| Path | Entry | Recognition |
|------|--------|-------------|
| Retail Razorpay | `/api/checkout/create` → pay → verify + webhook | After **atomic** `claim_order_for_fulfillment` |
| Wholesale credit | Reseller `order_create` + `use_credit` when `wholesale_invoice` | Credit drawdown → claim → fulfill |
| Reseller-attributed retail | Same Razorpay; `reseller_id` on order | Commission accrual on post-claim outbox |
| Wallet | `use_credits` at checkout | Debit **after** claim only |
| Renewals | New checkout + `renewal_service_id` | New paid order (no saved-card auto-charge) |

**Not revenue recognition:** checkout create, unpaid pending orders, `usage_records` with `invoiced: false`.

---

## 2. Who earns what

- **Platform:** list price; keeps `(100 − margin_percent)%` on commission-mode attributed orders; on wholesale, credit line / prepay economics.
- **Reseller (`commission_payout`):** `margin_percent` of paid order total (paise), staff payout with GST/TDS/UTR.
- **Reseller (`wholesale_invoice`):** off-platform margin vs drawn credit.
- **GST:** `hosting_invoices` + `tax_records` → `export-gstr1` (empty ≠ fake).

---

## 3. What bills vs inventory-only

**Bills (active registry SKUs):** shared, VPS (+ custom), workers, storage, managed DB, containers, tunnels, AI gateway (beta), retainers.

**Inventory / no SKU:** VaultKV, Queues, Pages, DNS zones, VaultAnalytics (no plan line), security dumps, WordPress/Dedicated marketing (hardcoded prices), email hosting, website-builder, stream/vectorize/inference storytelling pages.

**Drift risk:** `lib/pricing/registry.ts`, `lib/data/cloud-pricing.ts`, and VaultHost `pricing-client.tsx` `DEFAULT_PLANS` (`vps-1`, `dedicated-metal`, `wp-managed`) must not be used for quotes — checkout should resolve registry / synced `hosting_plans` only.

**Entitlement gap:** `lib/billing/entitlement.ts` — any one paid order can unlock broad cloud create/deploy APIs (not per-product SKU).

---

## 4. Yet-to-build (places, features, systems)

### P0 — close the money loop
1. **Meter → invoice** — flip `usage_records.invoiced`, write supplemental invoices (workers/storage/tunnel meters already write).
2. **Retainer hour ledger** — burn-down tied to `retainer-*` SKUs.
3. **Paid DNS / Pages / KV / Queues SKUs** in `plan-registry` + `sync-plans` + per-product entitlement.
4. **Kill pricing/testimonial/compliance drift** on marketing (registry IDs only; claims-backed proof; ISO 27001-aligned).

### P1 — grow ARPU / reduce churn
5. Managed **email hosting** SKU (panel mail exists partially).
6. **Dedicated / WordPress / reseller-hosting** plans in registry (replace hardcoded pages).
7. **VaultAnalytics** paid SKU (product live, no plan line).
8. Renewal **payment-link dunning** / eventual auto-charge.
9. Org **usage budgets + alerts**.
10. **Lead → quote → checkout** object (leads exist; quote entity open).

### P2 — scale / GTM
11. White-label **MoR domain** (legal + DNS).
12. Marketplace / private offers.
13. Customer-visible **backup** SKU.
14. Wave D: VMware / RHEL / ISP (only after four live adapters operated).

### Places map (inventory vs revenue)

| Surface | Maturity | Revenue? |
|---------|----------|----------|
| `/vaulthost/vps|workers|storage|database|containers|tunnel|ai-gateway` | Registry + checkout | Yes |
| `/vaulthost/wordpress|dedicated|pricing` DEFAULT_PLANS | Hardcoded / drift | Risky |
| `/vaulthost/dns|pages|kv|queues|email|vaultanalytics|…` | Marketing / portal console | No SKU |
| `/portal/billing|services|reseller` | Live when DB populated | Yes (post-claim) |
| `/portal/cloud/*` | Inventory UX | Meter write ≠ invoice |
| `/admin/billing|partners|lifecycle` | Ops | Settlement human |
| Marketing services/industries/consultancy | Lead-gen | No checkout SKU |
| Admin terminal / RHEL·ISP connectors | Stub | No |

### Ops (not code)
- Coolify SMTP on **app** + **auth**, host cron `scripts/cron-setup.sh`, optional VAPID/Twilio, `validate-prod` + smoke-test after every deploy.

---

## 5. Revenue ops SOP chain

| Phase | System | Staff SOP |
|-------|--------|-----------|
| Lead / partner apply | `leads`, `partner_applications` | Qualify; quote entity still open |
| Authorize reseller | `create-reseller`, `app_metadata.reseller_id` | `sop-reseller-authorize` |
| Checkout / API order | plan-registry, Razorpay or credit | Purchase gate / spend caps |
| Claim | `claim_order_for_fulfillment` | `sop-fulfillment-claim-order` |
| Fulfill | ProvisioningEngine or manual | Nodes or credential delivery |
| Invoice / GST | `hosting_invoices`, `export-gstr1` | Empty period = empty CSV |
| Renewal | `notification-collect` | Customer re-checkouts |
| Reseller payout | ledger + `reseller_payouts` | `sop-reseller-payout-gst-tds` [HUMAN] bank |
| Meter review | `usage_records` | Invoice loop still open |

Full lifecycle checklist: **`sop-revenue-lifecycle`**.

---

## 6. Revenue generation SOP (operating cadence)

**Weekly**
- Reconcile paid orders vs invoices; open `pending_provisioning` queue.
- Review uninvoiced `usage_records` volume (until P0 meter→invoice ships).
- Partner applications + reseller credit utilization.

**Monthly**
- `export-gstr1`; reseller commission payout batch (UTR human).
- Renewal reminder delivery check (cron healthy).
- Catalog drift check: `node tools/sync-plans.mjs --check`.

**Quarterly**
- Price review in `plan-registry` only → `--write` → deploy.
- Entitlement / SKU attach audit (which consoles unlocked without SKU).
- Retire or register marketing-only product pages.

---

## 7. Founder constraints (binding)

- Premium positioning — never “X% below AWS/Azure/GCP”.
- Contact only from `lib/contact.ts`.
- Claims only from `lib/claims/` with verified|estimated|target|roadmap|retired.
- “ISO 27001-aligned” not “Certified”; payments “PCI-DSS compliant payment processing via Razorpay”.
