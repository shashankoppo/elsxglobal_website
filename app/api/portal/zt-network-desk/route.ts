export const dynamic = 'force-dynamic';

import dns from 'dns/promises';
import net from 'net';
import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/supabase/auth-helpers';
import { err, ok } from '@/lib/core/api-response';
import { asRecord, asText, sanitizeCatalogName } from '@/lib/catalog/names';
import {
  createCatalogResource,
  deleteCatalogResource,
  executeCatalogAction,
  listCatalogResources,
} from '@/lib/catalog/runtime';
import { withDeskEvents } from '@/lib/bus/wrapDesk';
import { getStoredObject } from '@/lib/storage/objectStore';

const KINDS = new Set([
  'gateway',
  'dex',
  'casb',
  'dlp',
  'browser-isolation',
  'load-balancing',
  'spectrum',
  'wan',
  'network-routes',
]);

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const PHONE_RE = /\+?\d[\d\s().-]{8,}\d/g;
const CARD_RE = /\b(?:\d[ -]*?){13,19}\b/g;
const TEXT_OBJECT_RE = /\.(txt|json|csv|md|html|js|xml|log|yml|yaml)$/i;
const SKIP_META = new Set([
  'lastFindings',
  'lastScanAt',
  'lastScanSources',
  'lastProbeAt',
  'lastProbeStatus',
  'lastProbeLatencyMs',
  'lastProbeDetail',
  'lastInspectAt',
  'lastInspectDetail',
  'hash',
  'secretHash',
  'value',
]);

type Resource = {
  id: string;
  kind: string;
  name: string;
  status: string;
  environment: string | null;
  metadata: Record<string, unknown>;
  revision: number;
  created_at: string;
  updated_at: string;
};

type EventRow = {
  id: string;
  action: string;
  outcome: string;
  detail: string;
  created_at: string;
};

type Store = {
  resources: Resource[];
  events: EventRow[];
};

type ScanSource = { source: string; name: string; text: string };

type Finding = { source: string; name: string; matcher: string; snippet: string };

const memory = globalThis as unknown as { __vhZtNetworkDesk?: Map<string, Store> };

function storeFor(userId: string): Store {
  if (!memory.__vhZtNetworkDesk) memory.__vhZtNetworkDesk = new Map();
  const existing = memory.__vhZtNetworkDesk.get(userId);
  if (existing) return existing;
  const next: Store = { resources: [], events: [] };
  memory.__vhZtNetworkDesk.set(userId, next);
  return next;
}

function nowIso() {
  return new Date().toISOString();
}

function blockedHost(host: string): boolean {
  const value = host.trim().toLowerCase();
  if (!value) return true;
  if (value === 'metadata.google.internal' || value.endsWith('.internal')) return true;
  if (value === '169.254.169.254' || value.startsWith('169.254.')) return true;
  return false;
}

