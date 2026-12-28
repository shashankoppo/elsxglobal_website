# Admin panel manual test

Human smoke script: `docs/ops/admin-smoke-script.md`.

Run this in one sitting against a signed-in master session on `/admin/`.
Mark each row pass or fail. Do not invent numbers if a desk is empty — empty is a valid pass when the copy says so.

Base URL: `https://www.elsxglobal.com` or local `http://localhost:3002`.

## Smoke path (critical)

| # | Do this | Expected | Pass/Fail |
|---|---------|----------|-----------|
| S1 | Open `/admin/login/` and sign in as master | Lands on overview, bell visible | |
| S2 | Press Ctrl+K / Cmd+K | Command palette opens; type `quotes` jumps to quotes | |
| S3 | Open Users, search a known email | Matching account appears; unknown string shows empty copy, not an error | |
| S4 | Combine Users search + Suspended filter | Only suspended matches remain | |
| S5 | Open Tickets, search subject, filter open | Combined results; SLA badge still visible | |
| S6 | Open Orders, search order id from global search | Order row found even if it was not on the first client page | |
| S7 | Staff roster: pick user, assign support_admin, reload | Roster and next `/admin` session show support, not master | |
| S8 | Access rates: save global checkout RPM | Next checkout burst uses the saved cap | |
| S9 | Allocations: grant credits with a reason | Row shows remaining, reason, grantor; bus/UI refresh | |
| S10 | Quotes: create draft with line + discount, download PDF, send | Status draft→sent; PDF downloads; mail uses template | |
| S11 | Notifications: mark read, dismiss, open deep link | Unread count drops; dismissed item leaves the bell | |
| S12 | Settings payment/site: save then reload | Values persist; errors are shown, not silent | |
| S13 | `/admin/ops/` | DB, API, bus, queue, cron list load | |
| S14 | Automation: disable a rule, trigger its event | Disabled rule does not run | |

## Desk checklist

### Users and seats
- Search by email and UUID.
- Filter active / suspended / unverified.
- Clear all restores the full list.
- Bulk suspend asks for confirm (master/suspend permission).
- Open a user, assign a seat, revoke a seat. Seat limit policy is enforced.

### Tickets
- Search subject, email, ticket id.
- Filter status and SLA.
- Reply, assign, resolve. Empty inbox copy is shown when none match.

### Cloud inventory
- Workers, pages, storage, DNS, tunnels, containers, DB: search + status.
- Empty inventory copy is distinct from load error + retry.

### Billing and quotes
- Subscriptions search + status.
- Invoices search + unpaid/tax-missing segments.
- Quotes search + status; edit draft; reject/accept; PDF.

### Reseller / partners
- Search company/email; status filter; load error + retry.

### Settings
- Site, payment, platform, provisioning, nodes, integrations: load, save, reload.
- Access rates master-only save/delete.

### Allocations, notifications, automation, models
- Allocation grant requires reason.
- Notification filters billing/security/system/ops.
- Models registry lists IR models.
- Automation enable/disable.

### Search regressions
- Combined search+filter.
- URL `?q=` hydrates the desk.
- Pagination or “shown” count resets when filters change.
- Load failure shows retry, not a fake empty success.
