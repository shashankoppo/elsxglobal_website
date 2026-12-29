/** Short-lived shared cache for anonymous, read-only browser requests. */
const entries = new Map<string, { at: number; promise: Promise<unknown> }>();

export function cachedPublicJson<T>(url: string, ttlMs = 30_000): Promise<T> {
  const hit = entries.get(url);
  if (hit && Date.now() - hit.at < ttlMs) return hit.promise as Promise<T>;
  const promise = fetch(url).then((res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json() as Promise<T>;
  });
  entries.set(url, { at: Date.now(), promise });
  promise.catch(() => {
    if (entries.get(url)?.promise === promise) entries.delete(url);
  });
  return promise;
}
