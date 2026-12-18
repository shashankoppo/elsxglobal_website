# Required GitHub branch protection status checks (W0.3)

Mark these checks **required** on `main` (Settings → Branches → Branch protection):

| Check name (exact) | Workflow job |
|--------------------|--------------|
| `Typecheck` | `ci.yml` → `typecheck` |
| `Lint` | `ci.yml` → `lint` |
| `Vitest (unit + invariants non-DB)` | `ci.yml` → `vitest` |
| `Production Build` | `ci.yml` → `build` |
| `Strict migrations (fresh harness DB)` | `ci.yml` → `migrations-strict` |
| `Pricing + forbidden-edits + DB guard` | `invariants.yml` → `unit-invariants` (optional if covered by Vitest) |
| `Order-claim against compose db+auth` | `invariants.yml` → `db-harness-invariants` (optional if covered by migrations-strict) |

Do **not** require `Playwright (separate from Vitest)` until `PLAYWRIGHT_BASE_URL` and a live app are wired (`continue-on-error` today).

Operator: after merge of Wave 0 PRs, enable the table above on `main`.
