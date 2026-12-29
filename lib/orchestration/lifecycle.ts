/**
 * VaultHost orchestration lifecycle — explicit state machine for the
 * catalog → order → claim → fulfill → provision → credential → meter → renew path.
 *
 * Honesty: this models control-plane transitions. Auto provisioning still requires
 * active infrastructure_nodes + FULFILLMENT_MODE=auto (see AGENTS.md §3.5).
 */

export const ORCHESTRATION_STATES = [
  'catalog_selected',
  'order_created',
  'payment_pending',
  'payment_captured',
  'claim_won',
  'claim_lost_idempotent',
  'fulfilling',
  'provisioning_manual',
  'provisioning_auto',
  'credentials_pending',
  'active',
  'metering',
  'renewal_due',
  'suspended',
  'terminated',
  'failed',
] as const;

export type OrchestrationState = (typeof ORCHESTRATION_STATES)[number];

export type OrchestrationEvent =
  | 'SELECT_PLAN'
  | 'CREATE_ORDER'
  | 'AWAIT_PAYMENT'
  | 'PAYMENT_OK'
  | 'CLAIM_OK'
  | 'CLAIM_MISS'
  | 'FULFILL_START'
  | 'PROVISION_MANUAL'
  | 'PROVISION_AUTO'
  | 'CREDENTIALS_QUEUED'
  | 'ACTIVATE'
  | 'METER_TICK'
  | 'RENEWAL_WINDOW'
  | 'SUSPEND'
  | 'TERMINATE'
  | 'FAIL';

type Transition = {
  from: OrchestrationState | '*';
  event: OrchestrationEvent;
  to: OrchestrationState;
};

const TRANSITIONS: readonly Transition[] = [
  { from: 'catalog_selected', event: 'CREATE_ORDER', to: 'order_created' },
  { from: 'order_created', event: 'AWAIT_PAYMENT', to: 'payment_pending' },
  { from: 'payment_pending', event: 'PAYMENT_OK', to: 'payment_captured' },
  { from: 'payment_captured', event: 'CLAIM_OK', to: 'claim_won' },
  { from: 'payment_captured', event: 'CLAIM_MISS', to: 'claim_lost_idempotent' },
  { from: 'claim_won', event: 'FULFILL_START', to: 'fulfilling' },
  { from: 'fulfilling', event: 'PROVISION_MANUAL', to: 'provisioning_manual' },
  { from: 'fulfilling', event: 'PROVISION_AUTO', to: 'provisioning_auto' },
  { from: 'provisioning_manual', event: 'CREDENTIALS_QUEUED', to: 'credentials_pending' },
  { from: 'provisioning_auto', event: 'CREDENTIALS_QUEUED', to: 'credentials_pending' },
  { from: 'credentials_pending', event: 'ACTIVATE', to: 'active' },
  { from: 'active', event: 'METER_TICK', to: 'metering' },
  { from: 'metering', event: 'ACTIVATE', to: 'active' },
  { from: 'active', event: 'RENEWAL_WINDOW', to: 'renewal_due' },
  { from: 'renewal_due', event: 'PAYMENT_OK', to: 'payment_captured' },
  { from: 'active', event: 'SUSPEND', to: 'suspended' },
  { from: 'suspended', event: 'ACTIVATE', to: 'active' },
  { from: 'active', event: 'TERMINATE', to: 'terminated' },
  { from: 'suspended', event: 'TERMINATE', to: 'terminated' },
  { from: '*', event: 'FAIL', to: 'failed' },
  { from: '*', event: 'SELECT_PLAN', to: 'catalog_selected' },
];

export function canTransition(from: OrchestrationState, event: OrchestrationEvent): boolean {
  return TRANSITIONS.some(
    (t) => t.event === event && (t.from === '*' || t.from === from)
  );
}

export function nextOrchestrationState(
  from: OrchestrationState,
  event: OrchestrationEvent
): OrchestrationState | null {
  const hit = TRANSITIONS.find(
    (t) => t.event === event && (t.from === '*' || t.from === from)
  );
  return hit?.to ?? null;
}

export function applyOrchestrationEvent(
  from: OrchestrationState,
  event: OrchestrationEvent
): { ok: true; state: OrchestrationState } | { ok: false; error: string } {
  const next = nextOrchestrationState(from, event);
  if (!next) {
    return { ok: false, error: `Invalid transition: ${from} + ${event}` };
  }
  return { ok: true, state: next };
}

/** Map hosting_orders / hosting_services status strings into orchestration states. */
export function mapDbStatusToOrchestration(
  orderStatus: string | null | undefined,
  serviceStatus?: string | null
): OrchestrationState {
  const o = (orderStatus || '').toLowerCase();
  const s = (serviceStatus || '').toLowerCase();

  if (s === 'active') return 'active';
  if (s === 'suspended') return 'suspended';
  if (s === 'terminated' || s === 'cancelled') return 'terminated';
  if (s === 'provisioning') return 'provisioning_manual';

  switch (o) {
    case 'pending':
    case 'pending_payment':
    case 'payment_cancelled':
    case 'payment_failed':
      return 'payment_pending';
    case 'processing':
      return 'payment_captured';
    case 'provisioning':
      return 'fulfilling';
    case 'active':
    case 'completed':
    case 'paid':
      return 'active';
    case 'failed':
    case 'cancelled':
      return 'failed';
    default:
      return 'order_created';
  }
}

export const LIFECYCLE_CONTRACT = {
  claimRpc: 'claim_order_for_fulfillment',
  fulfillEntry: 'lib/orchestration → fulfillOrder',
  modes: ['manual', 'auto'] as const,
  adapters: ['proxmox', 'hestia', 'pterodactyl', 'cyberpanel'] as const,
  meterTable: 'usage_records',
  destructivePlane: 'action_gateway',
} as const;
