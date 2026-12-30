/**
 * In-process TCP relay between a tunnel's origin connectors and its clients.
 * Both sides connect outbound over HTTPS, so neither needs an open port.
 * A tunnel can keep several origin replicas, matching a named-tunnel HA model.
 */

export type Frame = { t: 'open' | 'data' | 'close'; s: string; d?: string; r?: string };

type Box = { queue: Frame[]; bytes: number; wake: (() => void) | null; seen: number };

type Stream = { clientId: string; originId: string };

export type OriginInfo = {
  hostname?: string;
  version?: string;
  platform?: string;
  ip?: string;
};

export type ReplicaView = {
  id: string;
  hostname: string;
  version: string;
  platform: string;
  ip: string;
  connectedAt: string;
};

type OriginMeta = OriginInfo & { connectedAt: number };

type Relay = {
  id: string;
  origins: Map<string, Box>;
  originMeta: Map<string, OriginMeta>;
  originOrder: string[];
  nextOrigin: number;
  clients: Map<string, Box>;
  streams: Map<string, Stream>;
  bytesIn: number;
  bytesOut: number;
  connections: number;
};

const MAX_BOX = 8 * 1024 * 1024;
const MAX_STREAMS = 256;
const MAX_CLIENTS = 32;
export const MAX_ORIGIN_REPLICAS = 8;
const STALE = 45_000;

const g = globalThis as unknown as { __vhRelay?: Map<string, Relay> };
const relays = (g.__vhRelay ||= new Map<string, Relay>());

const box = (): Box => ({ queue: [], bytes: 0, wake: null, seen: Date.now() });

function relay(id: string): Relay {
  let r = relays.get(id);
  if (r && !r.originMeta) r.originMeta = new Map();
  if (!r) {
    r = {
      id,
      origins: new Map(),
      originMeta: new Map(),
      originOrder: [],
      nextOrigin: 0,
      clients: new Map(),
      streams: new Map(),
      bytesIn: 0,
      bytesOut: 0,
      connections: 0,
    };
    relays.set(id, r);
  }
  return r;
}

function push(b: Box, f: Frame): boolean {
  const size = (f.d?.length || 0) + 64;
  if (b.bytes + size > MAX_BOX && f.t !== 'close') return false;
  b.queue.push(f);
  b.bytes += size;
  b.wake?.();
  return true;
}

function closeStream(r: Relay, s: string, notify: 'origin' | 'client' | 'both') {
  const stream = r.streams.get(s);
  if (!stream) return;
  r.streams.delete(s);
  const origin = r.origins.get(stream.originId);
  if (notify !== 'client' && origin) push(origin, { t: 'close', s });
  const client = r.clients.get(stream.clientId);
  if (notify !== 'origin' && client) push(client, { t: 'close', s });
}

function dropOneOrigin(r: Relay, originId: string) {
  for (const [s, stream] of Array.from(r.streams.entries())) {
    if (stream.originId === originId) closeStream(r, s, 'client');
  }
  r.origins.get(originId)?.wake?.();
  r.origins.delete(originId);
  r.originMeta.delete(originId);
  r.originOrder = r.originOrder.filter((id) => id !== originId);
}

function sweep(r: Relay) {
  const now = Date.now();
  for (const [cid, c] of r.clients) {
    if (now - c.seen > STALE) {
      for (const [s, stream] of r.streams) if (stream.clientId === cid) closeStream(r, s, 'origin');
      r.clients.delete(cid);
    }
  }
  for (const [oid, origin] of Array.from(r.origins.entries())) {
    if (now - origin.seen > STALE) dropOneOrigin(r, oid);
  }
}

function pickOrigin(r: Relay): string | null {
  if (!r.originOrder.length) return null;
  const id = r.originOrder[r.nextOrigin % r.originOrder.length];
  r.nextOrigin += 1;
  return id || null;
}

export function originOnline(id: string): boolean {
  const r = relays.get(id);
  if (!r) return false;
  sweep(r);
  return r.origins.size > 0;
}

export function originCount(id: string): number {
  const r = relays.get(id);
  if (!r) return 0;
  sweep(r);
  return r.origins.size;
}

export function listOrigins(id: string): ReplicaView[] {
  const r = relays.get(id);
  if (!r) return [];
  sweep(r);
  return r.originOrder
    .filter((originId) => r.origins.has(originId))
    .map((originId) => {
      const meta = r.originMeta.get(originId);
      return {
        id: originId.slice(0, 8),
        hostname: String(meta?.hostname || ''),
        version: String(meta?.version || ''),
        platform: String(meta?.platform || ''),
        ip: String(meta?.ip || ''),
        connectedAt: meta?.connectedAt ? new Date(meta.connectedAt).toISOString() : '',
      };
    });
}

export function noteOrigin(id: string, originId: string, info: OriginInfo) {
  const r = relays.get(id);
  if (!r || !r.origins.has(originId)) return;
  const prev = r.originMeta.get(originId);
  r.originMeta.set(originId, {
    hostname: info.hostname || prev?.hostname || '',
    version: info.version || prev?.version || '',
    platform: info.platform || prev?.platform || '',
    ip: info.ip || prev?.ip || '',
    connectedAt: prev?.connectedAt || Date.now(),
  });
}

export function relayStats(id: string) {
  const r = relays.get(id);
  if (!r) return { online: false, clients: 0, streams: 0, replicas: 0 };
  sweep(r);
  return { online: r.origins.size > 0, clients: r.clients.size, streams: r.streams.size, replicas: r.origins.size };
}

