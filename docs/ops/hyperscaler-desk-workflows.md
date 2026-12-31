# Hyperscaler desk workflows

This document maps AWS, Google Cloud, and Alibaba Cloud console journeys onto ELSxGlobal / VaultHost portal desks.

The portal copies **step order and labels**. It does not copy those providers' fleets, regions, or product claims.

Shared mini-application structure on every desk:

1. List
2. Create
3. Configure
4. Deploy
5. Monitor
6. Manage
7. History
8. Settings
9. Delete

Runtime stays on this deployment. Missing adapters show `ProviderStatusBanner` and keep the in-process fallback usable. Meters publish stored values or `Unavailable`.

## Category journeys

### Compute

| Source | Journey |
|---|---|
| AWS Lambda | Create function → configure runtime and role → deploy code → test invoke → CloudWatch metrics and logs → manage versions → delete |
| Google Cloud Run | Deploy container → configure scaling and ingress → open URL → logs and metrics → revision traffic / rollback → delete |
| Alibaba Function Compute | Create function → configure trigger and logging → invoke → view logs → edit configuration → delete |

**Our desks:** workers, pages, durable-objects, queues, workflows, containers, browser-run, sandboxes, snippets, templates.

**Our flow:** list records → create named resource → configure bindings/triggers/image → deploy or run on the in-process runtime when it exists → read stored metrics/logs or Unavailable → edit/enable/disable → revision history → delete.

Containers: replica counts, CPU, and logs publish only if the orchestrator returns them. Current inventory copy states they are not published.

### AI

| Source | Journey |
|---|---|
| Amazon Bedrock | Open playground → select model → run prompt → read output → monitor usage → manage settings |
| Vertex AI Studio | Select model → configure prompt → submit → read generation → export |
| Alibaba Model Studio | Open playground → set key → invoke → read completion |

**Our desks:** ai-gateway, workers-ai, ai-search, vectorize, agents.

**Our flow:** list → create → configure keys/tools → run only after gateway probe succeeds → stored request rows → history → settings → delete.

### Storage

| Source | Journey |
|---|---|
| Amazon S3 | Create bucket → configure versioning → upload object → monitor → manage versions → empty and delete |
| Google Cloud Storage | Create bucket → upload → lifecycle/versioning → monitor → delete |
| Alibaba OSS | Create bucket → upload object → manage → delete |

**Our desks:** object-storage, kv, secrets, pipelines, artifacts, images, stream.

**Our flow:** list → create store → configure access/TTL/pipeline → put object or key → stored counts → write-only secrets → history → delete.

Public objects answer at `/s/<bucket>/<key>`. This is not marketed as S3-compatible.

### Database

| Source | Journey |
|---|---|
| Amazon RDS | Create instance → configure network and credentials → wait available → connect → monitor → modify → delete |
| Google Cloud SQL | Create instance → create user → connect → monitor → delete |
| Alibaba ApsaraDB RDS | Create instance → configure account → connect → monitor → release |

**Our desks:** managed-sql, d1, hyperdrive.

**Our flow:** list → create request → record host when issued → SELECT only after credentials exist → CPU/replicas Unavailable unless published → settings → history → delete.

### Networking

| Source | Journey |
|---|---|
| AWS ELB | Create target group → health check → create load balancer and listener → monitor healthy hosts → delete |
| Google Cloud Load Balancing | Create health check → backend service → URL map / forwarding rule → monitor |
| Alibaba SLB | Create instance → add listener → configure health check → monitor |

**Our desks:** tunnels, connectors, load-balancing, spectrum, wan, network-routes, ent-network.

**Our flow:** list → create → save origin/port/path → health check records probe time → edit routes → history → delete.

Tunnels are FRP / VaultHost connector (`vh-connect`), not Cloudflare Tunnel.

### Security / WAF

| Source | Journey |
|---|---|
| AWS WAF | Create web ACL → add rules → associate resource → monitor allowed/blocked → edit → delete |
| Google Cloud Armor | Create security policy → add rules → attach backend → monitor |
| Alibaba Cloud WAF | Add domain → set origin and certificate → enable protection → monitor |

**Our desks:** waf, ddos, bots, turnstile, ssl, page-shield, api-shield, rate-limiting, security-center, lists, ip-lists, shared-rules, abuse-*, threat-*, ent-rules.

**Our flow:** list → create policy → configure match/action → attach hostname → inspect `/c/` and `/w/` on this deployment → hit counts Unavailable unless stored → history → settings → delete.