function parseOrigin(raw: string): { host: string; port: number; href: string } | null {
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

function hostFromTarget(raw: string): string {
  const input = String(raw || '').trim();
  if (!input) return '';
  try {
    const url = new URL(input.includes('://') ? input : `http://${input}`);
    return url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  } catch {
    return input.replace(/^https?:\/\//, '').split('/')[0].split(':')[0].toLowerCase();
  }
}

async function probeHttp(target: string): Promise<Record<string, unknown>> {
  const started = Date.now();
  const origin = parseOrigin(target);
  if (!origin) return { ok: false, error: 'Probe target must be an http(s) origin.' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(origin.href, { method: 'GET', redirect: 'manual', signal: controller.signal });
    return {
      ok: res.status >= 200 && res.status < 400,
      status: res.status,
      latencyMs: Date.now() - started,
      probedAt: nowIso(),
    };
  } catch {
    return { ok: false, status: 0, latencyMs: Date.now() - started, probedAt: nowIso(), error: 'Origin did not respond.' };
  } finally {
    clearTimeout(timer);
  }
}

async function probeDns(host: string): Promise<Record<string, unknown>> {
  const started = Date.now();
  const name = host.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
  if (!name || blockedHost(name)) return { ok: false, error: 'DNS target is not a public hostname.' };
  try {
    const records = await dns.lookup(name, { all: true });
    return {
      ok: records.length > 0,
      addresses: records.map((row) => row.address),
      latencyMs: Date.now() - started,
      probedAt: nowIso(),
    };
  } catch {
    return { ok: false, latencyMs: Date.now() - started, probedAt: nowIso(), error: 'Hostname did not resolve.' };
  }
}

async function probeTcp(hostPort: string): Promise<Record<string, unknown>> {
  const started = Date.now();
  const raw = hostPort.trim();
  let host = raw;
  let port = 443;
  if (raw.includes('://')) {
    const parsed = parseOrigin(raw);
    if (!parsed) return { ok: false, error: 'TCP origin is not a host:port.' };
    host = parsed.host;
    port = parsed.port;
  } else if (raw.includes(':')) {
    const idx = raw.lastIndexOf(':');
    host = raw.slice(0, idx);
    port = Number(raw.slice(idx + 1));
  }
  if (!host || blockedHost(host) || !Number.isInteger(port) || port < 1 || port > 65535) {
    return { ok: false, error: 'TCP origin is not a host:port.' };
  }
  return await new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const done = (result: Record<string, unknown>) => {
      socket.destroy();
      resolve(result);
    };
    const timer = setTimeout(() => done({ ok: false, latencyMs: Date.now() - started, probedAt: nowIso(), error: 'TCP connect timed out.' }), 3000);
    socket.on('connect', () => {
      clearTimeout(timer);
      done({ ok: true, latencyMs: Date.now() - started, probedAt: nowIso() });
    });
    socket.on('error', () => {
      clearTimeout(timer);
      done({ ok: false, latencyMs: Date.now() - started, probedAt: nowIso(), error: 'TCP connect failed.' });
    });
  });
}

function healthLabel(probe: Record<string, unknown>): string {
  if (probe.ok === true) return 'healthy';
  if (probe.ok === false) return 'unhealthy';
  return '';
}

function writeMemoryEvent(userId: string, action: string, detail: string) {
  storeFor(userId).events.unshift({
    id: crypto.randomUUID(),
    action,
    outcome: 'saved',
    detail: detail.slice(0, 300),
    created_at: nowIso(),
  });
  storeFor(userId).events = storeFor(userId).events.slice(0, 80);
}

async function listRows(
  supabase: Parameters<typeof listCatalogResources>[0],
  userId: string,
  kind: string,
): Promise<{ adapter: 'catalog' | 'in-process'; resources: Resource[] }> {
  const listed = await listCatalogResources(supabase, userId, kind);
  if (!listed.error) {
    return {
      adapter: 'catalog',
      resources: ((listed.data || []) as Resource[]).map((row) => ({
        ...row,
        metadata: asRecord(row.metadata),
      })),
    };
  }
  return {
    adapter: 'in-process',
    resources: storeFor(userId).resources.filter((row) => row.kind === kind),
  };
}

async function listEvents(
  supabase: Parameters<typeof listCatalogResources>[0],
  userId: string,
  kind: string,
  adapter: 'catalog' | 'in-process',
): Promise<EventRow[]> {
  if (adapter === 'in-process') {
    return storeFor(userId).events;
  }
  const { data } = await supabase
    .from('cloud_catalog_events')
    .select('id, action, outcome, detail, created_at')
    .eq('user_id', userId)
    .eq('kind', kind)
    .order('created_at', { ascending: false })
    .limit(50);
  return (data || []) as EventRow[];
}