export function takeCounters(id: string) {
  const r = relays.get(id);
  if (!r) return { bytesIn: 0, bytesOut: 0, connections: 0 };
  const out = { bytesIn: r.bytesIn, bytesOut: r.bytesOut, connections: r.connections };
  r.bytesIn = r.bytesOut = r.connections = 0;
  return out;
}

export function dropRelay(id: string) {
  const r = relays.get(id);
  if (!r) return;
  for (const originId of Array.from(r.origins.keys())) dropOneOrigin(r, originId);
  for (const c of r.clients.values()) c.wake?.();
  relays.delete(id);
}

export function dropClients(id: string) {
  const r = relays.get(id);
  if (!r) return;
  for (const s of Array.from(r.streams.keys())) closeStream(r, s, 'origin');
  for (const c of r.clients.values()) c.wake?.();
  r.clients.clear();
}

export function detachClient(id: string, clientId: string) {
  const r = relays.get(id);
  if (!r) return;
  for (const [s, stream] of Array.from(r.streams.entries())) {
    if (stream.clientId === clientId) closeStream(r, s, 'origin');
  }
  r.clients.get(clientId)?.wake?.();
  r.clients.delete(clientId);
}

export function isOrigin(id: string, originId: string): boolean {
  const r = relays.get(id);
  return Boolean(r?.origins.has(originId));
}

export function hasOrigin(id: string): boolean {
  return originOnline(id);
}

export function attachOrigin(id: string, originId: string): boolean {
  const r = relay(id);
  sweep(r);
  const existing = r.origins.get(originId);
  if (existing) {
    existing.seen = Date.now();
    return false;
  }
  if (r.origins.size >= MAX_ORIGIN_REPLICAS) return false;
  r.origins.set(originId, box());
  r.originOrder.push(originId);
  return true;
}

export function attachClient(id: string, clientId: string): boolean {
  const r = relay(id);
  sweep(r);
  const existing = r.clients.get(clientId);
  if (existing) {
    existing.seen = Date.now();
    return true;
  }
  if (r.clients.size >= MAX_CLIENTS) return false;
  r.clients.set(clientId, box());
  return true;
}

export function parseFrames(input: unknown): Frame[] {
  if (!Array.isArray(input)) return [];
  const out: Frame[] = [];
  for (const raw of input.slice(0, 512)) {
    const f = (raw || {}) as Record<string, unknown>;
    const s = typeof f.s === 'string' ? f.s : '';
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(s)) continue;
    if (f.t === 'open') out.push({ t: 'open', s, r: typeof f.r === 'string' ? f.r.slice(0, 40) : '' });
    else if (f.t === 'close') out.push({ t: 'close', s });
    else if (f.t === 'data' && typeof f.d === 'string' && f.d.length <= 400_000) out.push({ t: 'data', s, d: f.d });
  }
  return out;
}

export function fromClient(id: string, clientId: string, frames: Frame[], routes: Set<string>) {
  const r = relay(id);
  const c = r.clients.get(clientId);
  if (!c) return;
  c.seen = Date.now();
  for (const f of frames) {
    if (f.t === 'open') {
      const route = f.r || 'default';
      const originId = pickOrigin(r);
      const origin = originId ? r.origins.get(originId) : undefined;
      if (!origin || !originId || r.streams.has(f.s) || r.streams.size >= MAX_STREAMS || !routes.has(route)) {
        push(c, { t: 'close', s: f.s });
        continue;
      }
      r.streams.set(f.s, { clientId, originId });
      r.connections += 1;
      if (!push(origin, { t: 'open', s: f.s, r: route })) closeStream(r, f.s, 'client');
      continue;
    }
    const stream = r.streams.get(f.s);
    if (!stream || stream.clientId !== clientId) continue;
    if (f.t === 'close') closeStream(r, f.s, 'origin');
    else {
      const origin = r.origins.get(stream.originId);
      r.bytesIn += Math.floor((f.d!.length * 3) / 4);
      if (!origin || !push(origin, f)) closeStream(r, f.s, 'both');
    }
  }
}

export function fromOrigin(id: string, originId: string, frames: Frame[]) {
  const r = relay(id);
  const origin = r.origins.get(originId);
  if (!origin) return;
  origin.seen = Date.now();
  for (const f of frames) {
    const stream = r.streams.get(f.s);
    const client = stream && stream.originId === originId ? r.clients.get(stream.clientId) : undefined;
    if (!client) continue;
    if (f.t === 'close') closeStream(r, f.s, 'client');
    else if (f.t === 'data') {
      r.bytesOut += Math.floor((f.d!.length * 3) / 4);
      if (!push(client, f)) closeStream(r, f.s, 'both');
    }
  }
}

export async function receive(id: string, side: 'origin' | 'client', peer: string, waitMs = 20_000): Promise<Frame[] | null> {
  const r = relays.get(id);
  const b = !r ? null : side === 'origin' ? r.origins.get(peer) || null : r.clients.get(peer) || null;
  if (!b) return null;
  b.seen = Date.now();
  if (!b.queue.length) {
    b.wake?.();
    await new Promise<void>((resolve) => {
      const timer = setTimeout(done, waitMs);
      function done() {
        clearTimeout(timer);
        b!.wake = null;
        resolve();
      }
      b.wake = done;
    });
    b.seen = Date.now();
  }
  const frames = b.queue;
  b.queue = [];
  b.bytes = 0;
  return frames;
}
