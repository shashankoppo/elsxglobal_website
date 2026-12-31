/** Shared compare-spec extraction so compare and product pages read the same plan features. */

export const PLAN_SPEC_ROWS: Array<{ label: string; pattern: RegExp }> = [
  { label: 'CPU', pattern: /\bvCPU\b/i },
  { label: 'Memory', pattern: /\bRAM\b/i },
  { label: 'Storage', pattern: /\d+\s*(GB|TB).*(NVMe|SSD)|(NVMe|SSD).*\d+/i },
  { label: 'Bandwidth', pattern: /\d+\s*(GB|TB).*bandwidth|bandwidth.*\d+/i },
  { label: 'Websites', pattern: /^\d+\s+websites?$/i },
  { label: 'Mailboxes', pattern: /^\d+\s+mailboxes$/i },
];

export function planSpecValue(features: string[], pattern: RegExp): string | null {
  return features.find((feature) => pattern.test(feature)) ?? null;
}

export function isAddonFeature(feature: string): boolean {
  return /add-on|available separately/i.test(feature);
}
