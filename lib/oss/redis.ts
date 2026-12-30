/** Minimal Redis/Valkey client over RESP. No extra npm dependency. */

import net from 'net';
import tls from 'tls';

export type RedisReply = string | number | null | RedisReply[];

type RedisTarget = {
  host: string;
  port: number;
  password: string;
  db: number;
  tls: boolean;
};

function parseRedisUrl(raw: string): RedisTarget | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'redis:' && url.protocol !== 'rediss:') return null;
    return {
      host: url.hostname,
      port: Number(url.port || 6379),
      password: decodeURIComponent(url.password || ''),
      db: Number((url.pathname || '/0').replace(/^\//, '') || 0) || 0,
      tls: url.protocol === 'rediss:',
    };
  } catch {
    return null;
  }
}

export function redisUrl(): string {
  return String(process.env.REDIS_URL || process.env.VALKEY_URL || '').trim();
}

export function redisConfigured(): boolean {
  return Boolean(parseRedisUrl(redisUrl()));
}

function encodeCommand(args: string[]): Buffer {
  const parts = [`*${args.length}\r\n`];
  for (const arg of args) {
    const bytes = Buffer.from(arg, 'utf8');
    parts.push(`$${bytes.length}\r\n`, arg, '\r\n');
  }
  return Buffer.from(parts.join(''), 'utf8');
}

function readReply(buf: Buffer, offset = 0): { value: RedisReply; next: number } | null {
  if (offset >= buf.length) return null;
  const type = String.fromCharCode(buf[offset]);
  const lineEnd = buf.indexOf('\r\n', offset);
  if (lineEnd < 0) return null;
  const line = buf.subarray(offset + 1, lineEnd).toString('utf8');
  if (type === '+' || type === '-') return { value: line, next: lineEnd + 2 };
  if (type === ':') return { value: Number(line), next: lineEnd + 2 };
  if (type === '$') {
    const len = Number(line);
    if (len < 0) return { value: null, next: lineEnd + 2 };
    const start = lineEnd + 2;
    const end = start + len;
    if (buf.length < end + 2) return null;
    return { value: buf.subarray(start, end).toString('utf8'), next: end + 2 };
  }
  if (type === '*') {
    const count = Number(line);
    if (count < 0) return { value: null, next: lineEnd + 2 };
    const items: RedisReply[] = [];
    let cursor = lineEnd + 2;
    for (let i = 0; i < count; i += 1) {
      const item = readReply(buf, cursor);
      if (!item) return null;
      items.push(item.value);
      cursor = item.next;
    }
    return { value: items, next: cursor };
  }
  return { value: line, next: lineEnd + 2 };
}

async function withSocket<T>(fn: (send: (args: string[]) => Promise<RedisReply>) => Promise<T>): Promise<T> {
  const target = parseRedisUrl(redisUrl());
  if (!target) throw new Error('Redis URL is not configured.');

  const socket: net.Socket = target.tls
    ? tls.connect({ host: target.host, port: target.port, servername: target.host })
    : net.connect({ host: target.host, port: target.port });

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Redis connect timeout')), 1500);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve();
    });
    socket.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

  let pending = Buffer.alloc(0);
  const waiters: Array<(reply: RedisReply) => void> = [];
  socket.on('data', (chunk) => {
    const bytes = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    pending = Buffer.concat([pending, bytes]);
    while (waiters.length) {
      const parsed = readReply(pending);
      if (!parsed) break;
      pending = pending.subarray(parsed.next);
      waiters.shift()?.(parsed.value);
    }
  });

  const send = (args: string[]) =>
    new Promise<RedisReply>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Redis command timeout')), 1500);
      waiters.push((reply) => {
        clearTimeout(timer);
        resolve(reply);
      });
      socket.write(encodeCommand(args), (err) => {
        if (err) {
          clearTimeout(timer);
          reject(err);
        }
      });
    });

  try {
    if (target.password) await send(['AUTH', target.password]);
    if (target.db) await send(['SELECT', String(target.db)]);
    return await fn(send);
  } finally {
    socket.end();
  }
}

export async function redisPing(): Promise<boolean> {
  if (!redisConfigured()) return false;
  try {
    const reply = await withSocket((send) => send(['PING']));
    return reply === 'PONG';
  } catch {
    return false;
  }
}

export async function redisCommand(args: string[]): Promise<RedisReply | null> {
  if (!redisConfigured()) return null;
  try {
    return await withSocket((send) => send(args));
  } catch {
    return null;
  }
}
