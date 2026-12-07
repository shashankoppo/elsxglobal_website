# Hyperscaler Plane Audit — Multi-Persona + Orchestration

**Date:** 2026-12-08  
**Scope:** End-to-end control plane (checkout → fulfill → portal → admin → meter) vs AWS / GCP / Cloudflare / Alibaba / Hostinger / GoDaddy maturity bar  
**Method:** Code inventory + persona walkthroughs + adversarial checks (red-team skill personas adapted)  
**Companion:** `docs/audit/hyperscaler-ops-gap-2026-03.md` (ops packaging) · SSOT matrix code: `lib/orchestration/competitive-matrix.ts`

---

## Executive verdict vs hyperscaler bar

**Honest maturity: ~18–22% of top-0.001% hyperscaler control-plane depth.**

VaultHost is a **credible premium INR MSP / self-hosted commerce + cloud console** with stronger auth/fulfillment invariants than typical WHMCS clones. It is **not** an AWS/GCP/Cloudflare peer:

| Dimension | Score (0–100) | Notes |
|-----------|---------------|-------|
| Commerce (plans → Razorpay → claim → invoice) | 72 | Atomic claim is real differentiator |
| Staff IAM / RBAC | 45 | A-01 multi-role shipped this pass; no org hierarchy |
| Orchestration / provision | 35 | Manual default; adapters exist; fleet thin |
| Usage metering | 30 | Writers + `/api/platform/meter` shipped; no full rate card / cron fleet |
| Edge / global network | 8 | No Anycast CDN/WAF product — do not claim |
| Observability | 15 | Status probes only |
| Marketplace / private offers | 5 | Out of scope |

**Positioning (Founder rules):** data sovereignty, INR+GST, local engineering support. Never “cheaper than AWS.” ISO 27001-**aligned**; PCI via Razorpay. Contact only from `lib/contact.ts`.

---

## A. Multi-persona findings

Severity: **P0** ship/blocker · **P1** this sprint · **P2** backlog.

### A1. Customer / buyer (checkout → portal)

| ID | Sev | Finding | Evidence | Fix direction |
|----|-----|---------|----------|---------------|
| C-01 | P1 | Checkout depends on admin `payment_settings` SoT; misconfig still possible if Razorpay keys absent | `lib/billing/paymentSettings.ts`, `0beadb9` | Keep validate-prod gate; admin Payments tab health |
| C-02 | P1 | Post-pay portal may show provisioning while credentials are manual | `orderFulfillment.ts`, portal services | Credential delivery UX + ETA honesty |
| C-03 | P2 | PAYG / metered copy exists; wallet deduction path partial | checkout-client, `credit_ledger` | Complete meter→ledger loop |
| C-04 | — | Plan SSOT is solid; no invented free edge SKUs | `plan-registry.ts` | Keep |

### A2. Expert operator / SRE

| ID | Sev | Finding | Evidence | Fix direction |
|----|-----|---------|----------|---------------|
| O-01 | P0 | Orchestration was a thin re-export; lifecycle not explicit | was `lib/orchestration/index.ts` | **Shipped:** lifecycle state machine + plane summary |
| O-02 | — | Auto fulfill needs active `infrastructure_nodes`; empty fleet → silent manual | `orderFulfillment.ts` | **Shipped:** `get-fulfillment-plane` + Nodes tab banner |
| O-03 | P1 | Observability = `/api/status` probes; no metrics/logs/traces product | `app/api/status` | OTel ingest (90-day roadmap) |
| O-04 | P2 | Cold boot 2–5 min health chain is correct but undocumented in UI | AGENTS.md §3.6 | Ops runbook link in admin diagnostics |

### A3. SME (billing, compliance, support)

| ID | Sev | Finding | Evidence | Fix direction |
|----|-----|---------|----------|---------------|
| S-01 | — | GST e-invoice / GSTR export still partial/demo | admin billing, A-02 | **Shipped:** `export-gstr1` from live invoices; empty period ≠ sample rows |
| S-02 | P1 | Support SLA clocks incomplete | `support_tickets` | A-04 first_response_at / resolved_at |
| S-03 | P1 | Credit notes after exceptional refund missing | refund path | A-06 table + PDF stub |
| S-04 | — | Refunds exceptional-admin only (correct policy) | `refund-order` | Keep Founder policy |

### A4. Devil’s advocate (abuse, fraud, race, privilege)

| ID | Sev | Finding | Evidence | Fix direction |
|----|-----|---------|----------|---------------|
| D-01 | — | JWT forge via local decode blocked | `getUser()` + tests | Keep invariant |
| D-02 | — | `user_metadata.role` not trusted | `adminPrivilege.ts` | Keep |
| D-03 | — | Verify+webhook double fulfill raced safely | `claim_order_for_fulfillment` | Keep |
| D-04 | P0 | Pre-A-01: any `admin_users` row ≈ full admin API | `app/api/admin/route.ts` | **Shipped:** action permission matrix |
| D-05 | — | Scoped roles require `app_metadata` mirror for middleware | `middleware.ts` | **Shipped:** `set-admin-role` / `revoke-admin` + admin-setup mirror via GoTrue |
| D-06 | P1 | Webhook replay: HMAC ok; need idempotent event log depth | razorpay webhook | Persist event ids |

### A5. God / chaos (worst-case)

