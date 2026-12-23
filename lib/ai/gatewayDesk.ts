/**
 * VaultAI Gateway desk helpers.
 * LiteLLM is optional and is not part of the default 9-service stack.
 * These helpers never invent cache hit rates, provider health, or completions.
 */
import crypto from 'crypto';
import { CONTACT } from '@/lib/contact';
import type { LiteLLMProbeResult } from '@/lib/ai/litellmConfig';

export const AI_KEY_SCOPE = 'ai:chat';
export const AI_KEY_PREFIX = 'vh_ai_';
export const MAX_AI_KEYS = 8;
export const MAX_KEY_NAME = 64;
export const AI_PORTAL_PATH = '/portal/cloud/ai';
export const AI_SESSION_API = '/api/cloud/ai-gateway';
export const AI_PUBLIC_CHAT_PATH = '/api/v1/ai/chat/completions';
export const AI_USAGE_PRODUCT = 'ai_tokens';

const KEY_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,63}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type RuntimeStatus = 'unconfigured' | 'unreachable' | 'rejected' | 'operational';

export type RuntimeCopy = {
  configured: boolean;
  reachable: boolean;
  authenticated: boolean;
  operational: boolean;
  status: RuntimeStatus;
  title: string;
  detail: string;
  latencyMs: number | null;
  modelCount: number;
};

export type UsageRow = {
  quantity?: number | string | null;
  unit_price_paise?: number | string | null;
  amount_paise?: number | string | null;
  created_at?: string | null;
};

export type SpendRollup = {
  tokens: number | null;
  spendPaise: number | null;
  recordCount: number | null;
  available: boolean;
  detail: string;
};

export type PublicAiKey = {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  active: boolean;
};

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function supportLine(): string {
  return `Contact ${CONTACT.email.support} if this continues.`;
}

export function sanitizeKeyName(raw: unknown): string | null {
  const value = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!value || value.length > MAX_KEY_NAME) return null;
  if (!KEY_NAME_RE.test(value)) return null;
  return value;
}

export function hashApiKey(secret: string): string {
  return crypto.createHash('sha256').update(secret, 'utf8').digest('hex');
}

export function mintApiKey(): { secret: string; prefix: string; hash: string } {
  const secret = `${AI_KEY_PREFIX}${crypto.randomBytes(24).toString('hex')}`;
  return {
    secret,
    prefix: secret.slice(0, 12),
    hash: hashApiKey(secret),
  };
}

export function publicKeyPrefix(prefix: string | null | undefined): string {
  const value = String(prefix || '').trim();
  if (!value) return 'vh_ai_…';
  return value.endsWith('…') ? value : `${value}…`;
}

export function mapPublicKey(row: {
  id: string;
  name?: string | null;
  key_prefix?: string | null;
  created_at?: string | null;
  last_used_at?: string | null;
  is_active?: boolean | null;
}): PublicAiKey {
  return {
    id: row.id,
    name: String(row.name || 'Gateway key'),
    prefix: publicKeyPrefix(row.key_prefix),
    createdAt: row.created_at || '',
    lastUsedAt: row.last_used_at || null,
    active: row.is_active !== false,
  };
}

export function keyListLeaksSecret(payload: unknown): boolean {
  const text = JSON.stringify(payload ?? {});
  return /"secret"\s*:|"key_hash"\s*:|"keyHash"\s*:|vh_ai_[0-9a-f]{16,}/i.test(text);
}

