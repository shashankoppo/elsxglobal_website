/**
 * Platform-kit skeleton (Wave 0.5) — provider interfaces land in later waves.
 * Re-exports NodeStatus contract so app code can depend on platform-kit or contracts.
 */
export {
  NodeStatus,
  NodeStatusSchema,
  CANONICAL_HEALTHY_STATUS,
  ALL_KNOWN_NODE_STATUSES,
  HEALTHY_NODE_STATUS_ALIASES,
  CONTRACTS_VERSION,
  type NodeStatusValue,
} from '@vaulthost/contracts';

export const PLATFORM_KIT_VERSION = '0.1.0';
