# ADR-007: In-Process Orchestration + Postgres Outbox

**Status:** Accepted  
**Date:** 2026-12-16  
**Deciders:** ELSxGlobal Engineering, VaultHost Platform Team

## Context

The Master Blueprint proposes Temporal and NATS for sagas and events. Coolify restarts and OOMs can interrupt Next.js mid-fulfillment after `claim_order_for_fulfillment` succeeds, leaving half-fulfilled orders. Standing up Temporal/NATS before a paying reseller lands increases ops surface without revenue.

## Decision

1. Keep orchestration in-process (`lib/orchestration`, `fulfillOrder`) for Phase 1–2.
2. Add a Postgres table `orchestration_jobs` claimed with `SELECT … FOR UPDATE SKIP LOCKED`.
3. After atomic order claim, enqueue durable steps (provision, commission ledger, credential mail) with `idempotency_key` and `step_checkpoint` JSONB.
4. Defer Temporal and NATS until a measured need: multi-service compensation that outbox cannot express, or soak failure under concurrent load.

## Consequences

- Crash recovery without new Docker services.
- Workers must be idempotent; outbox is not a full workflow engine.
- Extraction path: swap outbox poller for Temporal activities later without changing claim semantics.
