# Ops Preflight Runbook

Read-only health and readiness checks for ELSxGlobal / VaultHost. Safe to run on host or inside the app container. Never prints secret values.

## Quick start

```bash
# From repo root (loads .env / .env.local if present)
node scripts/ops-preflight.mjs

# Force container semantics (host-cron checks SKIP)
PREFLIGHT_MODE=container node scripts/ops-preflight.mjs

# Force host semantics (crontab markers must be present)
PREFLIGHT_MODE=host node scripts/ops-preflight.mjs

# npm alias
npm run ops-preflight
```

Exit code is **non-zero only when at least one check is FAIL**. SKIP and PASS never fail the process.

## Mode detection

1. `PREFLIGHT_MODE=container|host` env override (wins).
2. Heuristics: `KUBERNETES_SERVICE_HOST`, `/.dockerenv`, `/run/.containerenv`, `/proc/self/mountinfo` overlay/container markers.
3. If still inconclusive: treat as **host** and print `mode: unknown`.

Note: `/.dockerenv` is absent during BuildKit builds and under many Podman setups — never rely on it alone.

In **container** mode, host-only checks (crontab entries from `scripts/cron-setup.sh`) print `SKIP (container mode)` and never FAIL.

## Checks

| ID | What | FAIL when | SKIP when |
|----|------|-----------|-----------|
| `mode` | Detected runtime mode | — | — |
| `env:*` | Required env vars present (names only) | var missing | — |
| `smtp` | `SMTP_HOST` TCP reachable | configured but unreachable | `SMTP_HOST` unset |
| `host-cron` | Crontab markers from `cron-setup.sh` | markers missing (host) | container mode |
| `migrations` | Applied vs `supabase/migrations/*.sql` | pending files | no DB URL |
| `orchestration_jobs` | Stuck / backlog counts | stuck >1h or large failed | no DB URL / table absent |
| `FULFILLMENT_MODE` | Current mode (default `manual`) | — | — |
| `ENABLE_CANONICAL_NODE_STATUS_AUTO_FULFILL` | Flag state (A4: only `"true"` enables) | — | — |
| `infrastructure_nodes.status` | Grouped status counts | — | no DB URL / table absent |
| `node-status-flip-readiness` | Plain-language auto-fulfill readiness | — | — |

DB access uses **read-only SELECTs** via `DATABASE_URL` / `SUPABASE_DB_URL` / `POSTGRES_URL`. Preflight works with **no database at all** (DB checks SKIP).

## Required env list

Canonical list: `REQUIRED_PREFLIGHT_ENV` in `scripts/lib/ops-preflight-core.mjs`.

A unit test asserts each name appears as `process.env.<NAME>` somewhere under `app/`, `lib/`, `middleware.ts`, or `scripts/`.

## Node-status flip readiness

Summarizes whether auto-fulfillment would select a node **today**, given:

- `FULFILLMENT_MODE` (default `manual`)
- `ENABLE_CANONICAL_NODE_STATUS_AUTO_FULFILL` (`true` only)
- `infrastructure_nodes` status counts

**Wave 0:** the flag defaults OFF and must stay OFF until W0.2 lands and operators audit live node rows via this preflight. Do not enable the flag from this runbook.

## Secrets

Output redacts values of `SECRET_ENV_NAMES` and postgres URL passwords. Unit tests feed a fake secret and assert it never appears in printed lines.

## When to run

- Before every Coolify deploy / compose reboot
- After changing `FULFILLMENT_MODE` or node rows
- Before considering `ENABLE_CANONICAL_NODE_STATUS_AUTO_FULFILL=true` (post–W0.2)
