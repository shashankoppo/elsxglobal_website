import type { AlertComparator } from '@/lib/alerts/types';

export function compareThreshold(observed: number, comparator: AlertComparator, threshold: number): boolean {
  if (!Number.isFinite(observed) || !Number.isFinite(threshold)) return false;
  switch (comparator) {
    case 'gte':
      return observed >= threshold;
    case 'gt':
      return observed > threshold;
    case 'lte':
      return observed <= threshold;
    case 'lt':
      return observed < threshold;
    case 'eq':
      return observed === threshold;
    default:
      return false;
  }
}

export function inCooldown(lastFiredAt: string | null, cooldownSeconds: number, now = Date.now()): boolean {
  if (!lastFiredAt) return false;
  const fired = Date.parse(lastFiredAt);
  if (!Number.isFinite(fired)) return false;
  return now - fired < Math.max(60, cooldownSeconds) * 1000;
}
