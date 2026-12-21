# Deep incompleteness audit — 2026-12-22

**Verdict:** INR commerce spine (plans → Razorpay → atomic claim → manual fulfill) is real. Most “hyperscaler” surfaces are control-plane inventory + honesty labels, not live global runtime.

**Repo status at audit:** `feat/post-pra-gaps` @ `22de58f` (ahead of `main` @ `ed654aa` / PR-A). Local gate/harness junk cleared; honesty theater patches applied same day.

---

## Repo status

| Item | State |
|------|--------|
| `main` | PR-A proof toolchain (`ed654aa`) — Coolify should rebuild |
| `feat/post-pra-gaps` | Metrics honesty, AG/tenancy/outbox/contracts, AI keys + spend — **not merged to main** |
| Local Docker harness | Waived (disk); CI `TEST_DB_GUARD` for proof |
| Smoke (pre-gaps merge) | Prod smoke passed against live site |
| Junk removed | `.gate-*.log`, `.harness.env`, harness reports; `.gitignore` extended |

---

## P0 — Blockers / honesty

1. Coolify ops: redeploy `main` + merge gaps; SMTP; cron; `validate-prod` / smoke after rebuild (`AGENTS.md` §6).
2. Marketing overclaims (partially fixed 2026-12-22): still scan for `99.999%`, “Certified” SOC/ISO — `lib/data/cloud-pricing.ts`, plan-registry Workers features, ssl/cloud pages.
3. Marketing AI tester = client simulator only (`AIGatewayTester.tsx`) — labeled, still not a live demo.
4. LiteLLM not in Coolify 9-service stack — AI optional.
5. Default `FULFILLMENT_MODE=manual` → metrics `available: false` until nodes allocate.
6. CDN/WAF adapters `status: 'later'` — policy CRUD only.
7. Dual pricing SSOT: `lib/data/cloud-pricing.ts` vs `plan-registry.ts`.
8. n8n fake workflows — **fixed** (returns `[]`).
9. MCP fabricated success — **fixed** (throws when network disabled).
10. DPDP grievance officer null (`lib/contact.ts` / D-05).
11. Non-VM SKUs still create `hosting_services` (wrong-panel risk).
12. Workers “meter” = deploy event, not request volume; collectors = storage+tunnels.

## P1 — Workflows / logic

13. Edge CDN/WAF fleet absent.  
14. Pages/Containers/Queues “Not metered”.  
15. Storage browser upload non-storing.  
16. Public OpenAI base only if `NEXT_PUBLIC_AI_OPENAI_BASE_URL` set.  
17. AG executor 501 for later connectors.  
18. Bank payouts = human UTR.  
19. Admin payment retry not wired.  
20. Marketplace roadmap / ISV payouts thin.  
21. workerd defaults localhost.  
22. Temporal/NATS/OPA ABSENT (ADR-007/008).  
23. Saved-card renew / white-label MoR deferred.  
24. Observability = `/api/status` probes only.  
25. Usage → invoice needs cron, not auto-charge.  
26. Open founder decisions D-01–D-10.  
27. platform-kit skeleton.  
28. Tenant routes still using service-role sprawl in places.  
29. Coupon/credit vs claim atomicity gap.  
30. Ticket/lead/memory still direct_insert (AG write-path inventory).

## P2 — Deferred

Wave D stubs (VMware/RHEL/ISP), federation, locale App Router, multi-currency MoR, card vault, OTel exporters.

---

## What is complete enough to sell

- VaultHost VPS/hosting checkout + Razorpay + claim + manual credential delivery.  
- Portal/admin shells, support tickets, invoices, org IAM basics.  
- Honest empty meters (post gaps) instead of fake telemetry.  
- Proof toolchain on `main` (ratchet ≤89, depcruise, CI harness job).

## Do not market

Live global CDN/WAF, five-nines edge, SOC 2 / ISO **Certified**, unsupervised AI autopilot, hyperscaler parity.
