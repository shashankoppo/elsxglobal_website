/**
 * In-process TCP relay between a tunnel's origin connector and its clients.
 * Both sides connect outbound over HTTPS, so neither needs an open port.
 */

export type Frame = { t: 'open' | 'data' | 'close'; s: string; d?: string; r?: string };

type Box = { queue: Frame[]; bytes: number; wake: (() => void) | null; seen: number };

type Relay = {
  id: string;
  origin: Box | null;
  originId: string;
  clients: Map<string, Box>;
  streams: Map<string, string>;
  bytesIn: number;
  bytesOut: number;
  connections: number;
};

const MAX_BOX = 8 * 1024 * 1024;
const MAX_STREAMS = 256;
const MAX_CLIENTS = 32;
const STALE = 45_000;

const g = globalThis as unknown as { __vhRelay?: Map<string, Relay> };
const relays = (g.__vhRelay ||= new Map<string, Relay>());

const box = (): Box => ({ queue: [], bytes: 0, wake: null, seen: Date.now() });

function relay(id: string): Relay {
  let r = relays.get(id);
  if (!r) {
    r = { id, origin: null, originId: '', clients: new Map(), streams: new Map(), bytesIn: 0, bytesOut: 0, connections: 0 };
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
  const clientId = r.streams.get(s);
  if (!clientId) return;
  r.streams.delete(s);
  if (notify !== 'client' && r.origin) push(r.origin, { t: 'close', s });
  const c = r.clients.get(clientId);
  if (notify !== 'origin' && c) push(c, { t: 'close', s });
}

function sweep(r: Relay) {
  const now = Date.now();
  for (const [cid, c] of r.clients) {
    if (now - c.seen > STALE) {
      for (const [s, owner] of r.streams) if (owner === cid) closeStream(r, s, 'origin');
      r.clients.delete(cid);
    }
  }
  if (r.origin && now - r.origin.seen > STALE) dropOrigin(r);
}

function dropOrigin(r: Relay) {
  for (const s of Array.from(r.streams.keys())) closeStream(r, s, 'client');
  r.origin?.wake?.();
  r.origin = null;
  r.originId = '';
}

export function originOnline(id: string): boolean {
  const r = relays.get(id);
  if (!r) return false;
  sweep(r);
  return Boolean(r.origin);
}

export function relayStats(id: string) {
  const r = relays.get(id);
  if (!r) return { online: false, clients: 0, streams: 0 };
  sweep(r);
  return { online: Boolean(r.origin), clients: r.clients.size, streams: r.streams.size };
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
  dropOrigin(r);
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

export function isOrigin(id: string, originId: string): boolean {
  const r = relays.get(id);
  return Boolean(r?.origin && r.originId === originId);
}

export function hasOrigin(id: string): boolean {
  return Boolean(relays.get(id)?.origin);
}

export function attachOrigin(id: string, originId: string): boolean {
  const r = relay(id);
  sweep(r);
  if (r.origin && r.originId === originId) {
    r.origin.seen = Date.now();
    return false;
  }
  dropOrigin(r);
  r.origin = box();
  r.originId = originId;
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
      if (!r.origin || r.streams.has(f.s) || r.streams.size >= MAX_STREAMS || !routes.has(route)) {
        push(c, { t: 'close', s: f.s });
        continue;
      }
      r.streams.set(f.s, clientId);
      r.connections += 1;
      if (!push(r.origin, { t: 'open', s: f.s, r: route })) closeStream(r, f.s, 'client');
      continue;
    }
    if (r.streams.get(f.s) !== clientId) continue;
    if (f.t === 'close') closeStream(r, f.s, 'origin');
    else if (r.origin) {
      r.bytesIn += Math.floor((f.d!.length * 3) / 4);
      if (!push(r.origin, f)) closeStream(r, f.s, 'both');
    }
  }
}

export function fromOrigin(id: string, originId: string, frames: Frame[]) {
  const r = relay(id);
  if (!r.origin || r.originId !== originId) return;
  r.origin.seen = Date.now();
  for (const f of frames) {
    const cid = r.streams.get(f.s);
    const c = cid ? r.clients.get(cid) : undefined;
    if (!c) continue;
    if (f.t === 'close') closeStream(r, f.s, 'client');
    else if (f.t === 'data') {
      r.bytesOut += Math.floor((f.d!.length * 3) / 4);
      if (!push(c, f)) closeStream(r, f.s, 'both');
    }
  }
}

export async function receive(id: string, side: 'origin' | 'client', peer: string, waitMs = 20_000): Promise<Frame[] | null> {
  const r = relays.get(id);
  const b = !r ? null : side === 'origin' ? (r.originId === peer ? r.origin : null) : r.clients.get(peer) || null;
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
