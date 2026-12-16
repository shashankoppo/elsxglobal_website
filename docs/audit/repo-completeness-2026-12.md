# Repo completeness audit (short)

**Date:** 2026-12-17 (platform apps + referrals + onion + portal IA)  
**Scope:** Sellable India-first MSP / VaultHost control plane (not AWS parity)  
**Method:** Engineering judgment — code present + honest ops path.

## Headline

| Lens | Score |
|------|------:|
| **MSP sellable (weighted)** | **95%** |
| Complete / GA-in-code share | **72%** |
| Partial / beta | **20%** |
| Missing / deferred drivers | **8%** |

## Planes (% complete)

| Plane | % | State |
|-------|--:|-------|
| Auth / JWT invariants | 92 | Done |
| Plan registry + sync | 97 | +onion privacy SKU |
| App kernel (Odoo-class) | 88 | platform_apps + gates |
| Checkout → claim → fulfill | 92 | +referral post-claim |
| Referrals | 85 | Codes, attribution, rewards |
| Portal IA / manage | 82 | Personas + /portal/manage |
| Marketplace / App Store | 78 | App-gated |
| Deal rooms + ConeShare | 75 | Bound |
| Onion hosting | 55 | Beta pending_manual |
| CDN / WAF control | 55 | Beta |
| Wave D drivers | 15 | Slots |
| Bank payout auto | 10 | Manual UTR |

## Ops still required

Coolify redeploy · cron · SMTP · validate-prod · smoke-test · optional CONESHARE_* / TOR_CONTROL_URL

## Honest defer

Live edge push fleets · VMware/RHEL · bank auto-rail · card vault · multi-currency MoR legal entity
