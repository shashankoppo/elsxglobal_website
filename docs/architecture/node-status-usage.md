# infrastructure_nodes.status — usage table (Wave 0.2)

Recorded before any selection-logic change. No row UPDATEs in Wave 0.

| Location | R/W | Value written or compared |
|----------|-----|---------------------------|
| `supabase/migrations/20260802000000_infrastructure_nodes.sql` | schema DEFAULT | `'active'` |
| `lib/billing/orderFulfillment.ts` `shouldUseManualFulfillment` | READ | `.eq('status', 'active')` (flag OFF path preserved) |
| `app/api/admin/route.ts` `test-node-connection` | WRITE | `reachable ? 'online' : 'offline'` |
| `app/api/admin/route.ts` dashboard counts | READ | `n.status === 'online'` → `nodesOnline` |
| `app/admin/components/nodes-tab.tsx` save default | WRITE | `status: 'online'` |
| `app/admin/components/nodes-tab.tsx` badge | READ | `active` OR `online` → green |
| `lib/modules/connectors/registry.ts` health | READ | `status === 'online'` |
| `lib/content/kb-steps.ts` | docs | instructs `status=online` |
| Admin `save-node` | WRITE | passthrough of client `node.status` (any string) |

## Canonical choice

- **Canonical healthy:** `active` — schema DEFAULT + fulfillment SSOT.
- **Legacy healthy alias:** `online` — admin probe + connectors.
- **Wide CHECK union:** `active|online|offline|maintenance|error|degraded|pending|unknown|draining|disabled` via `ALL_KNOWN_NODE_STATUSES` in `lib/platform/node-status.ts`.

## Feature flag

`ENABLE_CANONICAL_NODE_STATUS_AUTO_FULFILL` — only exact `"true"` enables (A4). Default OFF = pre-Wave-0 behavior.
