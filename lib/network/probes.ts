import dns from 'dns/promises';
import net from 'net';
import { asText } from '@/lib/catalog/names';

export const NETWORK_DESK_KINDS = ['load-balancing', 'spectrum', 'wan', 'network-routes', 'dex'] as const;

export type NetworkDeskKind = (typeof NETWORK_DESK_KINDS)[number];

export type ProbeMode = 'http' | 'dns' | 'tcp';

export type ProbeResult = {
  ok: boolean;
  mode: ProbeMode;
  target: string;
  latencyMs: number;
  probedAt: string;
  detail: string;
  status?: number;
  addresses?: string[];
  error?: string;
};

export type DeskProbeOutcome = {
  probe: ProbeResult;
  origins?: ProbeResult[];
  health: 'healthy' | 'unhealthy' | 'degraded';
};

export type OriginPick = {
  origin: string;
  index: number;
  eligible: string[];
  labeled: string;
};

const PROBE_TIMEOUT_MS = 3000;

export function isNetworkDeskKind(kind: string): kind is NetworkDeskKind {
  return (NETWORK_DESK_KINDS as readonly string[]).includes(kind);
}

function nowIso() {
  return new Date().toISOString();
}

export function blockedHost(host: string): boolean {
  const value = host.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!value) return true;
  if (value === 'localhost' || value.endsWith('.localhost') || value === 'metadata.google.internal' || value.endsWith('.internal')) {
    return true;
  }
  if (value === '::1' || value === '0.0.0.0') return true;
  if (isBlockedIp(value)) return true;
  return false;
}

export function isBlockedIp(ip: string): boolean {
  const value = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!value) return true;
  if (value === '::1' || value === '0.0.0.0') return true;
  if (value.startsWith('127.') || value.startsWith('10.') || value.startsWith('192.168.') || value.startsWith('169.254.')) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(value)) return true;
  if (value.startsWith('fc') || value.startsWith('fd') || value.startsWith('fe80:')) return true;
  const mapped = value.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isBlockedIp(mapped[1]);
  return false;
}

async function resolvedAddresses(host: string): Promise<string[]> {
  const records = await dns.lookup(host, { all: true });
  return records.map((row) => row.address);
}

async function assertPublicTarget(host: string): Promise<{ ok: true; addresses: string[] } | { ok: false; error: string }> {
  if (blockedHost(host)) return { ok: false, error: 'Probe target is not a public host.' };
  if (net.isIP(host)) {
    if (isBlockedIp(host)) return { ok: false, error: 'Probe target resolved to a blocked address.' };
    return { ok: true, addresses: [host] };
  }
  try {
    const addresses = await resolvedAddresses(host);
    if (!addresses.length) return { ok: false, error: 'Hostname did not resolve.' };
    if (addresses.some((address) => isBlockedIp(address))) {
      return { ok: false, error: 'Probe target resolved to a blocked address.' };
    }
    return { ok: true, addresses };
  } catch {
    return { ok: false, error: 'Hostname did not resolve.' };
  }
}

export function parseHttpOrigin(raw: string): { host: string; port: number; href: string } | null {
  const input = String(raw || '').trim();
  if (!input) return null;
  try {
    const url = new URL(input.includes('://') ? input : `http://${input}`);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (!host || blockedHost(host)) return null;
    const port = url.port ? Number(url.port) : url.protocol === 'https:' ? 443 : 80;
    if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
    return { host, port, href: url.toString() };
  } catch {
    return null;
  }
}

export function parseTcpTarget(raw: string, fallbackPort = 443): { host: string; port: number } | null {
  const input = String(raw || '').trim();
  if (!input) return null;
  if (input.includes('://')) {
    const parsed = parseHttpOrigin(input);
    return parsed ? { host: parsed.host, port: parsed.port } : null;
  }
  if (input.startsWith('[')) {
    const close = input.indexOf(']');
    if (close < 0) return null;
    const host = input.slice(1, close);
    const port = input[close + 1] === ':' ? Number(input.slice(close + 2)) : fallbackPort;
    if (!host || blockedHost(host) || !Number.isInteger(port) || port < 1 || port > 65535) return null;
    return { host, port };
  }
  if (input.includes(':') && input.includes('.')) {
    const idx = input.lastIndexOf(':');
    const host = input.slice(0, idx);
    const port = Number(input.slice(idx + 1));
    if (!host || blockedHost(host) || !Number.isInteger(port) || port < 1 || port > 65535) return null;
    return { host, port };
  }
  if (blockedHost(input) || !Number.isInteger(fallbackPort) || fallbackPort < 1 || fallbackPort > 65535) return null;
  return { host: input, port: fallbackPort };
}

