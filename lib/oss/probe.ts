/** Short HTTP probe used by OSS adapters. Fail closed on timeout or network error. */

export async function probeHttp(url: string, timeoutMs = 2000): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'GET', signal: controller.signal, cache: 'no-store' });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function envUrl(name: string): string {
  return String(process.env[name] || '')
    .trim()
    .replace(/\/+$/, '');
}
