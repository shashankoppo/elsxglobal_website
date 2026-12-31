import { dataOf } from '@/lib/portal/desks/compute-http';
import type { ActionExecutionResult } from '@/lib/action-gateway/types';

export type LeafApprovalPhase =
  | 'idle'
  | 'confirming'
  | 'pending'
  | 'step_up'
  | 'staff_pending'
  | 'denied'
  | 'expired'
  | 'success';

const HOLD_STATUSES = new Set([
  'require_confirmation',
  'require_step_up_auth',
  'enqueued_for_approval',
  'rejected',
]);

export function readGatewayResult(payload: unknown): ActionExecutionResult | null {
  const data = dataOf(payload) as Record<string, unknown> & { gateway?: Record<string, unknown> };
  if (typeof data.status === 'string' && HOLD_STATUSES.has(data.status) && typeof data.intentId === 'string') {
    return data as unknown as ActionExecutionResult;
  }
  const nested = data.gateway;
  if (
    nested &&
    typeof nested === 'object' &&
    typeof nested.status === 'string' &&
    HOLD_STATUSES.has(nested.status) &&
    typeof nested.intentId === 'string'
  ) {
    return nested as unknown as ActionExecutionResult;
  }
  return null;
}

export function classifyLeafApproval(result: ActionExecutionResult | null): LeafApprovalPhase {
  if (!result) return 'idle';
  if (result.status === 'require_confirmation') return 'pending';
  if (result.status === 'require_step_up_auth') return 'step_up';
  if (result.status === 'enqueued_for_approval') return 'staff_pending';
  if (result.status === 'rejected') {
    return /expired|re-preview/i.test(result.message || '') ? 'expired' : 'denied';
  }
  return 'idle';
}