| ID | Sev | Finding | Evidence | Fix direction |
|----|-----|---------|----------|---------------|
| G-01 | P0 | Total DB outage: checkout/fulfill fail closed (good); customer messaging generic | API error helpers | Keep no internal hostname leaks |
| G-02 | P1 | Double charge: Razorpay + claim idempotent; refund path exceptional | verify + webhook | Document runbook |
| G-03 | — | Forge JWT / alg=none documented in tests as non-authorizing | `tests/security/auth-guards.test.ts` | Keep |
| G-04 | P1 | Loss of sole master admin locks control plane | admin-setup | Break-glass ADMIN_SECRET + documented recovery |
| G-05 | P2 | Cert expiry / gateway down → auth.getUser fails → lockout | middleware | Edge health + status page |

### A6. Hyperscaler bar (AWS / GCP / CF maturity)

| ID | Sev | Finding | Evidence | Fix direction |
|----|-----|---------|----------|---------------|
| H-01 | — | Usage writers missing historically | `usage_records` readers only | **Shipped:** writers + meter API + hourly collect + registry rates |
| H-02 | P0 | Fine-grained staff IAM missing | binary admin | **Shipped:** A-01 roles |
| H-03 | P1 | No org/account hierarchy | single user tenant | Agency orgs 61–90d |
| H-04 | P1 | No Cost Explorer / budgets | — | After meter writers stabilize |
| H-05 | P2 | Marketplace / private offers | — | Explicit later |
| H-06 | — | Dual-control Action Gateway exceeds many MSPs | action-gateway | Keep differentiator |

---

## B. Competitive service catalog matrix (summary)

Full rows: `lib/orchestration/competitive-matrix.ts` (also exposed via `/api/platform/catalog` → `plane.competitive`).

| Family | VaultHost | Notes |
|--------|-----------|-------|
| Compute VPS/VM | **have** | Plans + manual/auto adapters |
| Shared hosting | **have** | Plans + Hestia/CyberPanel path |
| Domains/DNS | **building** | DNS API; not full registrar |
| CDN/Edge network | **planned** | No Anycast claim |
| WAF/DDoS | **later** | Rate limit ≠ WAF |
| Object storage | **have** | Paid starters |
| Block storage | **building** | Bundled with VPS |
| Managed DB | **have** | Not Aurora-class HA |
| Containers/K8s-lite | **building** | Namespace console |
| Serverless/Workers | **have** | + meter writers |
| Tunnels | **have** | Paid starters |
| Email hosting | **planned** | Mail adapter stub |
| SSL product | **building** | Proxy TLS included |
| Backups product | **building** | Platform pg_dump ≠ SKU |
| Monitoring | **building** | Status probes |
| IAM/RBAC | **building** | Staff RBAC now; org IAM later |
| Marketplace | **later** | — |
| Support retainers | **have** | retainer-* plans |
| AI inference | **have** | Paid SKUs; manual/gateway — no GPU fleet claim |

**Counts (approx):** have ~9 · building ~7 · planned ~2 · later ~2.

**Plan-registry:** no fake live SKUs added this pass.

---

## C. Orchestration layer — shipped this turn

| Piece | Path | Status |
|-------|------|--------|
| Lifecycle state machine | `lib/orchestration/lifecycle.ts` | Shipped |
| Usage meter writers (Workers/Storage/Tunnel) | `lib/orchestration/usageMeter.ts` | Shipped |
| Competitive matrix SSOT | `lib/orchestration/competitive-matrix.ts` | Shipped |
| Plane summary | `lib/orchestration/index.ts` → catalog | Shipped |
| Meter API | `POST /api/platform/meter` | Shipped |
| Workers deploy → meter tick | `app/api/cloud/workers/route.ts` | Shipped |
| Multi-role RBAC (A-01) | `lib/billing/adminPrivilege.ts` + middleware + admin route | Shipped |
| Role CHECK migration | `20261208020000_admin_rbac_roles.sql` | Shipped |

**Still open (roadmap):** renew automation, org IAM, OTel, A-04 SLA clocks, A-06 credit notes, deeper customer 360.

**Shipped this pass (2026-12-08 plane close):** D-05 role sync, S-01 GST export, O-02 mode banner, A-03 collectors + registry rates, `deliver-credentials`, OSS adapter hardening (Proxmox/Hestia/Ptero/CyberPanel).

---

## D. Recommended next 3 sprints

1. **Sprint 1 — Support & refunds truth:** A-04 ticket SLA clocks; A-06 credit notes after exceptional refund; wallet PAYG ledger loop polish.
2. **Sprint 2 — Customer depth:** A-05 customer 360 joins; retainer hour tracking; budgets/alerts from `usage_records`.
3. **Sprint 3 — Scale path:** Org accounts (agency); basic OTel ingest; renew automation.

---

## E. Residual risks

1. Scoped admins without mirrored `app_metadata` cannot pass middleware (by design) — use `set-admin-role` after registry insert.
2. Meter rates are registry-derived overage estimates — not a full hyperscaler rate card / Cost Explorer.
3. Auto provisioning without real healthy nodes remains manual — marketing must not imply live hypervisor fleet.
4. Adapters are production-oriented against configured panels; empty credentials still fail closed (correct).
5. Next.js patch level / middleware CVEs historically flagged in phase0 baseline — track separately from this plane audit.
6. Do not expand claims to “every AWS service.”

---

## Traceability

- RBAC: `lib/billing/adminPrivilege.ts`, `middleware.ts`, `app/api/admin/route.ts`
- Orchestration: `lib/orchestration/**`
- Meter: `app/api/platform/meter/route.ts`, `usage_records`
- Payment SoT (do not regress): `0beadb9` `lib/billing/paymentSettings.ts`
- Tests: `tests/security/admin-rbac.test.ts`, `tests/orchestration/lifecycle-and-meter.test.ts`
