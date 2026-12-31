/** Probe minify and gzip headers on this deployment's /c/ and /p/ responses. */

export type SpeedProbeTarget = {
  path: string;
  surface: 'cdn' | 'pages';
  name: string;
};

export type SpeedProbeResult = {
  path: string;
  surface: 'cdn' | 'pages';
  name: string;
  status: number;
  contentType: string;
  minifyHeader: string | null;
  compressionHeader: string | null;
  contentEncoding: string | null;
  cacheHeader: string | null;
  bodyBytes: number;
  htmlLooksMinified: boolean | null;
  probedAt: string;
  error: string | null;
};

export function sanitizeSpeedProbePath(raw: unknown): SpeedProbeTarget | null {
  const input = String(raw || '').trim();
  if (!input || input.includes('://') || input.includes('\\') || input.includes('..') || input.includes('\0')) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(input.startsWith('/') ? input : `/${input}`, 'http://speed.local');
  } catch {
    return null;
  }
  if (parsed.origin !== 'http://speed.local') return null;
  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const surface = parts[0] === 'c' ? 'cdn' : parts[0] === 'p' ? 'pages' : null;
  if (!surface) return null;
  const name = decodeURIComponent(parts[1] || '').trim();
  if (!name) return null;
  if (surface === 'pages' && !/^[a-z0-9][a-z0-9-]{0,62}$/i.test(name)) return null;
  if (surface === 'cdn' && (name.length < 2 || name.length > 80 || /[\0\r\n<>/\\]/.test(name))) return null;
  const path = `${parsed.pathname}${parsed.search}`;
  return { path, surface, name };
}

export function htmlLooksMinified(contentType: string, body: string): boolean | null {
  if (!/text\/html/i.test(contentType)) return null;
  return !/>\s+</.test(body);
}

export function inspectSpeedHeaders(headers: Headers): {
  minifyHeader: string | null;
  compressionHeader: string | null;
  contentEncoding: string | null;
  cacheHeader: string | null;
  contentType: string;
} {
  return {
    minifyHeader: headers.get('x-vault-minify'),
    compressionHeader: headers.get('x-vault-compression'),
    contentEncoding: headers.get('content-encoding'),
    cacheHeader: headers.get('x-vault-cache'),
    contentType: headers.get('content-type') || '',
  };
}

export async function probeSpeedPath(input: {
  origin: string;
  target: SpeedProbeTarget;
  cookie?: string | null;
}): Promise<SpeedProbeResult> {
  const probedAt = new Date().toISOString();
  const url = new URL(input.target.path, input.origin.endsWith('/') ? input.origin : `${input.origin}/`);
  if (url.origin !== new URL(input.origin).origin) {
    return {
      path: input.target.path,
      surface: input.target.surface,
      name: input.target.name,
      status: 0,
      contentType: '',
      minifyHeader: null,
      compressionHeader: null,
      contentEncoding: null,
      cacheHeader: null,
      bodyBytes: 0,
      htmlLooksMinified: null,
      probedAt,
      error: 'Probe path must stay on this deployment.',
    };
  }
  try {
    const headers: Record<string, string> = {
      Accept: 'text/html, text/css, application/javascript;q=0.9, */*;q=0.8',
      'Accept-Encoding': 'gzip',
    };
    if (input.cookie) headers.Cookie = input.cookie;
    const response = await fetch(url, {
      method: 'GET',
      headers,
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    const inspected = inspectSpeedHeaders(response.headers);
    const body = Buffer.from(await response.arrayBuffer());
    const text = /text\/html|text\/css|javascript|json/i.test(inspected.contentType)
      ? body.toString('utf8')
      : '';
    return {
      path: input.target.path,
      surface: input.target.surface,
      name: input.target.name,
      status: response.status,
      contentType: inspected.contentType,
      minifyHeader: inspected.minifyHeader,
      compressionHeader: inspected.compressionHeader,
      contentEncoding: inspected.contentEncoding,
      cacheHeader: inspected.cacheHeader,
      bodyBytes: body.length,
      htmlLooksMinified: text ? htmlLooksMinified(inspected.contentType, text) : null,
      probedAt,
      error: null,
    };
  } catch {
    return {
      path: input.target.path,
      surface: input.target.surface,
      name: input.target.name,
      status: 0,
      contentType: '',
      minifyHeader: null,
      compressionHeader: null,
      contentEncoding: null,
      cacheHeader: null,
      bodyBytes: 0,
      htmlLooksMinified: null,
      probedAt,
      error: 'The /c/ or /p/ response could not be reached on this deployment.',
    };
  }
}