edge-waf adapter status is `later`. DDoS is availability policy records, not a scrubbing fleet.

### Delivery / CDN

| Source | Journey |
|---|---|
| Amazon CloudFront | Create distribution → set origin and cache behavior → wait deployed → purge → monitor hit rate and PoPs → delete |
| Google Cloud CDN | Enable CDN on backend → set cache → invalidate → monitor |
| Alibaba Cloud CDN | Add domain → set origin → verify CNAME → refresh cache → monitor |

**Our desks:** cache, speed, cache-rules, waiting-room, argo.

**Our flow:** list → create policy → configure TTL/rules → purge records a timestamp; `/c/<policy>/` caches a public origin here → hit rate, PoP map, and bandwidth stay Unavailable → settings → delete.

edge-cdn adapter status is `later`. Argo is a routing preference record, not anycast.

### Zero Trust

| Source | Journey |
|---|---|
| AWS Verified Access | Create instance → add endpoint → attach policy → publish DNS → monitor access logs → delete |
| Google IAP | Enable IAP → add principals → users authenticate at proxy → audit |
| Alibaba IDaaS | Create instance → add application → configure SSO → authorize accounts |

**Our desks:** zt-overview, access, gateway, dex, casb, dlp, browser-isolation, ent-zt.

**Our flow:** list → create policy → configure match/action → enable → stored hits/sessions or Unavailable → history → settings → delete.

No isolate fleet. No Tor operation.

### Domains / DNS / registrar

| Source | Journey |
|---|---|
| Amazon Route 53 | Register domain → hosted zone → nameservers → records → health checks → lock/privacy → transfer |
| Google Cloud Domains / DNS | Register → choose nameservers → privacy → records |
| Alibaba Domain / DNS | Registrant profile → search and pay → DNS records → lock / transfer key |

**Our desks:** domain-list, dns, custom-hostnames.

**Our flow:** list → register or add → nameservers → records → delegation → lock/privacy/DNS/transfer-code only when that provider API supports the action.

VaultHost is a NameSilo reseller, not ICANN.

| Action | NameSilo | Namecheap | ResellerClub |
|---|---|---|---|
| Sync | yes | yes | yes |
| Lock | yes | yes | yes |
| Privacy | yes | yes | yes |
| Nameservers | yes | yes | yes |
| DNS | yes | yes | yes |
| Transfer / auth code | email code | not offered by this API | domain secret shown once |

### Email

| Source | Journey |
|---|---|
| Amazon SES | Create identity → publish DNS → verify → send test → monitor → delete |
| Google Workspace routing | Add routing rule → conditions and action → save |
| Alibaba DirectMail | Sender domain → DNS → verify → sender address → send |

**Our desks:** email-routing, email-service.

**Our flow:** list mailboxes or sends → create → configure forward/from → send on the existing mail path → read outbox/log → history → delete.

### Observability

| Source | Journey |
|---|---|
| Amazon CloudWatch | Open logs → query → create alarm → monitor → delete |
| Google Cloud Logging | Ingest → Logs Explorer → log-based metric → alert |
| Alibaba SLS | Collect → query → alert rule → notify |

**Our desks:** recent, obs-overview, logs, traces, analytics, alerts, dashboards, webhooks, log-export.

**Our flow:** list datasets → create → save query/alert → reload stored events → live tail Unavailable unless an API returns lines → settings → delete.

### Billing

| Source | Journey |
|---|---|
| AWS Billing | Bills → Cost Explorer → budgets → payment methods → pay |
| Google Cloud Billing | Reports → invoices → payment account |
| Alibaba User Center | Bills → orders → pay → invoices |

**Our desks:** usage, plus portal billing, invoices, quotes, credit notes, retainers, licenses, monetization-*.

**Our flow:** list invoices and usage rows → open invoice → pay with Razorpay or wallet → GST from real records → empty stays empty.

### Account

**Our desks:** overview, console, services, profile, members, api-tokens, audit-log, preferences, access-settings, integration-apps, oss-stack, ent-sla, ent-audit, ent-support, ent-config.

**Our flow:** list → create/invite → configure roles/scopes → use entitled desks → audit history → rotate or revoke.

## Per-desk mapping

