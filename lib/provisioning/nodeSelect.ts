/**
 * Pick an infrastructure node / adapter for auto fulfillment.
 * local-compute, local, and docker all map to LocalComputeAdapter.
 */

export const LOCAL_COMPUTE_PROVIDER_TYPES = ['local-compute', 'local', 'docker'] as const;

export const ENGINE_NODE_PROVIDER_TYPES = [
  'local-compute',
  'local',
  'docker',
  'proxmox',
  'hestiacp',
  'cyberpanel',
  'pterodactyl',
] as const;

export type ProvisionNodeRow = {
  id?: string;
  provider_type?: string | null;
  status?: string | null;
  hostname?: string | null;
};

export function normalizeProviderType(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase();
}

export function isLocalComputeProvider(raw: unknown): boolean {
  return (LOCAL_COMPUTE_PROVIDER_TYPES as readonly string[]).includes(normalizeProviderType(raw));
}

export function canonicalAdapterId(raw: unknown): string {
  const type = normalizeProviderType(raw);
  if (isLocalComputeProvider(type)) return 'local-compute';
  return type;
}

export function isHealthyProvisionStatus(
  status: unknown,
  opts?: { allowOnlineAlias?: boolean },
): boolean {
  const value = normalizeProviderType(status);
  if (value === 'active') return true;
  if (opts?.allowOnlineAlias && value === 'online') return true;
  return false;
}

export function nodeIsEligibleForAutoFulfill(
  node: ProvisionNodeRow,
  opts?: { canonicalAliases?: boolean },
): boolean {
  if (opts?.canonicalAliases) {
    return isHealthyProvisionStatus(node.status, { allowOnlineAlias: true });
  }
  if (isHealthyProvisionStatus(node.status)) return true;
  // Admin nodes default to status=online. Local Docker compute saved that way
  // still arms auto fulfillment when FULFILLMENT_MODE=auto.
  return isLocalComputeProvider(node.provider_type) && isHealthyProvisionStatus(node.status, { allowOnlineAlias: true });
}

export function pickProvisionNode(
  nodes: ProvisionNodeRow[],
  defaultAdapter?: string | null,
): ProvisionNodeRow | null {
  const eligible = (nodes || []).filter((node) =>
    nodeIsEligibleForAutoFulfill(node, { canonicalAliases: true }),
  );
  if (!eligible.length) return null;

  const preferred = canonicalAdapterId(defaultAdapter || '');
  if (preferred) {
    const match = eligible.find((node) => canonicalAdapterId(node.provider_type) === preferred);
    if (match) return match;
  }

  const local = eligible.find((node) => isLocalComputeProvider(node.provider_type));
  if (local) return local;

  const engine = eligible.find((node) =>
    (ENGINE_NODE_PROVIDER_TYPES as readonly string[]).includes(normalizeProviderType(node.provider_type)),
  );
  return engine || eligible[0] || null;
}
