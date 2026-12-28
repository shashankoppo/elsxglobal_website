# IR models and event bus — north-star architecture

The platform must be more manageable than Odoo CE. Every entity is a code-level
model (fields, relations, permissions, surfaces) that desks read and that bus
events name. Customizations start from `lib/models/registry.ts` and
`lib/bus/eventBus.ts`.

## What exists today

- Partial SSOTs: `lib/platform/plan-registry.ts`, `lib/apps/registry.ts`,
  `lib/mail/events.ts`, `lib/admin/nav.ts`, `lib/contact.ts`.
- Admin RBAC in `lib/billing/adminPrivilege.ts` (app_metadata only).
- Customer notifications table + portal bell.
- Staff notifications (`admin_notifications`) collected from live tables.
- Supabase Realtime rewrite at `/realtime/v1/` and one plan-card hook.
- Mail outbox (`mail_outbox`) with retries. Not a UI event bus.

## What this foundation adds

- `MODEL_REGISTRY` covering users, seats, plans, quotes, invoices, mail
  templates, tickets, services, cloud inventory, resellers, partners, settings,
  notifications, and bus events.
- Admin desk `/admin/models/` to inspect models from the registry.
- `platform_bus_events` + `publishBusEvent()` + SSE `/api/bus/stream/`.
- `usePlatformBus()` for React surfaces.

## What is not done yet

- Generic form/list views generated from model fields (Odoo IR UI).
- Every write path publishing a bus event (quotes, mail, notifications started).
- OWL / Owl components. The UI stays React. Do not rewrite working desks.
- Studio-style runtime model editing. Extensions happen in code.

## Extension rule

Add a model to `MODEL_REGISTRY`, persist the table with an idempotent migration,
publish bus events on create/write/unlink, and point the desk href at the model.
Hardcoded field lists in a page are a gap against this bar.
