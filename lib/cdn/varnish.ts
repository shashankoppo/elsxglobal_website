/** Optional Varnish cache in front of a stored origin. Not a global PoP fleet. */

import { envUrl, probeHttp } from '@/lib/oss/probe';

export function varnishUrl(): string {
  return envUrl('VARNISH_URL') || envUrl('NGINX_CACHE_URL');
}

export async function varnishReady(): Promise<boolean> {
  const base = varnishUrl();
  if (!base) return false;
  return probeHttp(base);
}

export async function fetchThroughVarnish(input: {
  origin: URL;
  path: string;
  request: Request;
}): Promise<Response | null> {
  const base = varnishUrl();
  if (!base || !(await varnishReady())) return null;
  const target = new URL(input.path.replace(/^\//, ''), `${base}/`);
  try {
    return await fetch(target, {
      method: input.request.method,
      headers: {
        Accept: input.request.headers.get('accept') || '*/*',
        'X-Vault-Origin': input.origin.origin,
        Host: input.origin.host,
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return null;
  }
}
