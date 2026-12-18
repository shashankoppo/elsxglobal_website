/**
 * Canonical infrastructure_nodes.status vocabulary (Wave 0.2 — prepare, flag-gated).
 *
 * Evidence (usage table → docs/architecture/node-status-usage.md):
 * - Schema DEFAULT and orderFulfillment count: `active`
 * - Admin test-node-connection + nodes-tab defaults: `online` / `offline`
 * - Connector health probe: `online`
 *
 * Canonical healthy value = `active` (schema default + fulfillment SSOT).
 * Legacy healthy alias = `online` (admin/connectors). Used only when
 * ENABLE_CANONICAL_NODE_STATUS_AUTO_FULFILL === "true" (A4).
 */

export const NodeStatus = {
  ACTIVE: 'active',
  ONLINE: 'online',
  OFFLINE: 'offline',
  MAINTENANCE: 'maintenance',
  ERROR: 'error',
  DEGRADED: 'degraded',
  PENDING: 'pending',
  UNKNOWN: 'unknown',
  DRAINING: 'draining',
  DISABLED: 'disabled',
} as const;

export type NodeStatusValue = (typeof NodeStatus)[keyof typeof NodeStatus];

/** Schema default + fulfillment path SSOT. */
export const CANONICAL_HEALTHY_STATUS: NodeStatusValue = NodeStatus.ACTIVE;

/**
 * All statuses any code path / UI may write or compare — union for wide CHECK.
 * Do not narrow without an operator audit + VALIDATE CONSTRAINT wave.
 */
export const ALL_KNOWN_NODE_STATUSES: readonly NodeStatusValue[] = [
  NodeStatus.ACTIVE,
  NodeStatus.ONLINE,
  NodeStatus.OFFLINE,
  NodeStatus.MAINTENANCE,
  NodeStatus.ERROR,
  NodeStatus.DEGRADED,
  NodeStatus.PENDING,
  NodeStatus.UNKNOWN,
  NodeStatus.DRAINING,
  NodeStatus.DISABLED,
] as const;

/** Healthy-equivalent when canonical flag is ON. */
export const HEALTHY_NODE_STATUS_ALIASES: readonly NodeStatusValue[] = [
  NodeStatus.ACTIVE,
  NodeStatus.ONLINE,
] as const;

const FLAG = 'ENABLE_CANONICAL_NODE_STATUS_AUTO_FULFILL';

/** A4: only exact string "true" enables; read at call time. */
export function isCanonicalNodeStatusAutoFulfillEnabled(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return env[FLAG] === 'true';
}

/**
 * Whether a node status counts as eligible for auto-fulfillment.
 * Flag OFF (default): only `active` — identical to pre-Wave-0 orderFulfillment.
 * Flag ON: any HEALTHY_NODE_STATUS_ALIASES value.
 */
export function isHealthyNodeStatus(
  status: string | null | undefined,
  opts?: { useCanonicalAliases?: boolean; env?: NodeJS.ProcessEnv }
): boolean {
  const useAliases =
    opts?.useCanonicalAliases ??
    isCanonicalNodeStatusAutoFulfillEnabled(opts?.env ?? process.env);
  const s = String(status ?? '')
    .trim()
    .toLowerCase();
  if (!s) return false;
  if (useAliases) {
    return (HEALTHY_NODE_STATUS_ALIASES as readonly string[]).includes(s);
  }
  return s === CANONICAL_HEALTHY_STATUS;
}

/** Statuses to pass to PostgREST `.in('status', …)` when flag is ON. */
export function healthyStatusesForQuery(
  env: NodeJS.ProcessEnv = process.env
): readonly string[] {
  if (isCanonicalNodeStatusAutoFulfillEnabled(env)) {
    return HEALTHY_NODE_STATUS_ALIASES;
  }
  return [CANONICAL_HEALTHY_STATUS];
}

/**
 * Pure eligibility: given node status strings, would auto-fulfill select a node?
 * (Still requires FULFILLMENT_MODE=auto at the call site.)
 */
export function hasEligibleNodeForAutoFulfill(
  nodeStatuses: Array<string | null | undefined>,
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return nodeStatuses.some((s) => isHealthyNodeStatus(s, { env }));
}
