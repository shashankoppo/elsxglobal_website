# Catalog desk communication plan

Source of truth: `lib/portal/desk-comms.ts`.  
Every one of the 100 catalog desks has a plan covering fetch, send, subscribe, prefetch, state, and API binding.

## Shared protocol

| Plane | Binding |
|-------|---------|
| Portal session | Cookie session. `supabase.auth.getUser()` on the server. |
| Catalog desks (61) | `GET /api/portal/catalog?kind=<id>`, `POST /api/portal/catalog`, `DELETE /api/portal/catalog?id=` |
| Dedicated product desks | Session APIs under `/api/cloud/*` or `/api/portal/domains` |
| Modular API-key surface | `/api/v1/{dns,storage,workers,tunnel,containers,pages,kv,queues}` plus `/api/v1/domains` and `/api/v1/analytics/*` |
| Enterprise | `GET/POST/DELETE /api/portal/enterprise` after an enterprise-tier plan |
| Live sync | `EventSource /api/sync/stream/?channel=desk.<id>` via `useDeskSync`. Each desk primary channel is `desk.<deskId>`. |
| Prefetch | `prefetchPlan(path)` from `lib/sync/prefetch.ts` |

Leaf pages bind through `CatalogDesk`, `DedicatedDeskLeaf`, `BoundDeskLeaf`, or `EnterpriseDesk`. Overview product consoles keep their existing editors and must reload on the desk channel.

Honesty: catalog rows are inventory until a dedicated backend is attached. Empty stays empty. No isolate fleet, global PoP, or ICANN claim.

## Per-desk plans

The table is generated from `allDeskComms()`. Fetch is the list read. Send lists the write paths. Subscribe starts with the dedicated `desk.<id>` channel. A section or runtime channel may follow as a secondary subscribe. Modular API is the API-key path when one exists.