async function saveMetadata(
  supabase: Parameters<typeof listCatalogResources>[0],
  userId: string,
  kind: string,
  id: string,
  adapter: 'catalog' | 'in-process',
  patch: Record<string, unknown>,
  status?: string,
) {
  if (adapter === 'catalog') {
    let last: Awaited<ReturnType<typeof executeCatalogAction>> | null = null;
    for (const [key, value] of Object.entries(patch)) {
      last = await executeCatalogAction(supabase, userId, {
        kind,
        id,
        action: 'settings',
        payload: { key, value: typeof value === 'string' ? value : JSON.stringify(value) },
      });
      if ('error' in last && last.error) return last;
    }
    if (status === 'disabled') last = await executeCatalogAction(supabase, userId, { kind, id, action: 'disable' });
    if (status === 'recorded') last = await executeCatalogAction(supabase, userId, { kind, id, action: 'enable' });
    return last || { error: 'The desk action was not saved.', status: 503 as const };
  }
  const row = storeFor(userId).resources.find((item) => item.id === id && item.kind === kind);
  if (!row) return { error: 'That record is not on this desk.', status: 404 as const };
  row.metadata = { ...row.metadata, ...patch };
  if (status) row.status = status;
  row.revision += 1;
  row.updated_at = nowIso();
  writeMemoryEvent(userId, 'save', `Updated ${row.name}`);
  return { resource: row };
}

