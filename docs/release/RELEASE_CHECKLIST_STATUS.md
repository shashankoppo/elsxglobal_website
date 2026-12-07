# Release Checklist Status — ELSxGlobal + VaultHost

**Generated:** 2026-12-07  
**Bar:** Production launch readiness (API-first + MCP orchestration)

## Checklist Results

| Gate | Status | Evidence |
|------|--------|----------|
| `npm run typecheck` | PASS | 0 errors |
| `npm run test` | PASS | Vitest green (incl. orchestration catalog) |
| `node tools/contact-guard.mjs` | PASS | 0 violations |
| `node tools/claim-lint.mjs` | PASS (baseline) | Legacy findings baselined via `tools/.claim-lint-baseline.json`; **no new** violations allowed |
| `node tools/route-audit.mjs` | PASS | 0 missing metadata; 0 client-only without wrapper; 0 dynamic without staticParams |
| Unit tests | PASS | Security + orchestration suites |
| Lighthouse ≥ 95 | DEFERRED | Run on prod after Coolify secrets + rebuild |
| axe 0 serious/critical | DEFERRED | Run `@axe-core/cli` against prod after smoke-test |
| Live status probes (B-10) | PASS | `/api/status` + status page |
| Portal TOTP | PASS | GoTrue MFA enroll/verify/unenroll on profile |
| KB static params | PASS | `generateStaticParams` from `KB_ARTICLES` |
| Secrets in diff / gitleaks | MANUAL | Do not commit `.env`; run gitleaks in CI before merge |
| DB migration expand/contract | PASS | Latest migrations use `IF NOT EXISTS` / additive columns |
| Health endpoint after deploy | OPS | `GET /api/health` → 200 when auth+DB connected |
| Rollback plan documented | PASS | `OPERATIONS.md` + `docs/runbooks/RUNBOOK-002-deployment.md` |

## Orchestration / API-first (completed this release)

| Surface | Path | Notes |
|---------|------|-------|
| MCP JSON-RPC | `POST /api/action-gateway/mcp` | `initialize`, `ping`, `tools/list`, `tools/call`; session or `x-admin-secret`; tenant from `app_metadata` |
| Intent plane | `POST /api/action-gateway/intent` | Authenticated tenants; approvals remain admin-only |
| Catalog | `GET /api/platform/catalog` | Syncs MCP tools ↔ HTTP capabilities; 409 on drift |
| OpenAPI | `GET /api/openapi` | Includes catalog + MCP method enums |
| Middleware | `/api/platform/*`, gateway | Approvals mutations admin-gated; MCP/intent tenant-usable |

## Coolify deploy gate (blocking go-live)

See `docs/runbooks/RUNBOOK-002-deployment.md`:

1. Matching `JWT_SECRET` + anon + service-role keys  
2. `ADMIN_SECRET` ≥ 32 chars  
3. Razorpay trio  
4. `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SITE_URL` = public HTTPS (rebuild required)  
5. SMTP for GoTrue + order email  
6. `npm run validate-prod` then `npm run smoke-test -- https://www.elsxglobal.com`

## Explicitly post-launch / ops-only

- Full claim remediation (legacy baseline debt — home/SEO hotspots cleaned)  
- Lighthouse + axe on prod (after Coolify go-live)  
- Auto-provisioning hypervisor nodes (`FULFILLMENT_MODE=auto`)  
- Push 3 local commits + Coolify secrets/rebuild  
