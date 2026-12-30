/**
 * Conflict-free merges for desk records on this deployment.
 * Registers use last-write-wins with a revision clock.
 * Sets use observed-remove. Counters use grow-only increments.
 */

export type LwwRegister<T> = {
  value: T;
  revision: number;
  actor: string;
  updatedAt: string;
};

export type OrSet = {
  adds: Record<string, number>;
  removes: Record<string, number>;
};

export type GCounter = Record<string, number>;

export function lww<T>(left: LwwRegister<T>, right: LwwRegister<T>): LwwRegister<T> {
  if (right.revision > left.revision) return right;
  if (right.revision < left.revision) return left;
  if (right.updatedAt > left.updatedAt) return right;
  if (right.updatedAt < left.updatedAt) return left;
  return right.actor >= left.actor ? right : left;
}

export function mergeOrSet(left: OrSet, right: OrSet): OrSet {
  const adds = { ...left.adds };
  const removes = { ...left.removes };
  for (const [key, rev] of Object.entries(right.adds)) {
    adds[key] = Math.max(adds[key] || 0, rev);
  }
  for (const [key, rev] of Object.entries(right.removes)) {
    removes[key] = Math.max(removes[key] || 0, rev);
  }
  return { adds, removes };
}

export function orSetValues(set: OrSet): string[] {
  return Object.keys(set.adds)
    .filter((key) => (set.adds[key] || 0) > (set.removes[key] || 0))
    .sort();
}

export function mergeGCounter(left: GCounter, right: GCounter): GCounter {
  const next = { ...left };
  for (const [actor, value] of Object.entries(right)) {
    next[actor] = Math.max(next[actor] || 0, value);
  }
  return next;
}

export function gCounterValue(counter: GCounter): number {
  return Object.values(counter).reduce((sum, value) => sum + value, 0);
}

export function mergeMetadata(
  local: Record<string, unknown>,
  remote: Record<string, unknown>,
  localRev: number,
  remoteRev: number,
  actor: string
): Record<string, unknown> {
  const keys = new Set([...Object.keys(local), ...Object.keys(remote)]);
  const merged: Record<string, unknown> = {};
  for (const key of keys) {
    const winner = lww(
      { value: local[key], revision: localRev, actor: 'local', updatedAt: '' },
      { value: remote[key], revision: remoteRev, actor, updatedAt: '' }
    );
    if (winner.value !== undefined) merged[key] = winner.value;
  }
  return merged;
}

export function nextRevision(current: number | null | undefined): number {
  return Math.max(1, Number(current) || 0) + 1;
}
