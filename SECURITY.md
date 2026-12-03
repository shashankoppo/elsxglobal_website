# Security Policy — ELSxGlobal + VaultHost

## Architecture: Defense in Depth

This platform applies defence-in-depth: multiple independent security layers, so a failure in one does not compromise the system.

```
Layer 1 — Network edge:        Coolify Traefik (TLS termination, no raw port exposure)
Layer 2 — Gateway:             Nginx rate-limiting (30 req/min auth, 300 req/min API)
Layer 3 — Authentication:      GoTrue JWT (HMAC-SHA256, verified on every request)
Layer 4 — Authorisation:       Middleware (server-side route guards per role)
Layer 5 — Data access:         Row Level Security (enforced inside PostgreSQL)
Layer 6 — Secrets:             All from env vars. No secrets in source code.
Layer 7 — Cryptography:        crypto.timingSafeEqual() for all constant-time comparisons
```

---

## Threat Model

### Threats we defend against

| Threat | Mitigation |
|--------|-----------|
| Forged JWT (unsigned) | `supabase.auth.getUser()` — GoTrue network call verifies HMAC. Never base64-decode for access control. |
| Privilege escalation via user_metadata | Admin role checked via `app_metadata.role` only (server-set, uneditable by user). |
| Admin account takeover via /api/admin-setup | Requires `x-setup-secret` header. Returns 409 if admin already exists. Secret removed after bootstrap. |
| Razorpay amount tampering | Server fetches order total from DB — never trusts client-submitted amount. |
| Razorpay webhook forgery | HMAC-SHA256 verified with `crypto.timingSafeEqual()`. |
| Free service theft (null order ID) | Null `razorpay_order_id` returns 400. Order must be in DB before fulfillment. |
| Double-provisioning race | `claim_order_for_fulfillment()` DB function: atomic `UPDATE WHERE status=pending RETURNING *`. |
| Cross-user data access | RLS on all tables: `auth.uid() = user_id`. PostgREST enforces this for every request. |
| Hypervisor API key exposure | `infrastructure_nodes` table: `service_role` only via RLS. Never accessible to `anon`/`authenticated`. |
| Information disclosure via health endpoint | Returns 200/503 with generic status. No internal URLs, hostnames, or error details. |
| Timing attacks on secrets | All constant-time comparisons via `crypto.timingSafeEqual()`. |
| SQL injection via pgFallback | Parameterised queries only (`$1`, `$2`). No string interpolation in SQL. |
| XSS | CSP header: `default-src self`, `object-src none`, `script-src` limited to Razorpay CDN. |
| Clickjacking | `X-Frame-Options: SAMEORIGIN` |
| API key prefix bypass | `vh_live_*`/`vh_test_*` demo key bypass fully removed. |

### Known limitations (not yet mitigated)

| Limitation | Status | Notes |
|------------|--------|-------|
| Action Gateway in-memory state | Known | Approvals stored in process memory — lost on restart. Plan: persist to `action_gateway_pending` DB table. |
| No `SELECT FOR UPDATE` on hosting_services | Mitigated | Fixed via atomic `claim_order_for_fulfillment()` DB function. |
| Realtime WebSocket not routed | Not security-critical | Missing Nginx route — functional gap only. |

---

## Responsible Disclosure

If you discover a security vulnerability:

1. **Do not** open a public GitHub issue.
2. Email the details to: `security@elsxglobal.com`
3. Include: description, steps to reproduce, potential impact.
4. We will acknowledge within 48 hours and patch within 14 days for critical issues.

---

## Security Contacts

- Security team: `security@elsxglobal.com`
- General: `support@elsxglobal.com`
