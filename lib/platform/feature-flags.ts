/**
 * @module lib/platform/feature-flags.ts
 *
 * Feature Flag System — ELSxGlobal / VaultHost
 * ════════════════════════════════════════════
 *
 * WHY FEATURE FLAGS?
 * ------------------
 * Top companies (Cloudflare, Linear, Vercel, Stripe) use feature flags to:
 *   1. DECOUPLE deployment from release — ship code dark, enable per user/group.
 *   2. GRADUAL ROLLOUTS — enable for 1% of users, then 10%, then 100%.
 *   3. KILL SWITCHES — instantly disable a broken feature without deploying.
 *   4. A/B TESTING — show different UX to different user segments.
 *   5. BETA ACCESS — give early access to specific users or tenants.
 *
 * DESIGN PHILOSOPHY
 * -----------------
 * This system is intentionally SIMPLE and ZERO-DEPENDENCY:
 *   - Flags are stored in DB table `feature_flags` (single source of truth)
 *   - Cached in process memory with TTL (no Redis dependency)
 *   - Falls back to env vars if DB unavailable (startup safety)
 *   - Falls back to default value if everything fails (never breaks the app)
 *
 * FLAGS ARE EVALUATED PER-REQUEST, NOT GLOBALLY:
 *   Every evaluation can be scoped to a user, tenant, or segment.
 *   This is what LaunchDarkly / Statsig / Unleash all do internally.
 *
 * USAGE
 * -----
 * import { flags, isEnabled } from '@/lib/platform/feature-flags'
 *
 * // Simple boolean flag
 * if (await isEnabled('new_checkout_flow', { userId: user.id })) {
 *   return <NewCheckout />
 * }
 *
 * // With full context
 * const enabled = await flags.evaluate('cloud_vpn', {
 *   userId: user.id,
 *   plan: 'enterprise',
 * })
 *
 * // Server component
 * const showBetaBadge = await flags.evaluate('show_beta_badge')
 *
 * HOW TO ADD A FLAG
 * -----------------
 * 1. Add to FLAG_DEFAULTS below (required — this is the registry)
 * 2. The flag is immediately available in code
 * 3. To enable in production: set via admin panel or DB:
 *    INSERT INTO feature_flags (key, enabled) VALUES ('my_flag', true)
 *    ON CONFLICT (key) DO UPDATE SET enabled = true;
 *
 * HOW TO ENABLE FOR SPECIFIC USERS
 * ----------------------------------
 * INSERT INTO feature_flags (key, enabled, allowed_user_ids)
 * VALUES ('new_checkout_flow', false, '["user-uuid-1", "user-uuid-2"]')
 * ON CONFLICT (key) DO UPDATE SET allowed_user_ids = '["user-uuid-1", "user-uuid-2"]';
 */

import { logger } from './logger';

const log = logger.child({ service: 'feature-flags' });

// ─── Flag Registry ────────────────────────────────────────────────────────────
//
// EVERY flag must be declared here with its default value.
// Default = what happens if the DB is unavailable or the flag is not set.
// Use conservative defaults: new/risky features default to false.

export const FLAG_DEFAULTS: Record<string, {
  default: boolean;
  description: string;
  /** 'ga' | 'beta' | 'alpha' — informational only */
  maturity?: 'ga' | 'beta' | 'alpha';
}> = {
  // ── Payments
  'razorpay_live_mode':        { default: false, description: 'Enable live Razorpay payments (false = test mode)', maturity: 'ga' },
  'upi_qr_checkout':           { default: true,  description: 'Show UPI QR code payment option at checkout', maturity: 'ga' },
  'bank_transfer_checkout':    { default: true,  description: 'Show bank transfer payment option at checkout', maturity: 'ga' },
  'stripe_checkout':           { default: false, description: 'Enable Stripe payment gateway (India + international)', maturity: 'alpha' },

  // ── Cloud Products
  'cloud_containers_enabled':  { default: true,  description: 'VaultContainers product available for ordering', maturity: 'ga' },
  'cloud_databases_enabled':   { default: true,  description: 'Managed Database product available for ordering', maturity: 'ga' },
  'cloud_tunnels_enabled':     { default: true,  description: 'VaultTunnel product available for ordering', maturity: 'ga' },
  'cloud_vpn_enabled':         { default: false, description: 'VaultVPN product (not yet implemented)', maturity: 'alpha' },
  'cloud_queues_enabled':      { default: false, description: 'VaultQueues product (beta)', maturity: 'beta' },
  'ai_gateway_enabled':        { default: false, description: 'AI Gateway product (beta)', maturity: 'beta' },

  // ── Portal Features
  'portal_realtime_updates':   { default: false, description: 'WebSocket real-time service status updates in portal', maturity: 'beta' },
  'portal_billing_v2':         { default: false, description: 'New billing portal UI with invoice PDF download', maturity: 'alpha' },
  'action_gateway_v2':         { default: false, description: 'Action Gateway v2 with persistent approval state', maturity: 'alpha' },

  // ── Admin Panel
  'admin_provisioning_auto':   { default: false, description: 'Automatic server provisioning via Proxmox adapter', maturity: 'alpha' },
  'admin_audit_log_v2':        { default: false, description: 'Enhanced audit log with full request replay', maturity: 'alpha' },

  // ── Site Features
  'maintenance_mode':          { default: false, description: 'Show maintenance page for all non-admin routes', maturity: 'ga' },
  'new_pricing_page':          { default: false, description: 'New pricing page with annual/monthly toggle', maturity: 'beta' },
  'show_product_maturity_badges': { default: true, description: 'Show GA/Beta/Alpha badges on product pages', maturity: 'ga' },
};

