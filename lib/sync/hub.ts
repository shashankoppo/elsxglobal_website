export type LiveSyncEvent = {
  id?: string | null;
  channel: string;
  eventType: string;
  recordId?: string | null;
  userId?: string | null;
  revision?: number;
  payload?: Record<string, unknown>;
  at: string;
};

type Listener = (event: LiveSyncEvent) => void;

const listeners = new Map<string, Set<Listener>>();

export function publishLive(event: LiveSyncEvent): void {
  const keys = new Set<string>(['*']);
  if (event.userId) keys.add(event.userId);
  for (const key of keys) {
    const set = listeners.get(key);
    if (!set) continue;
    for (const listener of set) {
      try {
        listener(event);
      } catch {
        /* a broken subscriber must not block others */
      }
    }
  }
}

export function subscribeLive(userId: string, listener: Listener): () => void {
  const set = listeners.get(userId) || new Set<Listener>();
  set.add(listener);
  listeners.set(userId, set);
  return () => {
    set.delete(listener);
    if (!set.size) listeners.delete(userId);
  };
}
