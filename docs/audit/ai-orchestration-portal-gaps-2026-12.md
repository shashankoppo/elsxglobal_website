# AI layer · Orchestration layer · Admin/Portal gaps

**Date:** 2026-12-20  
**Status:** Honest ops map (not a marketing matrix)  
**Related:** ADR-007, `lib/orchestration/*`, `lib/ai/*`, `AGENTS.md` fulfillment plane

---

## 1. AI layer — what it is

**Maturity:** paid **beta control plane** in front of an optional LiteLLM sidecar. Not a live multi-provider inference product with per-customer keys and meters.

### How the flow is supposed to work

```
Ops: run LiteLLM sidecar → set litellm_base_url + master_key in Admin → Provisioning
Customer: buy ai-gateway-starter|pro (plan-registry, category ai_services)
         → Razorpay → claim → hosting_services row (does NOT mint LiteLLM key)
         → Portal → Cloud → VaultAI Gateway → POST /api/cloud/ai-gateway
API: getUser() → entitlement (ai_services) → Action Gateway → LiteLLM /chat/completions
Admin: health probe, cloud_ai_providers list, deliver hosting credentials
```

### How to use / manage (today)

| Who | What to do |
|-----|------------|
| Ops | `docker compose -f deploy/docker-compose.ai-gateway.yml up -d` (not in root Coolify compose). Put provider keys in that env. Admin → Settings → Provisioning: `LITELLM_BASE_URL` / master key (or env). |
| Customer | Buy Starter/Pro → `/portal/cloud/ai` playground. Expect **202 require_confirmation** today (see gaps), or **503** if proxy unset. |
| Admin | `/admin/ai-governance` = `cloud_ai_providers` rows. `/admin/settings-provisioning` for LiteLLM URL/key. Health via admin LiteLLM `/health`. |
| Billing | Prices only in `lib/platform/plan-registry.ts` → `node tools/sync-plans.mjs --write`. Ignore drifted `lib/data/cloud-pricing.ts` until synced. |

### Key paths

| Role | Path |
|------|------|
| API | `app/api/cloud/ai-gateway/route.ts` |
| Client | `lib/ai/litellm.ts`, `lib/ai/router.ts` |
| Portal | `app/(portal)/portal/cloud/ai/page.tsx` |
| Admin | `app/admin/ai-governance/page.tsx`, provisioning settings tab |
| Sidecar | `deploy/docker-compose.ai-gateway.yml`, `deploy/litellm_config.yaml` |
| Plans | `ai-gateway-starter` / `ai-gateway-pro` (free SKU retired) |

### What is real vs broken

**Real:** LiteLLM HTTP client; paid entitlement gate; checkout/fulfill creates service; GET status can show `operational` when proxy is up; SDK `AiModule.chat` exists.

**Broken / dishonest:**

1. Chat verbs hit Action Gateway → `require_confirmation` (202). No registered `ai_gateway:*` handler → even confirmed intents **501**. LiteLLM branch effectively unreachable.
2. Portal Providers / Routes / Cache / spend numbers are **hardcoded demos** (e.g. 48.2% hit rate). Overview dashes are more honest than those tabs.
3. Marketing `AIGatewayTester` is a client simulator — never calls the API.
4. `ai_tokens` meter type exists; chat route **never** `recordUsage`; hourly collectors do storage+tunnels only.
5. No per-customer virtual keys; one master key for all.
6. AI orders are generic `hosting_services` — auto-fulfill would try Hestia/Proxmox, not LiteLLM key issue.
7. Public `ai.elsxglobal.com/v1` copy is not a mounted OpenAI-compatible surface on the Next app.

---

## 2. Orchestration layer — what it is

**Maturity:** **payment claim + manual fulfillment = production-shaped**. Auto = real adapters behind `FULFILLMENT_MODE=auto` + ≥1 healthy node. Lifecycle SM is a library contract, not a persisted Temporal workflow (ADR-007: in-process + Postgres outbox for reseller post-claim only).

### How the flow works after payment