export function runtimeCopy(probe: LiteLLMProbeResult | null | undefined): RuntimeCopy {
  if (!probe || !probe.configured) {
    return {
      configured: false,
      reachable: false,
      authenticated: false,
      operational: false,
      status: 'unconfigured',
      title: 'LiteLLM is not configured',
      detail:
        'LiteLLM is optional and is not part of the default VaultHost stack. Completions stay closed until an operator sets the gateway URL and key. This desk does not simulate inference or cache hits.',
      latencyMs: probe?.latencyMs ?? null,
      modelCount: 0,
    };
  }

  if (!probe.reachable) {
    return {
      configured: true,
      reachable: false,
      authenticated: false,
      operational: false,
      status: 'unreachable',
      title: 'Gateway runtime did not answer',
      detail:
        'A gateway URL is set, but the health probe failed. Completions stay closed. This is a live probe result, not a provider status page.',
      latencyMs: probe.latencyMs ?? null,
      modelCount: 0,
    };
  }

  if (!probe.authenticated || !probe.ok) {
    return {
      configured: true,
      reachable: true,
      authenticated: Boolean(probe.authenticated),
      operational: false,
      status: 'rejected',
      title: 'Gateway runtime rejected the probe',
      detail:
        'The gateway answered, but /models did not succeed with the operator credentials. Completions stay closed until that probe passes.',
      latencyMs: probe.latencyMs ?? null,
      modelCount: 0,
    };
  }

  const modelCount = Array.isArray(probe.modelsSample) ? probe.modelsSample.length : 0;
  return {
    configured: true,
    reachable: true,
    authenticated: true,
    operational: true,
    status: 'operational',
    title: 'Gateway runtime answered /models',
    detail:
      'Status comes from a live probe of the configured gateway. Listed model ids are whatever that probe returned. This is not a global multi-provider health map.',
    latencyMs: probe.latencyMs ?? null,
    modelCount,
  };
}

export function playgroundCopy(operational: boolean) {
  if (operational) {
    return {
      available: true,
      title: 'Session playground',
      detail:
        'Send uses this signed-in session against the configured gateway. Failed routes do not invent answers. Successful chats write ai_tokens usage when the meter accepts the row.',
    };
  }
  return {
    available: false,
    title: 'Playground unavailable',
    detail:
      'The playground stays closed until the gateway probe succeeds. This desk does not run a client-side simulator.',
  };
}

export function spendCopy(available: boolean, recordCount: number | null): string {
  if (!available) {
    return 'Usage records could not be read for this account. Spend is omitted rather than estimated.';
  }
  if (!recordCount) {
    return 'No ai_tokens usage_records are stored for this window. Empty is shown as zero, not as a sample bill.';
  }
  return 'Spend is summed from this account’s ai_tokens usage_records. It is not a LiteLLM invoice and not a cache-savings claim.';
}

export function rollupUsage(rows: UsageRow[] | null | undefined, available: boolean): SpendRollup {
  if (!available) {
    return { tokens: null, spendPaise: null, recordCount: null, available: false, detail: spendCopy(false, null) };
  }
  const list = Array.isArray(rows) ? rows : [];
  let tokens = 0;
  let spendPaise = 0;
  for (const row of list) {
    const quantity = Number(row.quantity || 0);
    const unit = Number(row.unit_price_paise || 0);
    const amount = row.amount_paise == null || row.amount_paise === '' ? quantity * unit : Number(row.amount_paise);
    tokens += Number.isFinite(quantity) ? quantity : 0;
    spendPaise += Number.isFinite(amount) ? amount : 0;
  }
  return {
    tokens,
    spendPaise,
    recordCount: list.length,
    available: true,
    detail: spendCopy(true, list.length),
  };
}

export function fulfillmentHint(specs: unknown): string | null {
  if (!specs || typeof specs !== 'object') return null;
  const hint = (specs as { litellm_virtual_key_hint?: unknown }).litellm_virtual_key_hint;
  if (typeof hint !== 'string') return null;
  const value = hint.trim();
  if (!value || value.length > 40) return null;
  if (/sk-|vh_ai_[0-9a-f]{16,}/i.test(value)) return null;
  return value;
}

export function publicChatNote() {
  return {
    sessionApi: AI_SESSION_API,
    publicChatPath: AI_PUBLIC_CHAT_PATH,
    detail:
      'Account keys issued here authenticate POST /api/v1/ai/chat/completions. Completions still require a successful gateway probe. A public OpenAI-compatible host is this app path, not a separate global edge.',
  };
}
