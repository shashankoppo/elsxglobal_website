# ADR-014: Postgres outbox event bus for the modular monolith

**Status:** Accepted  
**Date:** 2026-12-30  
**Deciders:** ELSxGlobal Engineering, VaultHost Platform Team

## Context

VaultHost runs as one Next.js process with Postgres, GoTrue, PostgREST, and Storage on a single Docker host. Product runtimes (`/w/`, `/c/`, `/p/`, `/s/`, `/t/`) execute in that same process. A Kafka, NATS, or multi-service mesh would add failure modes without a second deployable service to consume them.

The existing `platform_bus_events` table stored events for admin SSE refresh. Most portal and cloud writes never published. A second in-process transport had publishers and no subscribers.

## Decision

Use a hybrid that fits this stack:

1. **Typed envelope** (`packages/contracts` domain event + desk channel/type).
2. **Postgres outbox** on `platform_bus_events` plus `platform_bus_deliveries` for consumer attempts.
3. **In-process consumers** that change platform state: automation, customer notifications, lifecycle audit, admin refresh.
4. **SSE** for portal and admin live updates.
5. **HTTP** remains the on-deployment protocol between browsers, API keys, and `/w|/c|/p|/s|/t`.

Rejected as the primary bus:

- External message queue as the system of record: extra broker, dual writes, ops cost on one server.
- Full event sourcing: would rewrite every desk store.
- In-memory pub/sub alone: lost on Coolify restart.
- Copying Odoo ORM signals or a Cloudflare/AWS service mesh: wrong topology for this deployment.

RabbitMQ stays optional for customer queue products. Mail and fulfillment keep their own outboxes (`mail_outbox`, `orchestration_jobs`).

## Consequences

- Desk mutations and protocol hits can drive notifications, automation, and audit without a new Docker service.
- Consumers must be idempotent. Delivery rows record success or failure.
- Extraction path: a future broker can read the same outbox without changing desk handlers.
