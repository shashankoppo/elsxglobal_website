# ADR-012 — Open-source VDR & collaboration stack (ConeShare-first)

**Status:** Accepted  
**Date:** 2026-12-16

## Context

Partner / reseller / investor diligence needs a virtual data room without per-seat SaaS tax.
ConeShare (MIT) is the DocSend-class OSS peer. Nextcloud, MinIO, OnlyOffice, Matrix, n8n extend the plane.

## Decision

1. **`lib/opensource/`** — catalog + adapters; ConeShare is `wired`, others partial/slot.
2. **Deal rooms** (`lib/deal-room`) bind to ConeShare via `deal_room_oss_bindings`.
3. **Webhook** `/api/webhooks/coneshare` ingests engagement into `oss_share_events` + deal activity.
4. **Connectors registry** — `coneshare`, `nextcloud`, `minio`, `onlyoffice`, `matrix-synapse`.
5. **Deploy** — core compose unchanged; `docker-compose.oss.yml` wires env; production ConeShare via [coneshare-compose](https://github.com/coneshare/coneshare-compose).
6. **SKU** — `vdr-coneshare-starter` (beta) entitles bind capability.

## Honesty

- ConeShare is a **separate** self-hosted service; VaultHost does not vendor its UI.
- Bind soft-falls back to console URL if API path skews across ConeShare versions.
- OnlyOffice / Matrix / n8n remain slots until nodes are online.

## Consequences

Coolify must set `CONESHARE_*` (and optional Nextcloud/MinIO) after redeploy. Partner collaboration settings live under `/portal/partners/settings`.