| Desk | Mode | Fetch | Send | Subscribe | Modular API |
|------|------|-------|------|-----------|-------------|
| overview | account | GET /api/portal/purchases, GET /api/portal/support | none (read) | desk.overview, portal.catalog, billing.order, ops.ticket | — |
| console | account | GET /api/portal/console | none (read) | desk.console, portal.catalog | — |
| services | account | GET /api/portal/purchases, GET /api/cloud/vps | POST /api/cloud/vps, POST /api/portal/server-action | desk.services, cloud.vps, portal.catalog | — |
| domain-list | dedicated | GET /api/portal/domains | POST /api/portal/domains | desk.domain-list, portal.domains | /api/v1/domains |
| dns | dedicated | GET /api/cloud/dns | POST/DELETE /api/cloud/dns | desk.dns, cloud.dns | /api/v1/dns |
| email-routing | account | GET /api/portal/email | POST /api/portal/server-action | desk.email-routing, portal.email | — |
| custom-hostnames | catalog | GET /api/portal/catalog?kind=custom-hostnames | POST/DELETE /api/portal/catalog | desk.custom-hostnames | — |
| recent | account | GET /api/sync/recent | none (read) | desk.recent, portal.catalog | — |
| obs-overview | hub | GET /api/portal/notifications, GET /api/portal/usage/explorer | none (read) | desk.obs-overview, portal.catalog | — |
| logs | catalog | GET /api/portal/catalog?kind=logs | POST/DELETE /api/portal/catalog | desk.logs | — |
| traces | catalog | GET /api/portal/catalog?kind=traces | POST/DELETE /api/portal/catalog | desk.traces | — |
| analytics | account | GET /api/v1/analytics/sites, GET /api/v1/analytics/query | POST/DELETE /api/v1/analytics/sites | desk.analytics, portal.catalog | /api/v1/analytics/sites |
| alerts | account | GET /api/portal/notifications | PATCH /api/portal/notifications | desk.alerts, portal.catalog, ops.ticket | — |
| dashboards | catalog | GET /api/portal/catalog?kind=dashboards | POST/DELETE /api/portal/catalog | desk.dashboards | — |
| usage | account | GET /api/portal/usage/explorer | none (read) | desk.usage, portal.catalog | — |
| workers | dedicated | GET /api/cloud/workers | POST/DELETE /api/cloud/workers | desk.workers, cloud.workers, runtime.workers | /api/v1/workers |
| pages | dedicated | GET /api/cloud/pages | POST/DELETE /api/cloud/pages | desk.pages, cloud.pages, runtime.pages | /api/v1/pages |
| durable-objects | catalog | GET /api/portal/catalog?kind=durable-objects | POST/DELETE /api/portal/catalog | desk.durable-objects | — |
| queues | dedicated | GET /api/cloud/queues | POST/DELETE /api/cloud/queues | desk.queues, cloud.queues | /api/v1/queues |
| workflows | catalog | GET /api/portal/catalog?kind=workflows | POST/DELETE /api/portal/catalog | desk.workflows | — |
| containers | dedicated | GET /api/cloud/containers | POST/DELETE /api/cloud/containers | desk.containers, cloud.containers | /api/v1/containers |
| browser-run | catalog | GET /api/portal/catalog?kind=browser-run | POST/DELETE /api/portal/catalog | desk.browser-run | — |
| email-service | account | GET /api/portal/email | POST /api/portal/server-action | desk.email-service, portal.email | — |
| sandboxes | catalog | GET /api/portal/catalog?kind=sandboxes | POST/DELETE /api/portal/catalog | desk.sandboxes | — |
| ai-gateway | dedicated | GET /api/cloud/ai-gateway | POST/DELETE /api/cloud/ai-gateway | desk.ai-gateway, cloud.ai | /api/v1/ai/chat/completions |
| workers-ai | catalog | GET /api/portal/catalog?kind=workers-ai | POST/DELETE /api/portal/catalog | desk.workers-ai | — |
| ai-search | catalog | GET /api/portal/catalog?kind=ai-search | POST/DELETE /api/portal/catalog | desk.ai-search | — |
| vectorize | catalog | GET /api/portal/catalog?kind=vectorize | POST/DELETE /api/portal/catalog | desk.vectorize | — |
| agents | catalog | GET /api/portal/catalog?kind=agents | POST/DELETE /api/portal/catalog | desk.agents | — |
| object-storage | dedicated | GET /api/cloud/storage | POST/DELETE /api/cloud/storage | desk.object-storage, cloud.storage, runtime.storage | /api/v1/storage |
| kv | dedicated | GET /api/cloud/kv | POST/DELETE /api/cloud/kv | desk.kv, cloud.kv | /api/v1/kv |
| secrets | catalog | GET /api/portal/catalog?kind=secrets | POST/DELETE /api/portal/catalog | desk.secrets | — |
| pipelines | catalog | GET /api/portal/catalog?kind=pipelines | POST/DELETE /api/portal/catalog | desk.pipelines | — |
| artifacts | catalog | GET /api/portal/catalog?kind=artifacts | POST/DELETE /api/portal/catalog | desk.artifacts | — |
| managed-sql | dedicated | GET /api/cloud/managed-db | POST/DELETE /api/cloud/managed-db | desk.managed-sql, cloud.database | — |
| d1 | catalog | GET /api/portal/catalog?kind=d1 | POST/DELETE /api/portal/catalog | desk.d1 | — |
| hyperdrive | catalog | GET /api/portal/catalog?kind=hyperdrive | POST/DELETE /api/portal/catalog | desk.hyperdrive | — |
| images | catalog | GET /api/portal/catalog?kind=images | POST/DELETE /api/portal/catalog | desk.images | — |
| stream | catalog | GET /api/portal/catalog?kind=stream | POST/DELETE /api/portal/catalog | desk.stream | — |
| zt-overview | account | GET /api/portal/zero-trust | POST /api/portal/zero-trust | desk.zt-overview, portal.zero_trust | — |
| access | account | GET /api/portal/zero-trust | POST /api/portal/zero-trust | desk.access, portal.zero_trust | — |
| gateway | catalog | GET /api/portal/catalog?kind=gateway | POST/DELETE /api/portal/catalog | desk.gateway | — |
| tunnels | dedicated | GET /api/cloud/tunnel | POST/DELETE /api/cloud/tunnel | desk.tunnels, cloud.tunnels, runtime.tunnels | /api/v1/tunnel |
| dex | catalog | GET /api/portal/catalog?kind=dex | POST/DELETE /api/portal/catalog | desk.dex | — |
| casb | catalog | GET /api/portal/catalog?kind=casb | POST/DELETE /api/portal/catalog | desk.casb | — |
| dlp | catalog | GET /api/portal/catalog?kind=dlp | POST/DELETE /api/portal/catalog | desk.dlp | — |
| browser-isolation | catalog | GET /api/portal/catalog?kind=browser-isolation | POST/DELETE /api/portal/catalog | desk.browser-isolation | — |
| connectors | dedicated | GET /api/cloud/tunnel | POST/DELETE /api/cloud/tunnel | desk.connectors, cloud.tunnels | /api/v1/tunnel |
| load-balancing | catalog | GET /api/portal/catalog?kind=load-balancing | POST/DELETE /api/portal/catalog | desk.load-balancing | — |
| spectrum | catalog | GET /api/portal/catalog?kind=spectrum | POST/DELETE /api/portal/catalog | desk.spectrum | — |
| wan | catalog | GET /api/portal/catalog?kind=wan | POST/DELETE /api/portal/catalog | desk.wan | — |
| network-routes | catalog | GET /api/portal/catalog?kind=network-routes | POST/DELETE /api/portal/catalog | desk.network-routes | — |
| waf | dedicated | GET /api/cloud/waf | POST/DELETE /api/cloud/waf | desk.waf, cloud.waf | — |
| ddos | catalog | GET /api/portal/catalog?kind=ddos | POST/DELETE /api/portal/catalog | desk.ddos | — |
| bots | catalog | GET /api/portal/catalog?kind=bots | POST/DELETE /api/portal/catalog | desk.bots | — |
| turnstile | catalog | GET /api/portal/catalog?kind=turnstile | POST/DELETE /api/portal/catalog | desk.turnstile | — |
| ssl | catalog | GET /api/portal/catalog?kind=ssl | POST/DELETE /api/portal/catalog | desk.ssl | — |
| page-shield | catalog | GET /api/portal/catalog?kind=page-shield | POST/DELETE /api/portal/catalog | desk.page-shield | — |
| api-shield | catalog | GET /api/portal/catalog?kind=api-shield | POST/DELETE /api/portal/catalog | desk.api-shield | — |
| rate-limiting | catalog | GET /api/portal/catalog?kind=rate-limiting | POST/DELETE /api/portal/catalog | desk.rate-limiting | — |
| security-center | catalog | GET /api/portal/catalog?kind=security-center | POST/DELETE /api/portal/catalog | desk.security-center | — |
| abuse-reports | catalog | GET /api/portal/catalog?kind=abuse-reports | POST/DELETE /api/portal/catalog | desk.abuse-reports | — |
| abuse-submit | catalog | GET /api/portal/catalog?kind=abuse-submit | POST/DELETE /api/portal/catalog | desk.abuse-submit | — |
| abuse-mitigations | catalog | GET /api/portal/catalog?kind=abuse-mitigations | POST/DELETE /api/portal/catalog | desk.abuse-mitigations | — |
| abuse-notifications | catalog | GET /api/portal/catalog?kind=abuse-notifications | POST/DELETE /api/portal/catalog | desk.abuse-notifications | — |
| monetization-gateway | catalog | GET /api/portal/catalog?kind=monetization-gateway | POST/DELETE /api/portal/catalog | desk.monetization-gateway | — |
| monetization-policies | catalog | GET /api/portal/catalog?kind=monetization-policies | POST/DELETE /api/portal/catalog | desk.monetization-policies | — |
| monetization-settlements | catalog | GET /api/portal/catalog?kind=monetization-settlements | POST/DELETE /api/portal/catalog | desk.monetization-settlements | — |
| monetization-access | catalog | GET /api/portal/catalog?kind=monetization-access | POST/DELETE /api/portal/catalog | desk.monetization-access | — |
| threat-events | catalog | GET /api/portal/catalog?kind=threat-events | POST/DELETE /api/portal/catalog | desk.threat-events | — |
| threat-indicators | catalog | GET /api/portal/catalog?kind=threat-indicators | POST/DELETE /api/portal/catalog | desk.threat-indicators | — |
| threat-reports | catalog | GET /api/portal/catalog?kind=threat-reports | POST/DELETE /api/portal/catalog | desk.threat-reports | — |
| threat-requirements | catalog | GET /api/portal/catalog?kind=threat-requirements | POST/DELETE /api/portal/catalog | desk.threat-requirements | — |
| cache | dedicated | GET /api/cloud/cdn | POST/DELETE /api/cloud/cdn | desk.cache, cloud.cdn, runtime.cdn | — |
| speed | catalog | GET /api/portal/catalog?kind=speed | POST/DELETE /api/portal/catalog | desk.speed | — |
| cache-rules | catalog | GET /api/portal/catalog?kind=cache-rules | POST/DELETE /api/portal/catalog | desk.cache-rules | — |
| waiting-room | catalog | GET /api/portal/catalog?kind=waiting-room | POST/DELETE /api/portal/catalog | desk.waiting-room | — |
| argo | catalog | GET /api/portal/catalog?kind=argo | POST/DELETE /api/portal/catalog | desk.argo | — |
| snippets | catalog | GET /api/portal/catalog?kind=snippets | POST/DELETE /api/portal/catalog | desk.snippets | — |
| lists | catalog | GET /api/portal/catalog?kind=lists | POST/DELETE /api/portal/catalog | desk.lists | — |
| ip-lists | catalog | GET /api/portal/catalog?kind=ip-lists | POST/DELETE /api/portal/catalog | desk.ip-lists | — |
| shared-rules | catalog | GET /api/portal/catalog?kind=shared-rules | POST/DELETE /api/portal/catalog | desk.shared-rules | — |
| templates | catalog | GET /api/portal/catalog?kind=templates | POST/DELETE /api/portal/catalog | desk.templates | — |
| integration-apps | account | GET /api/marketplace/installs | POST /api/marketplace/installs | desk.integration-apps, portal.catalog | — |
| oss-stack | account | GET /api/opensource/catalog | none (read) | desk.oss-stack, portal.catalog | — |
| webhooks | catalog | GET /api/portal/catalog?kind=webhooks | POST/DELETE /api/portal/catalog | desk.webhooks | — |
| log-export | catalog | GET /api/portal/catalog?kind=log-export | POST/DELETE /api/portal/catalog | desk.log-export | — |
| profile | account | GET /api/portal/profile, GET /api/portal/api-keys | PUT /api/portal/profile | desk.profile, res.users | — |
| members | account | GET /api/portal/organizations | POST /api/portal/organizations | desk.members, res.users | — |
| api-tokens | account | GET /api/portal/api-keys | POST/DELETE /api/portal/api-keys | desk.api-tokens, res.users | — |
| audit-log | catalog | GET /api/portal/catalog?kind=audit-log | POST/DELETE /api/portal/catalog | desk.audit-log | — |
| preferences | catalog | GET /api/portal/catalog?kind=preferences | POST/DELETE /api/portal/catalog | desk.preferences | — |
| access-settings | account | GET /api/iam/whoami | none (read) | desk.access-settings, res.users | — |
| ent-zt | enterprise | GET /api/portal/enterprise?kind=zt | POST/DELETE /api/portal/enterprise | desk.ent-zt, portal.catalog, ops.ticket | — |
| ent-rules | enterprise | GET /api/portal/enterprise?kind=rules | POST/DELETE /api/portal/enterprise | desk.ent-rules, portal.catalog, ops.ticket | — |
| ent-network | enterprise | GET /api/portal/enterprise?kind=network | POST/DELETE /api/portal/enterprise | desk.ent-network, portal.catalog, ops.ticket | — |
| ent-sla | enterprise | GET /api/portal/enterprise?kind=sla | none (ticket read) | desk.ent-sla, portal.catalog, ops.ticket | — |
| ent-audit | enterprise | GET /api/portal/enterprise?kind=audit | POST export | desk.ent-audit, portal.catalog, ops.ticket | — |
| ent-support | enterprise | GET /api/portal/enterprise?kind=support | POST priority | desk.ent-support, portal.catalog, ops.ticket | — |
| ent-config | enterprise | GET /api/portal/enterprise?kind=config | POST/DELETE /api/portal/enterprise | desk.ent-config, portal.catalog, ops.ticket | — |

## State

- Catalog and bound leaves keep rows in React state and reload when `useDeskSync` receives a matching channel event.
- Dedicated overview consoles keep product editors. Leaf routes use `DedicatedDeskLeaf`.
- Unique account leaves use `BoundDeskLeaf` against the plan list URL.
- Enterprise leaves use `EnterpriseDesk`.
- `channelForPath` resolves a desk from catalog hrefs and `/portal/desk/<id>`, then returns `desk.<id>`.

## What this plan does not claim

A catalog desk is not a dedicated product backend. `/api/v1` is the API-key proxy for the eight cloud resources listed above. Session portal pages keep using `/api/cloud/*` and `/api/portal/*`.
