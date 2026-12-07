/**
 * VaultHost Orchestration Plane — API-first control surface.
 *
 * Single entry for post-payment fulfillment routing:
 *   - Manual (default / day-1): claim → service record → admin credentials
 *   - Auto (FULFILLMENT_MODE=auto + active infrastructure_nodes): claim → ProvisioningEngine
 *
 * Billing fulfillment stays atomic via claim_order_for_fulfillment.
 * Destructive cloud mutations continue through Action Gateway tiers.
 */

export {
  fulfillOrder,
  type FulfillmentResult,
  type FulfillOptions,
} from '@/lib/billing/orderFulfillment';

export { ProvisioningEngine } from '@/lib/provisioning/ProvisioningEngine';

export type OrchestrationMode = 'manual' | 'auto';

export function resolveFulfillmentMode(): OrchestrationMode {
  const mode = (process.env.FULFILLMENT_MODE || 'manual').toLowerCase();
  return mode === 'auto' ? 'auto' : 'manual';
}