function dnsName(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .split('/')[0]
    .split(':')[0]
    .replace(/^\[|\]$/g, '');
}

export async function probeHttp(target: string): Promise<ProbeResult> {
  const started = Date.now();
  const origin = parseHttpOrigin(target);
  const probedAt = nowIso();
  if (!origin) {
    return { ok: false, mode: 'http', target, latencyMs: Date.now() - started, probedAt, detail: 'Probe target must be a public http(s) origin.', error: 'Probe target must be a public http(s) origin.' };
  }
  const allowed = await assertPublicTarget(origin.host);
  if (!allowed.ok) {
    return { ok: false, mode: 'http', target: origin.href, latencyMs: Date.now() - started, probedAt, detail: allowed.error, error: allowed.error };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const res = await fetch(origin.href, { method: 'GET', redirect: 'manual', signal: controller.signal });
    const ok = res.status >= 200 && res.status < 400;
    const detail = `HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ''}`.trim();
    return {
      ok,
      mode: 'http',
      target: origin.href,
      status: res.status,
      latencyMs: Date.now() - started,
      probedAt: nowIso(),
      detail,
      error: ok ? undefined : detail,
    };
  } catch {
    return {
      ok: false,
      mode: 'http',
      target: origin.href,
      status: 0,
      latencyMs: Date.now() - started,
      probedAt: nowIso(),
      detail: 'Origin did not respond.',
      error: 'Origin did not respond.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function probeDns(host: string): Promise<ProbeResult> {
  const started = Date.now();
  const name = dnsName(host);
  const probedAt = nowIso();
  if (!name || blockedHost(name)) {
    return { ok: false, mode: 'dns', target: name || host, latencyMs: Date.now() - started, probedAt, detail: 'DNS target is not a public hostname.', error: 'DNS target is not a public hostname.' };
  }
  try {
    const addresses = await resolvedAddresses(name);
    if (!addresses.length) {
      return { ok: false, mode: 'dns', target: name, latencyMs: Date.now() - started, probedAt, detail: 'Hostname did not resolve.', error: 'Hostname did not resolve.' };
    }
    if (addresses.some((address) => isBlockedIp(address))) {
      return { ok: false, mode: 'dns', target: name, addresses, latencyMs: Date.now() - started, probedAt, detail: 'Hostname resolved to a blocked address.', error: 'Hostname resolved to a blocked address.' };
    }
    return {
      ok: true,
      mode: 'dns',
      target: name,
      addresses,
      latencyMs: Date.now() - started,
      probedAt: nowIso(),
      detail: `DNS ${addresses.join(', ')}`,
    };
  } catch {
    return { ok: false, mode: 'dns', target: name, latencyMs: Date.now() - started, probedAt: nowIso(), detail: 'Hostname did not resolve.', error: 'Hostname did not resolve.' };
  }
}

export async function probeTcp(hostPort: string, fallbackPort = 443): Promise<ProbeResult> {
  const started = Date.now();
  const parsed = parseTcpTarget(hostPort, fallbackPort);
  const probedAt = nowIso();
  if (!parsed) {
    return { ok: false, mode: 'tcp', target: hostPort, latencyMs: Date.now() - started, probedAt, detail: 'TCP origin is not a public host:port.', error: 'TCP origin is not a public host:port.' };
  }
  const allowed = await assertPublicTarget(parsed.host);
  if (!allowed.ok) {
    return { ok: false, mode: 'tcp', target: `${parsed.host}:${parsed.port}`, latencyMs: Date.now() - started, probedAt, detail: allowed.error, error: allowed.error };
  }
  return await new Promise((resolve) => {
    const socket = net.connect({ host: parsed.host, port: parsed.port });
    const done = (result: ProbeResult) => {
      socket.destroy();
      resolve(result);
    };
    const timer = setTimeout(() => {
      done({
        ok: false,
        mode: 'tcp',
        target: `${parsed.host}:${parsed.port}`,
        latencyMs: Date.now() - started,
        probedAt: nowIso(),
        detail: 'TCP connect timed out.',
        error: 'TCP connect timed out.',
      });
    }, PROBE_TIMEOUT_MS);
    socket.on('connect', () => {
      clearTimeout(timer);
      done({
        ok: true,
        mode: 'tcp',
        target: `${parsed.host}:${parsed.port}`,
        latencyMs: Date.now() - started,
        probedAt: nowIso(),
        detail: `TCP connect ${parsed.host}:${parsed.port} succeeded`,
      });
    });
    socket.on('error', () => {
      clearTimeout(timer);
      done({
        ok: false,
        mode: 'tcp',
        target: `${parsed.host}:${parsed.port}`,
        latencyMs: Date.now() - started,
        probedAt: nowIso(),
        detail: 'TCP connect failed.',
        error: 'TCP connect failed.',
      });
    });
  });
}

function joinHealthUrl(origin: string, healthPath: string): string {
  const path = healthPath.startsWith('/') ? healthPath : `/${healthPath || ''}`;
  if (origin.includes('://')) return `${origin.replace(/\/+$/, '')}${path === '/' ? '/' : path}`;
  return `http://${origin.replace(/\/+$/, '')}${path === '/' ? '/' : path}`;
}

export function poolOrigins(metadata: Record<string, unknown>): string[] {
  const pool = asText(metadata.pool, 400);
  const fromPool = pool
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (fromPool.length) return fromPool;
  const host = asText(metadata.hostname, 200);
  return host ? [host] : [];
}

function wanMode(target: string): ProbeMode {
  if (target.includes('://') || target.includes('/')) return 'http';
  if (/:\d+$/.test(target) && target.includes('.')) return 'tcp';
  return 'dns';
}

function routeMode(origin: string): ProbeMode {
  if (origin.includes('://') || origin.includes('/') || origin.includes('.')) return 'http';
  if (origin.includes(':')) return 'tcp';
  return 'http';
}

export function resolveDeskProbe(kind: NetworkDeskKind, metadata: Record<string, unknown>): { mode: ProbeMode; target: string; fallbackPort?: number } | { error: string } {
  if (kind === 'dex') {
    const testKind = asText(metadata.testKind, 20).toLowerCase() || 'http';
    const target = asText(metadata.target, 300);
    if (!target) return { error: 'Save a test target before probing.' };
    if (testKind === 'dns') return { mode: 'dns', target };
    return { mode: 'http', target };
  }
  if (kind === 'load-balancing') {
    const origins = poolOrigins(metadata);
    if (!origins.length) return { error: 'Save a hostname or pool origin before probing.' };
    const path = asText(metadata.healthPath, 120) || '/';
    return { mode: 'http', target: joinHealthUrl(origins[0], path) };
  }
  if (kind === 'spectrum') {
    const origin = asText(metadata.origin, 200);
    if (!origin) return { error: 'Save an origin before probing.' };
    const port = Number(asText(metadata.port, 10) || '443');
    return { mode: 'tcp', target: origin, fallbackPort: Number.isInteger(port) ? port : 443 };
  }
  if (kind === 'wan') {
    const target = asText(metadata.healthTarget, 200);
    if (!target) return { error: 'Save a health target before probing this site.' };
    return { mode: wanMode(target), target };
  }
  const origin = asText(metadata.origin, 200);
  if (!origin) return { error: 'Save an origin before probing this route.' };
  const path = asText(metadata.path, 120);
  if (routeMode(origin) === 'http' && path) return { mode: 'http', target: joinHealthUrl(origin, path) };
  return { mode: routeMode(origin), target: origin };
}

async function runOne(mode: ProbeMode, target: string, fallbackPort?: number): Promise<ProbeResult> {
  if (mode === 'dns') return probeDns(target);
  if (mode === 'tcp') return probeTcp(target, fallbackPort);
  return probeHttp(target);
}

export function healthFromProbes(results: ProbeResult[]): 'healthy' | 'unhealthy' | 'degraded' {
  if (!results.length) return 'unhealthy';
  const okCount = results.filter((row) => row.ok).length;
  if (okCount === results.length) return 'healthy';
  if (okCount === 0) return 'unhealthy';
  return 'degraded';
}

export function probePatch(outcome: DeskProbeOutcome): Record<string, unknown> {
  const probe = outcome.probe;
  const originSummary = (outcome.origins || [])
    .map((row) => `${row.target} ${row.ok ? 'ok' : 'fail'} ${row.detail}`)
    .join('; ');
  return {
    lastProbeAt: probe.probedAt,
    lastProbeStatus: outcome.health,
    lastProbeLatencyMs: String(probe.latencyMs),
    lastProbeDetail: originSummary || probe.detail,
    lastProbeMode: probe.mode,
    lastProbeTarget: probe.target,
    lastProbeHttpStatus: probe.status != null ? String(probe.status) : '',
    lastProbeAddresses: (probe.addresses || []).join(','),
  };
}

export async function runDeskProbe(kind: NetworkDeskKind, metadata: Record<string, unknown>): Promise<DeskProbeOutcome | { error: string }> {
  if (kind === 'load-balancing') {
    const origins = poolOrigins(metadata);
    if (!origins.length) return { error: 'Save a hostname or pool origin before probing.' };
    const path = asText(metadata.healthPath, 120) || '/';
    const results = await Promise.all(origins.map((origin) => probeHttp(joinHealthUrl(origin, path))));
    const health = healthFromProbes(results);
    const first = results[0];
    return {
      health,
      origins: results,
      probe: {
        ...first,
        ok: health === 'healthy',
        detail: results.map((row) => `${row.target} ${row.detail}`).join('; '),
        latencyMs: Math.max(...results.map((row) => row.latencyMs)),
      },
    };
  }
  const spec = resolveDeskProbe(kind, metadata);
  if ('error' in spec) return spec;
  const probe = await runOne(spec.mode, spec.target, spec.fallbackPort);
  if (kind === 'spectrum') {
    const protocol = asText(metadata.protocol, 10).toLowerCase();
    if (protocol === 'udp') {
      probe.detail = `${probe.detail}. UDP is stored on this record; this desk probes the origin port with a TCP connect.`;
    }
  }
  if (kind === 'dex' && asText(metadata.testKind, 20).toLowerCase() === 'path') {
    probe.detail = `${probe.detail}. Path tests run an HTTP GET of the saved target from this deployment.`;
  }
  return { probe, health: probe.ok ? 'healthy' : 'unhealthy' };
}

export function pickPoolOrigin(metadata: Record<string, unknown>): OriginPick | { error: string } {
  const origins = poolOrigins(metadata);
  if (!origins.length) return { error: 'Save a pool origin before picking.' };
  const healthy = new Set<string>();
  const raw = asText(metadata.lastProbeOrigins, 2000);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Array<{ target?: string; ok?: boolean }>;
      if (Array.isArray(parsed)) {
        for (const row of parsed) {
          if (row?.ok && row.target) healthy.add(String(row.target));
        }
      }
    } catch {
      /* stored probe JSON is ignored when it cannot be parsed */
    }
  }
  const eligible = healthy.size
    ? origins.filter((origin) => [...healthy].some((target) => target.includes(origin.replace(/^https?:\/\//, '').split('/')[0])))
    : origins;
  const choices = eligible.length ? eligible : origins;
  const lastRaw = asText(metadata.lastPickIndex, 10);
  const lastIndex = lastRaw === '' ? -1 : Number(lastRaw);
  const nextIndex = Number.isInteger(lastIndex) ? (lastIndex + 1) % choices.length : 0;
  return {
    origin: choices[nextIndex],
    index: nextIndex,
    eligible: choices,
    labeled: 'In-process origin picker for this deployment only. It names the next origin and does not terminate TLS or shift public traffic.',
  };
}

export function serializeOriginProbes(results: ProbeResult[]): string {
  return JSON.stringify(results.map((row) => ({ target: row.target, ok: row.ok, detail: row.detail, status: row.status ?? null })));
}
