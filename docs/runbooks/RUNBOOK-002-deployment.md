# RUNBOOK-002: Deployment

## Launch / Coolify Deploy Gate (required before production rebuild)

Set these in Coolify **before** triggering an image build (`NEXT_PUBLIC_*` are bake-at-build):

1. `JWT_SECRET` + matching `NEXT_PUBLIC_SUPABASE_ANON_KEY` + `SUPABASE_SERVICE_ROLE_KEY` (signatures must match — `npm run validate-prod`)
2. `ADMIN_SECRET` — random ≥32 characters (never reuse service-role JWT)
3. Razorpay: `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
4. `NEXT_PUBLIC_SUPABASE_URL=https://www.elsxglobal.com`
5. `NEXT_PUBLIC_SITE_URL=https://www.elsxglobal.com`
6. SMTP for GoTrue (`SMTP_HOST` / `SMTP_USER` / `SMTP_PASS` / …) so auth + order emails work
7. Optional: `FULFILLMENT_MODE=manual` (default) until `infrastructure_nodes` are registered; set `auto` only with live hypervisor nodes

Generate matching secrets locally (do not commit output):

```bash
npm run generate-secrets
# or: node tools/generate-prod-secrets.mjs --json
```

Post-deploy:

```bash
npm run validate-prod
npm run smoke-test -- https://www.elsxglobal.com
```

Day-1 fulfillment: paid orders create `hosting_services` with `pending_provisioning` + `awaiting_credentials`; admin delivers credentials from the admin panel.

## Pre-deployment Checklist
- [ ] All tests passing on `main`.
- [ ] Staging environment verified.
- [ ] Database migrations reviewed (if any).
- [ ] OpenAPI specs updated and reviewed.
- [ ] Coolify deploy gate above completed (`validate-prod` green).

## Deployment Steps (Staging → Production)
1. Trigger the Production deployment workflow in CI/CD.
2. The Action Gateway will intercept the Tier 2 mutation (Deploy).
3. **Action Gateway Tier 2 TOTP Required:** The deployer must provide their TOTP code via the internal CLI or Admin UI to authorize the deployment.
4. CI/CD proceeds with the rollout.

## Health Check Validation
- Monitor the `/api/health` endpoint.
- Verify error rates in the Observability dashboard.
- Check that the API reference matches the newly deployed OpenAPI spec.

## Rollback Procedure
1. Identify the previous stable Git SHA.
2. Revert the commit on `main` or trigger a rollback deployment specifically for that SHA.
3. Provide TOTP authorization for the rollback deployment.
4. Verify system stability.
