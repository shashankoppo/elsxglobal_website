# Federated Control Plane — STATUS Map

**Date:** 2026-12-16  
**Source:** Master Blueprint v1.0 + Execution Plan v1.2  
**Legend:** `[REAL]` shipped and wired | `[PARTIAL]` exists but incomplete | `[ABSENT]` not in repo | `[HUMAN]` people/contracts | `[PARTNER]` buy/rent | `[LATER]` gated

| Blueprint area | Status | Notes |
|---|---|---|
| Control plane / portal / admin | `[REAL]` | Next.js + Supabase Coolify stack |
| JWT `getUser` + `app_metadata` role | `[REAL]` | AGENTS.md invariant |
| Atomic `claim_order_for_fulfillment` | `[REAL]` | Race-safe claim |
| Plan registry (paise) | `[REAL]` | `lib/platform/plan-registry.ts` |
| Action Gateway tiers + PG persistence | `[PARTIAL]` | Executor was stub; registry landing in this wave |
| MCP server endpoint | `[PARTIAL]` | Tools + PostHog flush; spend caps landing |
| Reseller DB + thin console | `[PARTIAL]` | Dual-track ledger + commercial APIs landing |
| Org IAM (`organizations`) | `[REAL]` | Separate from reseller link until stamped |
| Dual-track commission/credit ledger | `[REAL]` | Append-only ledger + portal/admin GST-TDS |
| Postgres orchestration outbox | `[REAL]` | `orchestration_jobs` + post-claim worker |
| Denormalized `reseller_id` RLS | `[REAL]` | Orders/services + JWT mirror on authorize |
| Universal Connector Registry | `[REAL]` | `/api/platform/connectors` + `/admin/connectors` |
| Reseller portal (full tabs) | `[REAL]` | Overview→docs; keys mint/revoke; catalog; audit |
| Reseller API + MCP tools | `[REAL]` | `/api/v1/reseller` order_create inserts hosting_orders + reseller_id; spend cap after success; MCP tools remain thin |
| Reseller KB articles | `[REAL]` | Three guides under `/vaulthost/kb` |
| Platform SOPs / runbook book | `[REAL]` | `platform_sops` + admin/portal + API/MCP + KB |
| SOP format templates (CSV) | `[REAL]` | `platform_sop_formats` + registry seeds |
| Proxmox / Hestia drivers | `[REAL]` | Via ProvisioningEngine |
| PostHog analytics connector | `[PARTIAL]` | `lib/mcp/analytics.ts` |
| Plausible / VaultAnalytics | `[PARTIAL]` | `lib/saas/plausible.ts` |
| VaultAnalytics (first-party) | `[REAL]` | `analytics_sites` / `analytics_events` + `/api/v1/analytics/*` |
| Mixpanel | `[ABSENT]` | Competitor — not integrated; do not partner |
| RHEL / Ansible fleet | `[LATER]` | Needs customer entitlement `[HUMAN]` — Wave D after admin power |
| VMware / ESXi | `[ABSENT]` | Wave D — tracked only after power ops for the current four |
| ISP RADIUS / NetFlow | `[LATER]` | Partner feed + DPA `[HUMAN]` — Wave D partner path |
| NATS / Temporal / OPA | `[ABSENT]` | ADR-007/008 — deferred |
| Edge Connector / federation | `[ABSENT]` | Phase 3 |
| White-label custom domain | `[ABSENT]` | Phase 2b + MoR `[HUMAN]` |
| ISO 27001 / SOC 2 certified | `[HUMAN]` | Say aligned until auditor |
| Bank payout automation | `[HUMAN]`/`[PARTNER]` | Recorded UTR only |

Do not publish marketing claims that contradict this table.