```
Browser verify ─┐
                ├─→ claim_order_for_fulfillment (atomic) ─→ winner only
Razorpay webhook┘
        │
        ├─ stamp reseller_id, enqueue order.post_claim (commission / order.paid)
        ├─ coupon / wallet / referral commit (after claim only)
        ├─ insert hosting_services (pending_provisioning)
        ├─ invoice + mail + notification
        └─ if FULFILLMENT_MODE=auto AND infrastructure_nodes healthy:
             fire-and-forget ProvisioningEngine.provisionService
           else:
             manual → staff deliver-credentials / create-manual-service
```

**Mode decision:** unset/`manual` → always manual. `auto` still manual if zero nodes. Admin Nodes banner: `get-fulfillment-plane` shows configured vs effective.

**Adapters (real HTTP):** Proxmox, HestiaCP, Pterodactyl, CyberPanel under `lib/provisioning/`. Credentials from `provisioning_settings`, not from the node row that unlocked auto. Node registry is honesty gate + connector health, **not** a scheduler.

### How to use / manage

| Goal | Action |
|------|--------|
| Day-1 safe | Leave `FULFILLMENT_MODE` unset/manual. Pay → portal waits → Admin → Orders → deliver credentials. |
| Arm auto | `FULFILLMENT_MODE=auto` + ≥1 `infrastructure_nodes` active + fill panel secrets in provisioning settings. Confirm Nodes banner. |
| Power ops | Admin → Hosting power / Service power → start/restart/suspend/snapshot/terminate via same engine. |
| Meters | Cron `scripts/meter-collect.mjs` → storage + tunnels. Workers/AI need explicit `POST /api/platform/meter`. Close with admin `invoice-unbilled-usage` (no Razorpay auto-charge). |
| Stuck jobs | `orchestration_jobs` outbox — `/admin/orchestration` process/inspect. |

### Key paths

| Role | Path |
|------|------|
| Entry | `lib/billing/orderFulfillment.ts` |
| Barrel | `lib/orchestration/index.ts` |
| Engine | `lib/provisioning/ProvisioningEngine.ts` |
| Meters | `usageMeter.ts`, `meterRates.ts`, `meterCollectors.ts` |
| Outbox | `lib/modules/orchestration/outbox.ts` (reseller `order.post_claim` only) |
| Admin | Nodes tab + `get-fulfillment-plane`, `/admin/hosting-power`, `/admin/orders` |

### Gaps

- Lifecycle state names ≠ DB statuses.
- Auto node check ≠ credential source (two tables).
- Non-VM SKUs (AI, storage, DNS…) still become hosting_services; auto may wrong-panel.
- Background provision: HTTP returns before adapter finishes.
- No orchestration job queue UI; coupon/credit after claim not same atomicity as claim RPC.

---

## 3. Missing admin & portal surfaces (deep)

### P0 — honesty / safety

| Gap | Suggested fix |
|-----|----------------|
| Portal AI fabricated providers/cache/spend | Strip demos; bind to GET `/api/cloud/ai-gateway` or empty honest state |
| AI chat unreachable (AG gate + no handler) | Register Tier-appropriate executor **or** bypass AG for entitled chat with audit |
| Sidebar ignores `/admin/apps` toggles | Drive `layout-client` from `GET /api/portal/apps` |
| Support “SLA” marketing cards / no customer SLA clock | Link KB; show same breach clock as admin on `/portal/support/[id]` |

### P1 — operator & customer completeness

| Gap | Suggested route / action |
|-----|---------------------------|
| Meter collect + invoice unbilled — API only | `/admin/billing?tab=usage` buttons |
| No orchestration job queue | `/admin/orchestration` on `orchestration_jobs` |
| ~~Staff role UI (`set-admin-role` / revoke)~~ | `/admin/staff` |
| ~~Credit notes — 360 only~~ | `/admin/credit-notes` + `/portal/credit-notes` |
| ~~Retainers — API exists, no buyer UI~~ | `/portal/retainers` |
| ~~Support macro editor~~ | `/admin/macros` |
| ~~CDN / WAF / onion — portal only~~ | `/admin/cdn`, `/admin/waf`, `/admin/onion` inventories |
| ~~Brand kit — no staff review~~ | `/admin/brand` read-only |
| Analytics orphaned from sidebar | Add `/portal/analytics` to cloud nav |
| DNS nav says “Anycast”; proxy toggle local-only | Rename; persist or remove toggle |
| AI admin not LiteLLM ops | `/admin/ai-gateway` health, keys, spend (not just provider rows) |

