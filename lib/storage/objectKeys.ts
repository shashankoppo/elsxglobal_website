export const PLATFORM_OBJECT_BUCKET = 'vaulthost-objects';
export const MAX_OBJECT_BYTES = 10 * 1024 * 1024;

export const STORAGE_REGIONS = [
  { id: 'ap_south_mumbai', label: 'Mumbai (inventory label)' },
  { id: 'eu_west_frankfurt', label: 'Frankfurt (inventory label)' },
  { id: 'us_east_virginia', label: 'Virginia (inventory label)' },
  { id: 'auto_anycast', label: 'Unspecified region' },
] as const;

const ALLOWED_REGIONS = new Set<string>(STORAGE_REGIONS.map((r) => r.id));

export function normalizeStorageRegion(input?: string | null): string {
  const raw = String(input || '').trim().toLowerCase();
  if (ALLOWED_REGIONS.has(raw)) return raw;
  if (raw.includes('mumbai') || raw.includes('ap-south') || raw.includes('ap_south')) {
    return 'ap_south_mumbai';
  }
  if (raw.includes('frankfurt') || raw.includes('eu-west') || raw.includes('eu_west')) {
    return 'eu_west_frankfurt';
  }
  if (raw.includes('virginia') || raw.includes('us-east') || raw.includes('us_east')) {
    return 'us_east_virginia';
  }
  return 'ap_south_mumbai';
}

export function regionLabel(id?: string | null): string {
  const normalized = normalizeStorageRegion(id);
  return STORAGE_REGIONS.find((r) => r.id === normalized)?.label || 'Unspecified region';
}

export function sanitizeBucketName(raw: string): string | null {
  const name = String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9.-]/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(name) && !/^[a-z0-9]{3,63}$/.test(name)) {
    return null;
  }
  if (name.includes('..') || name.includes('.-') || name.includes('-.')) return null;
  return name;
}

export function sanitizeObjectKey(raw: string): string | null {
  const key = String(raw || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .trim();
  if (!key || key.length > 512) return null;
  if (key.includes('..') || key.includes('\0')) return null;
  if (!/^[A-Za-z0-9._\-/=+@ ()]+$/.test(key)) return null;
  return key;
}

export function platformObjectPath(tenantId: string, bucketName: string, objectKey: string): string {
  return `${tenantId}/${bucketName}/${objectKey}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(digits)} ${units[unit]}`;
}