function probeTarget(kind: string, metadata: Record<string, unknown>): { mode: 'http' | 'dns' | 'tcp'; target: string } | null {
  if (kind === 'gateway') {
    const mode = asText(metadata.policyMode, 20).toLowerCase() || 'dns';
    const match = asText(metadata.match, 300);
    if (!match) return null;
    if (mode === 'http') return { mode: 'http', target: match };
    if (mode === 'network') {
      if (match.includes(':') && /\d+$/.test(match.split(':').pop() || '')) return { mode: 'tcp', target: match };
      return { mode: 'dns', target: match };
    }
    return { mode: 'dns', target: match };
  }
  if (kind === 'dex') {
    const testKind = asText(metadata.testKind, 20) || 'http';
    const target = asText(metadata.target, 300);
    if (!target) return null;
    if (testKind === 'dns') return { mode: 'dns', target };
    return { mode: 'http', target };
  }
  if (kind === 'load-balancing') {
    const host = asText(metadata.hostname, 200);
    const pool = asText(metadata.pool, 400).split(',')[0]?.trim();
    const path = asText(metadata.healthPath, 120) || '/';
    const origin = pool || host;
    if (!origin) return null;
    const joined = origin.includes('://') ? `${origin.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}` : `http://${origin.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
    return { mode: 'http', target: joined };
  }
  if (kind === 'spectrum') {
    const origin = asText(metadata.origin, 200);
    if (!origin) return null;
    return { mode: 'tcp', target: origin };
  }
  if (kind === 'wan') {
    const site = asText(metadata.healthTarget || metadata.site, 200);
    if (!site || !/[.:]/.test(site)) return null;
    return site.includes(':') && !site.includes('.') ? null : { mode: site.includes('://') || site.includes('/') ? 'http' : 'dns', target: site };
  }
  if (kind === 'network-routes') {
    const origin = asText(metadata.origin, 200);
    if (!origin) return null;
    return { mode: origin.includes(':') && !origin.includes('.') ? 'tcp' : 'http', target: origin.includes('://') || origin.includes('.') ? origin : origin };
  }
  return null;
}

async function runProbe(kind: string, metadata: Record<string, unknown>) {
  if (kind === 'browser-isolation' || kind === 'casb' || kind === 'dlp') {
    return { error: 'This desk does not run an isolate, scanner, or health stamp. Use scan or policy records.', status: 400 as const };
  }
  const spec = probeTarget(kind, metadata);
  if (!spec) return { error: 'Save an origin, hostname, or test target before probing.', status: 400 as const };
  if (spec.mode === 'dns') return { probe: await probeDns(spec.target) };
  if (spec.mode === 'tcp') return { probe: await probeTcp(spec.target) };
  return { probe: await probeHttp(spec.target) };
}

function gatewayMatches(mode: string, match: string, target: string): boolean {
  const needle = match.trim().toLowerCase();
  const hay = target.trim().toLowerCase();
  if (!needle || !hay) return false;
  if (mode === 'dns' || mode === 'network') {
    const host = hostFromTarget(target);
    const matchHost = hostFromTarget(match);
    if (!host || !matchHost) return hay.includes(needle);
    return host === matchHost || host.endsWith(`.${matchHost}`) || host.includes(matchHost);
  }
  return hay.includes(needle);
}

function luhnOk(digits: string): boolean {
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function collectMatches(text: string, matcher: string): string[] {
  const hay = text.slice(0, 64000);
  const key = matcher.trim().toLowerCase();
  const hits: string[] = [];
  const push = (value: string) => {
    const snippet = value.trim().slice(0, 40);
    if (snippet && hits.length < 20) hits.push(snippet);
  };
  if (!key || key === 'pii' || key === 'email') {
    for (const found of hay.match(EMAIL_RE) || []) push(found);
  }
  if (!key || key === 'pii' || key === 'phone') {
    for (const found of hay.match(PHONE_RE) || []) push(found);
  }
  if (!key || key === 'pii' || key === 'card' || key === 'pan') {
    for (const found of hay.match(CARD_RE) || []) {
      const digits = found.replace(/\D/g, '');
      if (luhnOk(digits)) push(found);
    }
  }
  if (key && key !== 'pii' && key !== 'email' && key !== 'phone' && key !== 'card' && key !== 'pan') {
    const lower = hay.toLowerCase();
    let from = 0;
    while (hits.length < 20) {
      const at = lower.indexOf(key, from);
      if (at < 0) break;
      push(hay.slice(at, at + key.length));
      from = at + key.length;
    }
  }
  return hits;
}

function flattenMeta(metadata: Record<string, unknown>): string {
  return Object.entries(metadata)
    .filter(([key]) => !SKIP_META.has(key))
    .map(([key, value]) => `${key} ${typeof value === 'string' ? value : JSON.stringify(value)}`)
    .join('\n');
}

async function collectStoredTexts(
  supabase: Parameters<typeof listCatalogResources>[0],
  userId: string,
  tenantId: string,
  appFilter: string,
): Promise<ScanSource[]> {
  const sources: ScanSource[] = [];
  const want = (app: string) => !appFilter || appFilter === 'all' || appFilter === app;
  const push = (source: string, name: string, text: string) => {
    if (sources.length >= 200) return;
    const trimmed = String(text || '').slice(0, 64000);
    if (!trimmed) return;
    sources.push({ source, name: name.slice(0, 120), text: trimmed });
  };

  if (want('catalog') || want('all')) {
    const { data } = await supabase
      .from('cloud_catalog_resources')
      .select('kind, name, metadata')
      .eq('user_id', userId)
      .limit(120);
    for (const row of data || []) {
      if (String(row.kind) === 'secrets') {
        push('catalog', `${row.kind}/${row.name}`, String(row.name || ''));
        continue;
      }
      push('catalog', `${row.kind}/${row.name}`, `${row.name}\n${flattenMeta(asRecord(row.metadata))}`);
    }
    const { data: state } = await supabase
      .from('cloud_catalog_state')
      .select('state_key, state_value')
      .eq('user_id', userId)
      .limit(80);
    for (const row of state || []) {
      push('catalog-state', String(row.state_key || 'state'), String(row.state_value || ''));
    }
  }

  if (want('kv')) {
    const { data: namespaces } = await supabase.from('cloud_kv_namespaces').select('id, name').eq('user_id', userId).limit(40);
    const ids = (namespaces || []).map((row) => row.id);
    if (ids.length) {
      const { data: entries } = await supabase
        .from('cloud_kv_entries')
        .select('namespace_id, key, value')
        .in('namespace_id', ids)
        .limit(120);
      const names = new Map((namespaces || []).map((row) => [row.id, row.name]));
      for (const row of entries || []) {
        push('kv', `${names.get(row.namespace_id) || 'kv'}/${row.key}`, String(row.value || ''));
      }
    }
  }

  if (want('workers')) {
    const { data } = await supabase
      .from('cloud_workers')
      .select('name, script_code, tenant_id')
      .limit(40);
    const ownedWorkers = (data || []).filter((row) => {
      const owner = String(row.tenant_id || '');
      return !owner || owner === tenantId || owner === userId;
    });
    for (const row of ownedWorkers) {
      push('workers', String(row.name || 'worker'), String(row.script_code || ''));
    }
  }

  if (want('pages')) {
    const { data } = await supabase
      .from('cloud_pages_projects')
      .select('name, git_repo, domain, branch')
      .eq('user_id', userId)
      .limit(40);
    for (const row of data || []) {
      push('pages', String(row.name || 'pages'), `${row.name || ''} ${row.git_repo || ''} ${row.domain || ''} ${row.branch || ''}`);
    }
  }

  if (want('mail')) {
    const { data } = await supabase
      .from('email_accounts')
      .select('local_part, domain, forward_to')
      .eq('user_id', userId)
      .limit(80);
    for (const row of data || []) {
      push('mail', `${row.local_part}@${row.domain}`, `${row.local_part}@${row.domain} ${row.forward_to || ''}`);
    }
  }

  if (want('storage')) {
    const { data: bucketRows } = await supabase
      .from('cloud_storage_buckets')
      .select('id, name, public_access, tenant_id')
      .limit(40);
    const buckets = (bucketRows || []).filter((row) => {
      const owner = String(row.tenant_id || '');
      return !owner || owner === tenantId || owner === userId;
    });
    for (const bucket of buckets || []) {
      push('storage', String(bucket.name), `${bucket.name} public_access=${bucket.public_access === true ? 'true' : 'false'}`);
      const { data: objects } = await supabase
        .from('cloud_storage_objects')
        .select('object_key, content_type, size_bytes')
        .eq('bucket_id', bucket.id)
        .limit(30);
      for (const object of objects || []) {
        push('storage-key', `${bucket.name}/${object.object_key}`, String(object.object_key || ''));
        const type = String(object.content_type || '');
        const key = String(object.object_key || '');
        const size = Number(object.size_bytes) || 0;
        const textual = type.startsWith('text/') || type.includes('json') || type.includes('javascript') || TEXT_OBJECT_RE.test(key);
        if (!textual || size > 65536) continue;
        const stored = await getStoredObject({
          supabase: supabase as unknown as Parameters<typeof getStoredObject>[0]['supabase'],
          tenantId: String(bucket.tenant_id || tenantId),
          bucketName: String(bucket.name),
          objectKey: key,
        }).catch(() => ({ ok: false as const, message: 'unread' }));
        if (stored.ok) push('storage-object', `${bucket.name}/${key}`, stored.body.toString('utf8').slice(0, 64000));
      }
    }
  }

  return sources;
}

async function runLocalScan(
  supabase: Parameters<typeof listCatalogResources>[0],
  userId: string,
  tenantId: string,
  kind: string,
  metadata: Record<string, unknown>,
): Promise<{ findings: Finding[]; sources: number; matcher: string }> {
  const appFilter = kind === 'casb' ? asText(metadata.app, 40).toLowerCase() || 'all' : 'all';
  const matcher =
    kind === 'dlp'
      ? asText(metadata.match, 80) || asText(metadata.profile, 80) || 'pii'
      : asText(metadata.finding, 80) || asText(metadata.app, 80) || 'public';
  const sources = await collectStoredTexts(supabase, userId, tenantId, kind === 'casb' ? appFilter : 'all');
  const findings: Finding[] = [];

  if (kind === 'casb' && (appFilter === 'storage' || appFilter === 'all')) {
    const { data: buckets } = await supabase
      .from('cloud_storage_buckets')
      .select('name, public_access, tenant_id')
      .limit(40);
    for (const bucket of buckets || []) {
      const owner = String(bucket.tenant_id || '');
      if (owner && owner !== tenantId && owner !== userId) continue;
      if (bucket.public_access === true) {
        findings.push({
          source: 'storage',
          name: String(bucket.name),
          matcher: 'public-bucket',
          snippet: 'public_access=true',
        });
      }
    }
  }

  for (const item of sources) {
    if (findings.length >= 40) break;
    const hits = collectMatches(item.text, matcher);
    for (const snippet of hits) {
      findings.push({ source: item.source, name: item.name, matcher, snippet });
      if (findings.length >= 40) break;
    }
  }

  return { findings, sources: sources.length, matcher };
}

function capabilitiesFor(kind: string) {
  if (kind === 'gateway') {
    return {
      dnsHttpProbe: true,
      deskInspect: true,
      liveEdgeEnforce: true,
      networkFirewall: false,
      isolateFleet: false,
    };
  }
  if (kind === 'casb' || kind === 'dlp') {
    return { localScan: true, saasScannerFleet: false, isolateFleet: false };
  }
  if (kind === 'browser-isolation') {
    return { policyOnly: true, isolateFleet: false, launchControls: false, sessions: false };
  }
  return { probe: true };
}

async function deskGet(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const kind = String(new URL(req.url).searchParams.get('kind') || '');
  if (!KINDS.has(kind)) return err('BAD_REQUEST', 'Unknown desk.', { status: 400 });
  try {
    const listed = await listRows(auth.supabase, auth.userId, kind);
    const events = await listEvents(auth.supabase, auth.userId, kind, listed.adapter);
    return ok({
      kind,
      adapter: listed.adapter,
      catalogConnected: listed.adapter === 'catalog',
      resources: listed.resources,
      events,
      capabilities: capabilitiesFor(kind),
    });
  } catch {
    return err('UNAVAILABLE', 'This desk could not be loaded.', { status: 503 });
  }
}

async function deskPost(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });
  const kind = String(body.kind || '');
  if (!KINDS.has(kind)) return err('BAD_REQUEST', 'Unknown desk.', { status: 400 });
  const action = String(body.action || 'create');
  const listed = await listRows(auth.supabase, auth.userId, kind);
  const adapter = listed.adapter;

  try {
    if (action === 'create') {
      const name = sanitizeCatalogName(body.name);
      if (!name) return err('BAD_REQUEST', 'Name must be 2–63 characters of letters, numbers, or hyphens.', { status: 400 });
      const metadata = asRecord(body.metadata);
      if (adapter === 'catalog') {
        const created = await createCatalogResource(auth.supabase, auth.userId, {
          kind,
          name,
          environment: asText(body.environment, 40) || null,
          metadata,
        });
        if ('error' in created && created.error) return err(created.status === 409 ? 'CONFLICT' : 'BAD_REQUEST', created.error, { status: created.status || 400 });
        return ok({ resource: created.resource, adapter });
      }
      if (storeFor(auth.userId).resources.some((row) => row.kind === kind && row.name === name)) {
        return err('CONFLICT', 'That name is already on this desk.', { status: 409 });
      }
      const resource: Resource = {
        id: crypto.randomUUID(),
        kind,
        name,
        status: 'recorded',
        environment: asText(body.environment, 40) || null,
        metadata,
        revision: 1,
        created_at: nowIso(),
        updated_at: nowIso(),
      };
      storeFor(auth.userId).resources.unshift(resource);
      writeMemoryEvent(auth.userId, 'create', `Created ${name}`);
      return ok({ resource, adapter });
    }

    const id = String(body.id || '');
    if (!id) return err('BAD_REQUEST', 'Record id is required.', { status: 400 });
    const current = listed.resources.find((row) => row.id === id);
    if (!current) return err('NOT_FOUND', 'That record is not on this desk.', { status: 404 });

    if (action === 'save') {
      const saved = await saveMetadata(auth.supabase, auth.userId, kind, id, adapter, asRecord(body.metadata), asText(body.status, 20) || undefined);
      if ('error' in saved && saved.error) return err('UNAVAILABLE', String(saved.error), { status: saved.status || 503 });
      return ok({ resource: 'resource' in saved ? saved.resource : current, adapter });
    }

    if (action === 'enable' || action === 'disable') {
      if (adapter === 'catalog') {
        const result = await executeCatalogAction(auth.supabase, auth.userId, { kind, id, action });
        if ('error' in result && result.error) return err('BAD_REQUEST', result.error, { status: result.status || 400 });
        return ok({ resource: result.resource, adapter });
      }
      const row = storeFor(auth.userId).resources.find((item) => item.id === id);
      if (!row) return err('NOT_FOUND', 'That record is not on this desk.', { status: 404 });
      row.status = action === 'disable' ? 'disabled' : 'recorded';
      row.updated_at = nowIso();
      writeMemoryEvent(auth.userId, action, `${action} ${row.name}`);
      return ok({ resource: row, adapter });
    }

    if (action === 'probe' || action === 'run_test') {
      const probed = await runProbe(kind, { ...current.metadata, ...asRecord(body.payload) });
      if ('error' in probed && probed.error) return err('BAD_REQUEST', probed.error, { status: 400 });
      if (!('probe' in probed) || !probed.probe) return err('BAD_REQUEST', 'The probe did not complete.', { status: 400 });
      const probe = probed.probe;
      const patch: Record<string, unknown> = {
        lastProbeAt: probe.probedAt || nowIso(),
        lastProbeStatus: healthLabel(probe) || 'unhealthy',
        lastProbeLatencyMs: probe.latencyMs ?? null,
        lastProbeDetail: probe.error || (probe.status != null ? `HTTP ${probe.status}` : probe.ok ? 'probe ok' : 'probe failed'),
      };
      if (kind === 'dex') {
        patch.lastTest = patch.lastProbeStatus;
        patch.lastTestAt = patch.lastProbeAt;
      }
      const saved = await saveMetadata(auth.supabase, auth.userId, kind, id, adapter, patch);
      if ('error' in saved && saved.error) return err('UNAVAILABLE', String(saved.error), { status: saved.status || 503 });
      if (adapter === 'in-process') writeMemoryEvent(auth.userId, 'probe', `Probed ${current.name}: ${patch.lastProbeStatus}`);
      return ok({ resource: 'resource' in saved ? saved.resource : current, probe, adapter });
    }

    if (action === 'inspect') {
      if (kind !== 'gateway') return err('BAD_REQUEST', 'Inspect is only on the Gateway desk.', { status: 400 });
      const mode = asText(current.metadata.policyMode, 20).toLowerCase() || 'dns';
      const match = asText(current.metadata.match, 300);
      const target = asText(asRecord(body.payload).target || body.target || match, 400);
      if (!match) return err('BAD_REQUEST', 'Save a match before inspecting.', { status: 400 });
      if (!target) return err('BAD_REQUEST', 'Provide a hostname or URL to inspect.', { status: 400 });
      if (current.status === 'disabled') return err('BAD_REQUEST', 'Enable this policy before inspecting.', { status: 400 });
      const matched = gatewayMatches(mode, match, target);
      const actionNote = asText(current.metadata.actionNote, 40).toLowerCase() || 'record';
      let probe: Record<string, unknown> | null = null;
      if (mode === 'http') probe = await probeHttp(target.includes('://') ? target : `http://${target}`);
      else if (mode === 'network' && target.includes(':')) probe = await probeTcp(target);
      else probe = await probeDns(target);
      const prevHits = Number(current.metadata.hits);
      const hits = (Number.isFinite(prevHits) ? prevHits : 0) + (matched ? 1 : 0);
      const decision = !matched ? 'no-match' : actionNote === 'block' ? 'block-recorded' : actionNote === 'allow' ? 'allow-recorded' : 'record';
      const patch: Record<string, unknown> = {
        hits: String(hits),
        lastInspectAt: nowIso(),
        lastInspectTarget: target.slice(0, 300),
        lastInspectMatched: matched ? 'true' : 'false',
        lastInspectDecision: decision,
        lastInspectDetail: matched
          ? `Matched ${match} on ${target}. Decision ${decision}. Matching block policies reject /c/ and /w/ on this deployment.`
          : `No match for ${match} on ${target}.`,
        lastProbeAt: probe.probedAt || nowIso(),
        lastProbeStatus: healthLabel(probe) || 'unhealthy',
        lastProbeLatencyMs: probe.latencyMs ?? null,
        lastProbeDetail: probe.error || (probe.status != null ? `HTTP ${probe.status}` : probe.ok ? 'probe ok' : 'probe failed'),
      };
      const saved = await saveMetadata(auth.supabase, auth.userId, kind, id, adapter, patch);
      if ('error' in saved && saved.error) return err('UNAVAILABLE', String(saved.error), { status: saved.status || 503 });
      if (adapter === 'in-process') writeMemoryEvent(auth.userId, 'inspect', String(patch.lastInspectDetail));
      return ok({
        resource: 'resource' in saved ? saved.resource : current,
        inspect: { matched, decision, hits, target, liveEdgeEnforce: true },
        probe,
        adapter,
      });
    }

    if (action === 'scan') {
      if (kind !== 'casb' && kind !== 'dlp') return err('BAD_REQUEST', 'Scan is only on CASB and DLP.', { status: 400 });
      if (current.status === 'disabled') return err('BAD_REQUEST', 'Enable this profile before scanning.', { status: 400 });
      const scanned = await runLocalScan(auth.supabase, auth.userId, auth.tenantId, kind, current.metadata);
      const findingsJson = JSON.stringify(scanned.findings).slice(0, 3900);
      const patch: Record<string, unknown> = {
        lastScanAt: nowIso(),
        lastScanSources: String(scanned.sources),
        lastFindings: findingsJson,
        matchCount: String(scanned.findings.length),
        lastScanMatcher: scanned.matcher,
        lastScanDetail:
          scanned.sources === 0
            ? 'Scan ran. This account has no stored text or files in the selected sources.'
            : `Scan read ${scanned.sources} stored sources and recorded ${scanned.findings.length} matches.`,
      };
      if (kind === 'casb') patch.findingCount = String(scanned.findings.length);
      const saved = await saveMetadata(auth.supabase, auth.userId, kind, id, adapter, patch);
      if ('error' in saved && saved.error) return err('UNAVAILABLE', String(saved.error), { status: saved.status || 503 });
      if (adapter === 'in-process') writeMemoryEvent(auth.userId, 'scan', String(patch.lastScanDetail));
      return ok({
        resource: 'resource' in saved ? saved.resource : current,
        findings: scanned.findings,
        sources: scanned.sources,
        adapter,
      });
    }

    return err('BAD_REQUEST', 'Unsupported action.', { status: 400 });
  } catch {
    return err('UNAVAILABLE', 'The desk change was not saved.', { status: 503 });
  }
}

async function deskDelete(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const url = new URL(req.url);
  const id = String(url.searchParams.get('id') || '');
  const kind = String(url.searchParams.get('kind') || '');
  if (!id || !KINDS.has(kind)) return err('BAD_REQUEST', 'Record id and kind are required.', { status: 400 });
  const listed = await listRows(auth.supabase, auth.userId, kind);
  if (listed.adapter === 'catalog') {
    const result = await deleteCatalogResource(auth.supabase, auth.userId, id);
    if ('error' in result && result.error) return err('UNAVAILABLE', result.error, { status: result.status || 503 });
    return ok({ deleted: true, adapter: listed.adapter });
  }
  const before = storeFor(auth.userId).resources.length;
  storeFor(auth.userId).resources = storeFor(auth.userId).resources.filter((row) => !(row.id === id && row.kind === kind));
  if (storeFor(auth.userId).resources.length === before) return err('NOT_FOUND', 'That record is not on this desk.', { status: 404 });
  writeMemoryEvent(auth.userId, 'delete', 'Deleted record');
  return ok({ deleted: true, adapter: listed.adapter });
}

const handlers = withDeskEvents('portal.catalog', {
  GET: deskGet,
  POST: deskPost,
  DELETE: deskDelete,
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
