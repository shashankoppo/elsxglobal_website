# Hyperscaler Ops Gap Audit — VaultHost vs AWS / GCP / Azure / Cloudflare / Alibaba Cloud

**Date:** 2026-03-07 (session continuation)  
**Scope:** Product packaging (edge free tiers, retainers, monthly terms) + Admin / Control Plane maturity  
**Method:** Codebase inventory + industry control-plane comparison (Console, Billing, Support, IAM, Observability)

---

## Executive verdict

VaultHost is a credible **premium INR self-hosted control plane** for hosting commerce (plans → Razorpay → atomic fulfillment → portal). It is **not yet** at hyperscaler admin depth. Closest peer framing: **mid-market MSP panel** (cPanel WHMCS / CloudPanel class) with stronger auth invariants than typical WHMCS, but thinner than AWS Organizations + Cost Explorer + Support Center + CloudWatch + IAM Access Analyzer.

**Must-keep positioning (Founder rules):** premium, no “cheaper than AWS” claims, no invented free forever edge SKUs when Cloudflare/AWS charge for usable production edge.

---

## 1. Packaging decisions locked this pass

| Decision | Industry analogue | VaultHost action |
|----------|-------------------|------------------|
| No free edge / tunnel / storage / AI gateway SKUs | Cloudflare Workers free is loss-leader; ngrok free is crippled; Alibaba/AWS charge for production edge. Premium MSP rarely give unlimited free edge. | Retired `*-free` (`is_active: false`); paid `*-starter` SKUs |
| Monthly buyers pick **1–5 month** prepaid | AWS Savings Plans / Reserved are 1–3yr; digitalocean monthly is 1 mo; many Indian hosts sell 1/3/6/12. 1–5 fills short prepaid without dumping everything as “monthly list prices”. | `term_months` + checkout UI; fulfillment renews by term |
| Monthly **retainer modules** | AWS Enterprise Support / TAM; Cloudflare Preferred Partner; MSP “managed hours” | `retainer-support-starter/pro`, `retainer-devops` in plan-registry |
| CDN copy | “Free CDN” marketing is commodity fluff | Wording → “CDN included” on paid hosting |

---

## 2. Capability matrix (Admin / Ops)

Legend: **G** = good / shipped · **P** = partial · **M** = missing · **D** = demo/honesty-gated

| Capability | AWS | GCP | Cloudflare | Alibaba | VaultHost today | Gap priority |
|------------|-----|-----|------------|---------|-----------------|--------------|
| Org / account hierarchy | G | G | G (accounts) | G | M (single tenant user) | P1 |
| Fine-grained IAM / RBAC | G | G | G | G | P (admin vs user; Action Gateway tiers) | P0 |
| Billing console + invoices + tax | G | G | G | G | P (hosting_invoices; mark paid/void now; GST export partial/demo) | P0 |
| Usage metering writers | G | G | G | G | M/P (schema exists; writers incomplete) | P0 |
| Cost explorer / budgets / alerts | G | G | P | G | M | P1 |
| Support Center (assign, SLA, macros) | G | G | G | G | P (reply + status + assign + notes + priority) | P0→P1 |
| Refund / credit memos | G | G | G | G | P (exceptional admin Razorpay refund; no public refunds) | OK for policy |
| Fleet inventory + power | G | G | N/A edge | G | P (manual provision + honesty-gated fake fleet) | P1 |
| Observability (metrics/logs/traces) | G | G | G | G | M (status probes only) | P1 |
| Audit log (who did what) | G | G | G | G | G (admin_activity_log) | Keep |
| Dual-control destructive ops | P | P | P | P | G (Action Gateway T2/T3) | Differentiator |
| Marketplace / private offers | G | G | P | G | M | P2 |
| Edge free forever marketing | G* | G* | G | P | **Removed** for VH | Done |

\*Hyperscalers use free tiers as acquisition; VaultHost deliberately does **not**.

---

## 3. Where VaultHost already beats “cheap panels”

1. **Auth invariants:** `getUser()` + `app_metadata.role` only; timing-safe secrets.  
2. **Atomic fulfillment:** `claim_order_for_fulfillment` races verify + webhook correctly.  
3. **Plan SSOT:** `lib/platform/plan-registry.ts` + `sync-plans.mjs`.  
4. **Action Gateway:** dual-control for irreversible ops (rare in WHMCS clones).  
5. **Honesty pass:** demo fleet/billing badges instead of fake production metrics.

---

## 4. P0 admin gaps still open (post this pass)

| ID | Gap | Hyperscaler bar | Next step |
|----|-----|-----------------|-----------|
| A-01 | Multi-admin RBAC (roles: billing, support, ops, master) | IAM groups | `admin_users.role` + route guards |
| A-02 | GST invoice series + e-invoice / GSTR export real data | Tax console | Replace demo GST rows with `hosting_invoices` + `tax_records` |
| A-03 | Usage meter writers for Workers/Storage/Tunnel | CloudWatch/Billing | Cron + insert into usage tables used by portal |
| A-04 | Ticket SLA clocks + macros + CSAT | Support Center | Extend `support_tickets` with `first_response_at`, `resolved_at` |
| A-05 | Customer 360 deep link (orders↔services↔invoices↔tickets↔payments) | Account console | Single admin drawer already partial — finish joins |
| A-06 | Credit notes after exceptional refund | Billing | Table + PDF stub |

Shipped in this pass toward A-04/A-05/A-02 surface: `update-ticket` (priority, assignee, internal notes), `update-invoice-status` (paid/void on `hosting_invoices`), ticket ops detail UI.

---

## 5. Competitive packaging notes (edge / free)

| Vendor | Free edge reality | Implication for VaultHost |
|--------|-------------------|---------------------------|
| Cloudflare | Generous Workers free; paid for custom domains / Unbound limits | Do not copy “Free” SKU naming; Starter paid is fine |
| AWS Lambda | Free tier then pay | Metered later; no “Forever Free” product card |
| GCP Cloud Run | Free tier then pay | Same |
| Alibaba Function Compute | Trial / free quota | Same |
| ngrok / tunnels | Free is branding + severe limits | Paid Tunnel Starter is correct |
| R2 / S3 | R2 has free egress narrative but storage billed | Paid Storage Starter + ₹0 egress on paid plans is honest |

---

## 6. Recommended roadmap (90 days)

**Days 0–30:** RBAC; real GST from invoices; usage writers for 1 product (Workers); ticket SLA timestamps.  
**Days 31–60:** Customer 360; budgets/alerts; credit notes; retainer hour tracking table.  
**Days 61–90:** Org accounts (agency); Cost explorer; basic metrics dashboards (Prometheus/OpenTelemetry ingest).

---

## 7. Non-goals (explicit)

- Matching AWS feature count.  
- Free forever edge for acquisition vanity.  
- Public self-serve refunds (Founder: sales final; admin exceptional only).

---

## 8. Traceability

- Plans: `lib/platform/plan-registry.ts`  
- Terms: `lib/billing/pricingMath.ts` (`MONTHLY_TERM_OPTIONS`, `normalizeTermMonths`)  
- Checkout: `app/(vaulthost)/vaulthost/checkout/checkout-client.tsx`, `app/api/checkout/create/route.ts`  
- Fulfillment: `lib/billing/orderFulfillment.ts`  
- Migration: `supabase/migrations/20261207210000_term_months_and_ticket_ops.sql`  
- Admin: `update-ticket`, `update-invoice-status` in `app/api/admin/route.ts`
