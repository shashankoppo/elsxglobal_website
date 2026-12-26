/**
 * Plan feature lists arrive from Postgres as arrays, JSON strings, or
 * double-encoded JSON strings. UI code must always receive string[].
 */

export function normalizePlanFeatures(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item)).filter(Boolean);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[') || trimmed.startsWith('"')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed !== value) return normalizePlanFeatures(parsed);
      } catch {
        // fall through to newline split
      }
    }
    return trimmed.split('\n').map((line) => line.trim()).filter(Boolean);
  }
  return [];
}