// ─── Types ────────────────────────────────────────────────────────────────────

export interface FlagContext {
  /** User UUID from auth.uid() */
  userId?: string;
  /** Plan tier of the user */
  plan?: string;
  /** Arbitrary segment string for custom targeting */
  segment?: string;
}

export interface FlagRow {
  key: string;
  enabled: boolean;
  /** JSON array of user IDs with early access: ["uuid1","uuid2"] */
  allowed_user_ids?: string | null;
  /** JSON array of segments: ["enterprise","beta-tester"] */
  allowed_segments?: string | null;
  /** % of requests to enable for (0-100) — hash-based, not random */
  rollout_percent?: number | null;
}

// ─── Cache ────────────────────────────────────────────────────────────────────

interface CacheEntry { rows: FlagRow[]; expiresAt: number; }
let cache: CacheEntry | null = null;
const CACHE_TTL_MS = 30_000; // 30 seconds — balance freshness vs DB load

async function fetchFlags(): Promise<FlagRow[]> {
  const now = Date.now();
  if (cache && cache.expiresAt > now) return cache.rows;

  try {
    // Dynamic import to avoid circular dep at startup
    const { createClient } = await import('@supabase/supabase-js');
    const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://api-gw:8000';
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SERVICE_ROLE_KEY ?? '';
    if (!key) throw new Error('No service role key');

    const sb = createClient(url, key);
    const { data, error } = await sb.from('feature_flags').select('*');
    if (error) throw error;

    cache = { rows: data as FlagRow[], expiresAt: now + CACHE_TTL_MS };
    return cache.rows;
  } catch (e: unknown) {
    log.warn('Could not fetch feature flags from DB, using defaults', {
      err: e instanceof Error ? e.message : String(e),
    });
    return [];
  }
}

// ─── Evaluation Logic ─────────────────────────────────────────────────────────

function evaluateRow(row: FlagRow, ctx?: FlagContext): boolean {
  // User-specific allow list takes priority
  if (row.allowed_user_ids && ctx?.userId) {
    try {
      const ids: string[] = JSON.parse(row.allowed_user_ids);
      if (ids.includes(ctx.userId)) return true;
    } catch { /* malformed JSON — ignore */ }
  }

  // Segment allow list
  if (row.allowed_segments && ctx?.segment) {
    try {
      const segs: string[] = JSON.parse(row.allowed_segments);
      if (segs.includes(ctx.segment)) return true;
    } catch { /* ignore */ }
  }

  // Percentage rollout (hash-based, stable per user — same user always gets same result)
  if (row.rollout_percent != null && row.rollout_percent > 0 && ctx?.userId) {
    // Simple djb2 hash: stable, fast, no crypto dep
    let h = 5381;
    const str = row.key + ':' + ctx.userId;
    for (let i = 0; i < str.length; i++) {
      h = ((h << 5) + h) + str.charCodeAt(i);
      h = h & h; // 32-bit int
    }
    const bucket = Math.abs(h) % 100;
    if (bucket < row.rollout_percent) return true;
  }

  return row.enabled;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Evaluate a feature flag for a given context.
 *
 * @param key     Flag key — must exist in FLAG_DEFAULTS
 * @param ctx     Optional user/segment context for targeted enabling
 * @returns       true if the flag is enabled for this context
 *
 * @example
 * const show = await flags.evaluate('cloud_containers_enabled', { userId })
 */
async function evaluate(key: string, ctx?: FlagContext): Promise<boolean> {
  const def = FLAG_DEFAULTS[key];
  if (!def) {
    log.warn('Unknown feature flag evaluated', { key });
    return false; // Unknown flags default to false (safe)
  }

  // Check env override first (allows ops to force-enable without DB)
  const envKey = `FF_${key.toUpperCase()}`;
  if (process.env[envKey] !== undefined) {
    return process.env[envKey] === 'true' || process.env[envKey] === '1';
  }

  try {
    const rows = await fetchFlags();
    const row = rows.find(r => r.key === key);
    if (!row) return def.default;
    return evaluateRow(row, ctx);
  } catch {
    return def.default; // Safe fallback
  }
}

/**
 * Evaluate multiple flags at once — single DB round-trip.
 * Returns a Record<flagKey, boolean>.
 */
async function evaluateAll(keys: string[], ctx?: FlagContext): Promise<Record<string, boolean>> {
  const rows = await fetchFlags().catch(() => []);
  const rowMap = Object.fromEntries(rows.map(r => [r.key, r]));

  return Object.fromEntries(keys.map(key => {
    const def = FLAG_DEFAULTS[key];
    if (!def) return [key, false];
    const row = rowMap[key];
    if (!row) return [key, def.default];
    return [key, evaluateRow(row, ctx)];
  }));
}

/** Invalidate the in-memory cache (call after updating flags in DB). */
function invalidateCache(): void {
  cache = null;
  log.info('Feature flag cache invalidated');
}

export const flags = { evaluate, evaluateAll, invalidateCache };

/** Convenience shorthand: await isEnabled('flag_key', { userId }) */
export async function isEnabled(key: string, ctx?: FlagContext): Promise<boolean> {
  return flags.evaluate(key, ctx);
}

/** Synchronous check with default value — use in non-async contexts ONLY. */
export function isEnabledSync(key: string): boolean {
  const envKey = `FF_${key.toUpperCase()}`;
  if (process.env[envKey] !== undefined) {
    return process.env[envKey] === 'true' || process.env[envKey] === '1';
  }
  return FLAG_DEFAULTS[key]?.default ?? false;
}
