import crypto from 'crypto';
import { getCandidateDatabaseUrls } from '@/lib/db/pgFallback';

type Pool = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }>;
  on: (event: string, cb: () => void) => void;
  end: () => Promise<void>;
};

const g = globalThis as unknown as { __ztPool?: Promise<Pool> };

async function pool(): Promise<Pool> {
  if (!g.__ztPool) {
    g.__ztPool = (async () => {
      const pg = (await import('pg')) as unknown as { Pool?: new (o: object) => Pool; default?: { Pool: new (o: object) => Pool } };
      const Ctor = pg.Pool || pg.default!.Pool;
      for (const connectionString of getCandidateDatabaseUrls()) {
        const created = new Ctor({
          connectionString,
          max: 8,
          idleTimeoutMillis: 30_000,
          connectionTimeoutMillis: 5_000,
          ssl: /sslmode=require|supabase\.co|aws\./.test(connectionString) ? { rejectUnauthorized: false } : undefined,
        });
        created.on('error', () => undefined);
        try {
          await created.query('SELECT 1');
          return created;
        } catch {
          await created.end().catch(() => undefined);
        }
      }
      throw new Error('Direct PostgreSQL connection unavailable');
    })();
    g.__ztPool.catch(() => {
      g.__ztPool = undefined;
    });
  }
  return g.__ztPool;
}

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const db = await pool();
  const res = await db.query(text, params);
  return res.rows as T[];
}

export async function one<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T | null> {
  return (await sql<T>(text, params))[0] || null;
}

export function hashSecret(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function newSecret(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(24).toString('hex')}`;
}

export function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function iso(value: unknown): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export async function logEvent(e: {
  userId: string;
  appId?: string | null;
  tunnelId?: string | null;
  kind: string;
  outcome: 'allowed' | 'denied' | 'info';
  actor?: string;
  ip?: string;
  detail?: string;
}): Promise<void> {
  await sql(
    `INSERT INTO public.zt_events (user_id, app_id, tunnel_id, kind, outcome, actor, ip, detail)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [e.userId, e.appId || null, e.tunnelId || null, e.kind, e.outcome, (e.actor || '').slice(0, 254), (e.ip || '').slice(0, 64), (e.detail || '').slice(0, 300)],
  ).catch(() => undefined);
  void import('./stream').then((m) => m.streamEvent(e)).catch(() => undefined);
}

export type ZtEventInput = Parameters<typeof logEvent>[0];
