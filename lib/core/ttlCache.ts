/**
 * Process-local TTL cache with single-flight loading.
 * A failed refresh keeps serving the last good value.
 */
export function ttlCache<T>(load: () => Promise<T>, ttlMs: number): () => Promise<T> {
  let value: { data: T; at: number } | null = null;
  let inflight: Promise<T> | null = null;
  return () => {
    if (value && Date.now() - value.at < ttlMs) return Promise.resolve(value.data);
    if (!inflight) {
      inflight = load()
        .then((data) => {
          value = { data, at: Date.now() };
          return data;
        })
        .catch((err) => {
          if (value) return value.data;
          throw err;
        })
        .finally(() => {
          inflight = null;
        });
    }
    return inflight;
  };
}
