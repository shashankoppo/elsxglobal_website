/**
 * App-facing node-status helpers. Enum/Zod live in @vaulthost/contracts (W0.5).
 */
export {
  NodeStatus,
  NodeStatusSchema,
  CANONICAL_HEALTHY_STATUS,
  ALL_KNOWN_NODE_STATUSES,
  HEALTHY_NODE_STATUS_ALIASES,
  type NodeStatusValue,
} from '@vaulthost/contracts';

import {
  CANONICAL_HEALTHY_STATUS,
  HEALTHY_NODE_STATUS_ALIASES,
} from '@vaulthost/contracts';

const FLAG = 'ENABLE_CANONICAL_NODE_STATUS_AUTO_FULFILL';

/** A4: only exact string "true" enables; read at call time. */
export function isCanonicalNodeStatusAutoFulfillEnabled(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return env[FLAG] === 'true';
}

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

export function healthyStatusesForQuery(
  env: NodeJS.ProcessEnv = process.env
): readonly string[] {
  if (isCanonicalNodeStatusAutoFulfillEnabled(env)) {
    return HEALTHY_NODE_STATUS_ALIASES;
  }
  return [CANONICAL_HEALTHY_STATUS];
}

export function hasEligibleNodeForAutoFulfill(
  nodeStatuses: Array<string | null | undefined>,
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return nodeStatuses.some((s) => isHealthyNodeStatus(s, { env }));
}
