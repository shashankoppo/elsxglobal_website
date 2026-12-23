# RUNBOOK-001: Incident Response

Stack: Coolify + Docker Compose on a single host (see `OPERATIONS.md`, `AGENTS.md`). Not Kubernetes / not Cloudflare-managed edge.

## Severity Levels

- **P0:** Site or payment path down (`/api/health` failing, Postgres/auth/rest/api-gw unhealthy, checkout broken).
- **P1:** Partial outage (provisioning stuck, SMTP down, Action Gateway queue blocked, node probe failures).
- **P2:** Degradation (slow SSR, meter/cron lag, single product inventory empty incorrectly).
- **P3:** Cosmetic / single-customer tickets.

## Escalation

1. On-call operator with Coolify access
2. Founder / master admin (`app_metadata.role = admin`)
3. External infra partner only if host/network is the fault

## Live dashboards (this product)

| Surface | URL path |
|---|---|
| App health | `GET /api/health` |
| Public status | `/vaulthost/status` · `GET /api/status` (`/status` redirects) |
| Admin overview | `/admin/overview/` |
| Action Gateway approvals | `/admin/approval-queue/` |
| Action Gateway audit | `/admin/actions/` |
| Nodes / fulfillment | `/admin/settings-nodes/` |
| Connector health | `/admin/connectors/` |

## Common incidents

### Compose / API gateway unhealthy

1. Coolify → stack status; confirm `supabase-db` → `auth`/`rest` → `api-gw` → `app` health order.
2. `docker compose ps` / Coolify logs for `elsxglobal-app`, `supabase-gateway`.
3. Do **not** invent CDN/K8s steps — this is a single-host Compose deploy.
4. If recent image: roll back Coolify deployment; re-run `npm run smoke-test -- https://www.elsxglobal.com` after recovery.

### Payments / fulfillment stuck

1. Check Razorpay dashboard + `/admin/orders/` pending/provisioning.
2. Confirm atomic claim (`claim_order_for_fulfillment`) — dual verify/webhook is normal.
3. Manual path: deliver credentials / create-manual-service from admin Services.
4. Fulfillment mode: `/admin/settings-nodes/` + `get-fulfillment-plane` (manual vs auto).

### Auth / SMTP

1. SMTP must be set on **both** auth service and app (Coolify).
2. `ENABLE_EMAIL_AUTOCONFIRM=false` in production.
3. Admin Email & API settings + Email Log for attempted sends.

### Suspected credential leak

1. Rotate affected secrets in Coolify (`POSTGRES_PASSWORD` with DB-first rotation order — AGENTS.md).
2. Revoke reseller/API keys from portal/admin.
3. Review `/admin/actions/` and `/admin/activity/`.

## Post-mortem (P0/P1 within 48h)

- Date/time, duration, customer impact
- Detection signal (`/api/health`, Coolify alert, customer ticket)
- Root cause (compose, secret, code, upstream Razorpay)
- Fix + follow-up (cron, runbook, test)
