import { z } from 'zod';

/**
 * Canonical infrastructure_nodes.status (Wave 0.2 → contracts package Wave 0.5).
 * Canonical healthy = active; legacy healthy alias = online.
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

export const ALL_KNOWN_NODE_STATUSES = [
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
] as const satisfies readonly NodeStatusValue[];

export const NodeStatusSchema = z.enum(ALL_KNOWN_NODE_STATUSES);

export const CANONICAL_HEALTHY_STATUS: NodeStatusValue = NodeStatus.ACTIVE;

export const HEALTHY_NODE_STATUS_ALIASES: readonly NodeStatusValue[] = [
  NodeStatus.ACTIVE,
  NodeStatus.ONLINE,
] as const;

export const CONTRACTS_VERSION = '0.1.0';