| Desk | Source journey | Our desk flow | Adapter / fallback |
|---|---|---|---|
| overview | Account home | Purchases, tickets, desk status | `/api/portal/purchases` |
| console | Account home | Inventory read | Account APIs |
| services | Account home | Purchased services | Hosting services |
| domain-list | Route 53 / Cloud Domains / Alibaba Domain | Register → NS → lock/privacy → DNS → transfer code | NameSilo live; Namecheap/ResellerClub per capability matrix |
| dns | Route 53 / Cloud DNS / Alibaba DNS | Zone → records → health | `/api/cloud/dns`; PowerDNS partial |
| email-routing | SES / Gmail routing / DirectMail | Mailbox → forward → send log | `/api/portal/email` |
| custom-hostnames | CloudFront alternate domain / Cloud Run custom URL | Hostname → origin → certificate note | Catalog store |
| recent | CloudTrail / Audit Logs / ActionTrail | Event list | Desk events |
| obs-overview | CloudWatch / Cloud Monitoring / CloudMonitor | Hub of logs, traces, alerts, usage | Account reads |
| logs | CloudWatch Logs / Cloud Logging / SLS | Dataset → query → stored events | Catalog; live tail Unavailable |
| traces | X-Ray / Cloud Trace | Trace set → stored spans | Catalog |
| analytics | CloudWatch / Analytics | First-party sites and pageviews | PostHog/Plausible partial |
| alerts | CloudWatch Alarms | Rule → channel → last fire | Notifications API |
| dashboards | CloudWatch dashboards | Saved views | Catalog |
| usage | Cost Explorer | Meter rows | `/api/platform/meter` writers |
| workers | Lambda / Cloud Functions / Function Compute | Create → configure → deploy → invoke `/w/<name>/` → logs | In-process workerd fallback |
| pages | Amplify / Cloud Run static / OSS site | Project → deploy → `/p/<name>/` | Coolify when attached |
| durable-objects | DynamoDB / Firestore | Class → object state | Catalog |
| queues | SQS / Pub/Sub / MNS | Create → publish → consume → ack → purge | `/api/cloud/queues` |
| workflows | Step Functions / Workflows | Definition → run instance → logs | Catalog |
| containers | ECS / Cloud Run / ACK | Namespace → workload → Unavailable CPU/logs/replicas | Inventory; orchestrator honesty |
| browser-run | Device Farm style sessions | Session record → logs | Catalog; no browser fleet claim |
| email-service | SES / DirectMail | Identity → send record | Mail path |
| sandboxes | CloudShell / isolated jobs | Runtime record → logs | Catalog |
| ai-gateway | Bedrock / Vertex / Model Studio | Keys → probe → completion | Probe required |
| workers-ai | Bedrock playground | Model → request record | Catalog |
| ai-search | Kendra / Vertex Search | Index → query record | Catalog |
| vectorize | OpenSearch vector / Vertex Vector Search | Index → query record | Catalog |
| agents | Bedrock Agents | Agent → tools → session | Catalog |
| object-storage | S3 / GCS / OSS | Bucket → object → `/s/` | `/api/cloud/storage` |
| kv | DynamoDB / Memorystore | Namespace → key → TTL | `/api/cloud/kv` |
| secrets | Secrets Manager / Secret Manager / KMS | Write-only value → version | Catalog hash |
| pipelines | Kinesis / Pub/Sub / DataHub | Source → sink | Catalog |
| artifacts | CodeArtifact / Artifact Registry | Revision record | Catalog |
| managed-sql | RDS / Cloud SQL / ApsaraDB | Create → host → SELECT | `/api/cloud/managed-db` |
| d1 | Aurora Serverless | Database record → query text | Catalog |
| hyperdrive | RDS Proxy | Origin config | Catalog |
| images | CloudFront image / Cloudinary-style | Bucket → variant record | Catalog |
| stream | IVS / Cloud Video | Asset record | Catalog; playback Unavailable unless runtime exists |
| zt-overview | Verified Access / IAP / IDaaS | Posture of apps and policies | Zero Trust API |
| access | Verified Access / IAP | App → policy → sessions | Access desk |
| gateway | Network Firewall / Cloud Armor L7 | DNS/HTTP/network policy | Catalog + zt-network-desk |
| tunnels | PrivateLink / IAP TCP | Name → connector → route | FRP / vh-connect |
| dex | CloudWatch Synthetics | Target → last test | Catalog |
| casb | Macie / SCC | App findings | Catalog |
| dlp | Macie / Sensitive Data Protection | Profile → matches if stored | Catalog |
| browser-isolation | WorkSpaces Web | Policy record | Catalog; no isolate fleet |
| connectors | PrivateLink endpoint | Check-in → health | Tunnel connectors |
| load-balancing | ELB / Cloud Load Balancing / SLB | Pool → health → route | Catalog + probe |
| spectrum | Global Accelerator / TCP proxy | Port → origin | Catalog |
| wan | Direct Connect / Cloud Interconnect | Site → route | Catalog |
| network-routes | VPC routes | Path → origin | Catalog |
| waf | AWS WAF / Cloud Armor / Alibaba WAF | ACL → rules → associate → monitor | In-process inspect |
| ddos | Shield / Cloud Armor | Availability policy | Catalog |
| bots | Bot Control | Policy | Catalog |
| turnstile | CAPTCHA products | Widget → site key | Catalog generates site key |
| ssl | ACM / Certificate Manager | Hostname → certificate record | Catalog |
| page-shield | Page integrity | Script inventory | Catalog |
| api-shield | API Gateway | Schema / endpoints | Catalog |
| rate-limiting | WAF rate rules | Threshold → action | Catalog |
| security-center | Security Hub / SCC | Findings | Catalog |
| abuse-reports | Trust & Safety consoles | Report list | Catalog |
| abuse-submit | Trust & Safety consoles | Submit report | Catalog POST |
| abuse-mitigations | Trust & Safety consoles | Mitigation record | Catalog |
| abuse-notifications | Trust & Safety consoles | Alert target | Catalog |
| monetization-gateway | Marketplace billing | Paid access record | Catalog |
| monetization-policies | Marketplace billing | Match → amount | Catalog |
| monetization-settlements | Marketplace billing | Settlement rows | Catalog |
| monetization-access | Marketplace billing | Access log | Catalog |
| threat-events | GuardDuty / SCC | Event list | Catalog |
| threat-indicators | GuardDuty / SCC | Indicator list | Catalog |
| threat-reports | GuardDuty / SCC | Report record | Catalog |
| threat-requirements | GuardDuty / SCC | Topic record | Catalog |
| cache | CloudFront / Cloud CDN / Alibaba CDN | Policy → origin → purge | `/api/cloud/cdn`; hit rate and PoP Unavailable |
| speed | CloudFront / CDN optimize | Hostname settings | Catalog |
| cache-rules | CloudFront cache policy | Path → TTL | Catalog |
| waiting-room | Waiting room products | Capacity record | Catalog |
| argo | Global Accelerator preference | Routing preference | Catalog; not anycast |
| snippets | Lambda layers / shared code | Snippet record | Catalog |
| lists | WAF IP sets | List items | Catalog |
| ip-lists | WAF IP sets | Allow/block entries | Catalog |
| shared-rules | WAF rule groups | Ruleset | Catalog |
| templates | SAM / Cloud Run templates | Desk template | Catalog |
| integration-apps | Marketplace | Installed modules | Marketplace API |
| oss-stack | Adapter catalog | Probe status | `/api/opensource/catalog` |
| webhooks | EventBridge | URL → test delivery | Catalog test_webhook |
| log-export | CloudWatch subscription | Destination | Catalog |
| profile | Account settings | Profile / MFA | Profile API |
| members | IAM / RAM | Seats and roles | Organization API |
| api-tokens | IAM access keys | Create once → rotate | API keys |
| audit-log | CloudTrail | Mutation history | Catalog / account events |
| preferences | Console settings | Theme / locale | Catalog |
| access-settings | IAM sign-in | Sessions | Access settings |
| ent-zt | Verified Access enterprise | Enterprise ZT records | Enterprise gate |
| ent-rules | WAF enterprise | Bulk rules | Enterprise gate |
| ent-network | Direct Connect enterprise | Attachments | Enterprise gate |
| ent-sla | Support plans | Ticket clocks | Enterprise gate |
| ent-audit | CloudTrail export | Audit export | Enterprise gate |
| ent-support | Enterprise support | Priority queue | Enterprise gate |
| ent-config | Account config | Enterprise keys | Enterprise gate |

## Honesty rules

- Do not claim AWS, GCP, Alibaba, or Cloudflare fleets.
- Cache hit rate, PoP map, container CPU, replicas, and live log tail stay Unavailable unless a real API returns them.
- Provider-not-connected banners do not block desk usage.
- Registrar buttons stay disabled when `registrarCapabilities` says the provider API does not support the action.
