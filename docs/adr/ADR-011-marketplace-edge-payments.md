# ADR-011 — Modular Marketplace, Edge Control Plane, Payment Providers

**Status:** Accepted  
**Date:** 2026-12-16

## Context

Deferred planes (App Store, CDN/WAF SKUs, Stripe MoR, Wave D) needed a modular control-plane architecture without inventing live edge fleets or multi-currency settlement.

## Decision

1. **`lib/marketplace/`** — Catalog (seed + DB), installs (entitlement-gated), private offers (quote-backed).
2. **`lib/edge/{cdn,waf}/`** — Policy stores (`edge_cdn_policies`, `edge_waf_policies`). Connectors `edge-cdn` / `edge-waf` stay `later` until vendors are online.
3. **`lib/payments/providers/`** — Pluggable `PaymentProvider`. Razorpay primary; Stripe INR PaymentIntent optional when admin-enabled + `sk_` key.
4. **Plan registry** — `cdn`, `waf`, `marketplace` categories with **beta** maturity for edge SKUs.
5. **Wave D** — `vmware-vcenter` connector slot (`later`); no fake driver.

## Honesty invariants

- Settlement currency remains **INR**.
- CDN/WAF are **control-plane beta**, not Anycast/scrubbing network claims.
- Bank payout auto-rail stays manual UTR (`lib/payments/payouts.ts`).

## Consequences

Migrations run on app boot. Coolify redeploy required. Edge push adapters are future PRs behind connector status gates.
