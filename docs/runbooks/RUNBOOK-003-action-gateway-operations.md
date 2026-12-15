# RUNBOOK-003: Action Gateway Operations

Stack: Coolify Compose · Admin under `/admin/*` on the public site domain (not a separate `admin.vaulthost.com` host).

## Pending Tier 3 queue

1. Open **`/admin/approval-queue/`**.
2. Each row is an `ActionIntent` with risk tier 3 (destructive / high blast radius).
3. Diff preview is loaded from live DB rows when a UUID is present in `resourceUri`. If no row exists, the UI shows an honest empty before-state — never fabricated memory/replica placeholders.

## Dual-control quorum (enforced in code)

Tier 3 requires **two distinct staff approvers** (`approver1_*` then `approver2_*` on `action_gateway_pending_approvals`).

1. **Staff A** reviews intent + diff, enters staff step-up secret, clicks Approve → first signature recorded; request stays `pending_staff_approval`.
2. **Staff B** (different staff id) reviews and Approves → gateway executes via **registered handlers only**.
3. Same staff cannot be both signers.
4. **Reject:** any single staff member may reject; writes audit `rejected`.

### Staff step-up (honest)

There is **no TOTP / hardware key** in this wave. `verifyStaffAuthorization` timing-safe-matches `ADMIN_SECRET` or `ACTION_GATEWAY_SECRET`. Treat that secret like a break-glass password; rotate in Coolify if leaked. Documented limitation — not “2FA”.

## Audit trail

- **`/admin/actions/`** — Action Gateway audit log (filter by actor, tier, outcome).
- Persistence: `action_gateway_*` tables (see migration `20261129120000_action_gateway_persistence.sql`).

## Executor honesty

Unknown `targetService:actionVerb` pairs **fail closed** (`handler_unregistered`). Soft-ack `{ success: true }` for unregistered verbs is removed. Register handlers in `lib/modules/intelligence/handlerRegistry.ts` before relying on execute.

## Emergency override

There is **no Bypass Mode / Breakglass CLI** in this repository. If the gateway blocks recovery:

1. Fix the root cause (secret, DB, handler registration).
2. Use Coolify + host scripts (`OPERATIONS.md`) for infra recovery outside the gateway.
3. Manual fulfillment remains available via admin Services / Orders when auto provision is offline.

Do not invent CDN Under Attack Mode or Kubernetes breakglass steps for this stack.
