/**
 * Optional dedicated-module runtime flag. Identifies the process; it does not
 * claim a production-ready isolated fleet without the shared database.
 */

export type VaultModuleId = 'analytics' | 'vdr' | 'deal_room';

const MODULES = new Set<string>(['analytics', 'vdr', 'deal_room']);

export function readVaultModule(
  env: Record<string, string | undefined> = process.env
): VaultModuleId | null {
  const raw = String(env.VAULT_MODULE || env.VAULT_MODULE_LICENSE_PRODUCT || '')
    .trim()
    .toLowerCase();
  if (!raw) return null;
  if (raw === 'dealroom') return 'deal_room';
  return MODULES.has(raw) ? (raw as VaultModuleId) : null;
}

export function moduleApiAllowed(pathname: string, moduleId: VaultModuleId | null): boolean {
  if (!moduleId) return true;
  const path = pathname.split('?')[0] || '';
  if (
    path === '/api/health' ||
    path.startsWith('/api/health/') ||
    path.startsWith('/auth/v1/') ||
    path.startsWith('/rest/v1/') ||
    path.startsWith('/storage/v1/') ||
    path === '/api/status'
  ) {
    return true;
  }
  if (moduleId === 'analytics') {
    return path.startsWith('/api/v1/analytics') || path.startsWith('/portal/analytics') || path.startsWith('/api/portal/licenses');
  }
  if (moduleId === 'vdr') {
    return path.startsWith('/api/vdr') || path.startsWith('/portal/vdr') || path.startsWith('/api/portal/licenses');
  }
  return path.startsWith('/api/deal-room') || path.startsWith('/portal/deal-room') || path.startsWith('/api/portal/licenses');
}