### P2 — later / polish

| Gap | Note |
|-----|------|
| ~~Marketplace listing editor / review~~ | Shipped — `/admin/marketplace` review/publish + private offers; ISV payouts still later |
| ~~Notification bell always “unread”~~ | Shipped — badge only when `notifications.read = false` |
| ~~Orders CSV / sync-services / renewal payment-link buttons~~ | Shipped — `OpsToolsBar` on overview + orders |
| Custom domain MoR | Legal track — do not fake UI |
| Wave D connectors (VMware, RHEL, …) | Stay on `/admin/connectors` until status ≠ `later` |

### Existing strength (do not rebuild)

- Admin ~52-item nav (`lib/admin/nav.ts`) covering orders, power, nodes, connectors, SOPs, dual-control, partners, marketplace seeds, retainers, quotes.
- Portal modules enable/disable + brand chrome (Wave 2) are real and honest.
- Claim RPC + manual fulfill + dual-path Razorpay are the money spine.

---

## 4. Recommended build order (next)

1. ~~**AI honesty + executor**~~ — shipped `6b6a2c9`
2. ~~**Portal nav ↔ apps registry**~~ — shipped `6b6a2c9`
3. ~~**Admin usage + orchestration desks**~~ — `/admin/usage`, `/admin/orchestration`
4. ~~**Support / retainers / credit notes**~~ — portal SLA + `/portal/retainers` + `/portal/credit-notes`
5. ~~**Edge admin inventories**~~ — `/admin/cdn`, `/admin/waf`, `/admin/onion`

### Still open (P1 leftovers / P2)

- ~~Staff roster UI~~ — `/admin/staff`
- ~~Admin credit-notes list desk~~ — `/admin/credit-notes`
- ~~Support macro editor~~ — `/admin/macros`
- ~~Brand kit staff review~~ — `/admin/brand` (read-only; no MoR)
- ~~Marketplace listing editor / review~~ — `/admin/marketplace`
- ~~Notification bell unread badge~~ — portal layout from `notifications.read`
- ~~Ops CSV / sync / renewal links~~ — `OpsToolsBar`
- Custom domain MoR — legal track only
- ISV marketplace payouts — when publishers real

### Perfection pass (2026-12-20) — money + honesty

| Fix | Where |
|-----|--------|
| Bank/UPI Approve → `update-transaction` + fulfill | Admin Transactions |
| Orders fulfillment-plane banner; hide Auto when manual | `/admin/orders` |
| No invented billing emails/MRR/renewal ₹999 / +483 GST seq | `/admin/billing` |
| GST period = rolling 12 months incl. current | Tax tab |
| Honest provisioning tracker (no fake deploy timer) | Portal dashboard |
| Workers/Pages invented metrics → "Not metered" | Portal cloud |
| DNS Anycast / orange-cloud proxy removed; create via `/api/cloud/dns` | Portal DNS |
| Storage Anycast / fake R2 endpoint copy stripped | Portal storage |
| Refund `markOnly` + credit-note toast | Orders refund modal |
| Marketplace checkout failure → real link | Portal modules |

### Next pass (2026-12-20)

| Fix | Where |
|-----|--------|
| Org roster + role change + remove (owner-gated) | `/portal/organization` |
| Partner settings program selector (reseller/infra/delivery) | `/portal/partners/settings` |
| Catalog via `list-plans` / `list-addons` + save toggles | Admin layout |
| Unpaid order **Pay now** (Razorpay) + create-order ownership | CustomerLedger |
| Bulk update/delete orders | `/admin/orders` |
| Deal room create/close | `/admin/deal-rooms` |
| Security desk reads `firewallRules` | `/admin/security` |
| LiteLLM probe + model list | `/admin/ai-governance` |
