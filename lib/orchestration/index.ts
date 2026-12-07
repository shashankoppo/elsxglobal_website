/**
 * VaultHost Orchestration Plane — API-first control surface.
 *
 * Lifecycle:
 *   catalog → order → claim → fulfill → provision → credential → meter → renew
 *
 * Modes:
 *   - Manual (default / day-1): claim → service record → admin credentials
 *   - Auto (FULFILLMENT_MODE=auto + active infrastructure_nodes): claim → ProvisioningEngine
 *
 * Billing fulfillment stays atomic via claim_order_for_fulfillment.
 * Destructive cloud mutations continue through Action Gateway tiers.
 * Staff RBAC: lib/billing/adminPrivilege (A-01).
 * Usage writers: lib/orchestration/usageMeter (A-03).
 */

import {
  ORCHESTRATION_STATES,
  LIFECYCLE_CONTRACT,
} from '@/lib/orchestration/lifecycle';
import { summarizeMatrix } from '@/lib/orchestration/competitive-matrix';

export {
  fulfillOrder,
  type FulfillmentResult,
  type FulfillOptions,
} from '@/lib/billing/orderFulfillment';

export { ProvisioningEngine } from '@/lib/provisioning/ProvisioningEngine';

export {
  ORCHESTRATION_STATES,
  LIFECYCLE_CONTRACT,
  canTransition,
  nextOrchestrationState,
  applyOrchestrationEvent,
  mapDbStatusToOrchestration,
  type OrchestrationState,
  type OrchestrationEvent,
} from '@/lib/orchestration/lifecycle';

export {
  recordUsage,
  recordWorkerInvocations,
  recordStorageGbHours,
  recordTunnelHours,
  buildUsageRecordRow,
  computeAmountPaise,
  DEFAULT_UNIT_PRICE_PAISE,
  type MeterProductType,
  type UsageMeterInput,
  type UsageMeterResult,
} from '@/lib/orchestration/usageMeter';

export {
  resolveMeterUnitPricePaise,
  METER_RATE_CARD,
} from '@/lib/orchestration/meterRates';

export {
  runHourlyMeterCollectors,
  type CollectorRunResult,
} from '@/lib/orchestration/meterCollectors';

export {
  COMPETITIVE_SERVICE_MATRIX,
  summarizeMatrix,
  type CompetitiveFamilyRow,
  type MatrixStatus,
} from '@/lib/orchestration/competitive-matrix';

export type OrchestrationMode = 'manual' | 'auto';

export function resolveFulfillmentMode(): OrchestrationMode {
  const mode = (process.env.FULFILLMENT_MODE || 'manual').toLowerCase();
  return mode === 'auto' ? 'auto' : 'manual';
}

/** Snapshot for /api/platform/catalog consumers and operator dashboards. */
export function getOrchestrationPlaneSummary() {
  return {
    mode: resolveFulfillmentMode(),
    lifecycle: LIFECYCLE_CONTRACT,
    states: ORCHESTRATION_STATES,
    competitive: summarizeMatrix(),
    honesty:
      'VaultHost is a premium INR self-hosted control plane — not AWS/GCP/Cloudflare feature parity.',
  };
}
