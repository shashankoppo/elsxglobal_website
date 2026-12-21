import { createClient } from '@supabase/supabase-js';
import { LiteLLMClient } from '@/lib/ai/litellm';
import { AGENT_MODEL_POOL, circuitAllows } from './capacity';

const CHAT_DENY =
  /embed|embedding|whisper|tts|asr|stt|voice|image|vision-only|video|imagine|dall-e|diffusion|moderation|rerank|codec|transcri/i;

/** Prefer faster/cheaper chat models when ranking a live inventory. */
const CHAT_BOOST =
  /gpt-4o-mini|gemini-2\.0-flash|gemini-flash|claude-3-haiku|claude-haiku|grok-.*fast|grok-code|llama-3|mistral|gpt-4o(?!-mini)|claude-3-5|grok-4/i;

let cachedLive: { at: number; ids: string[] } | null = null;
/** Longer cache — avoid /models on every cold turn. */
const CACHE_MS = Math.max(60_000, Number(process.env.AGENT_MODEL_CACHE_MS || 300_000) || 300_000);
/** Chat hot path only tries a few models so timeouts don't stack. */
const MAX_CHAT_ATTEMPTS = Math.max(1, Math.min(4, Number(process.env.AGENT_MODEL_ATTEMPTS || 2) || 2));

export function isLikelyChatModel(modelId: string): boolean {
  const id = String(modelId || '').trim();
  if (!id || id.length > 180) return false;
  if (CHAT_DENY.test(id)) return false;
  return true;
}

function rankChatModels(ids: string[]): string[] {
  return [...ids].sort((a, b) => {
    const as = CHAT_BOOST.test(a) ? 0 : 1;
    const bs = CHAT_BOOST.test(b) ? 0 : 1;
    if (as !== bs) return as - bs;
    return a.length - b.length;
  });
}

async function loadInventoryFromDb(): Promise<string[]> {
  try {
    const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !key) return [];
    const supabase = createClient(supabaseUrl, key);
    const { data } = await supabase
      .from('cloud_ai_providers')
      .select('default_model, provider_name, status')
      .eq('tenant_id', 'platform')
      .in('status', ['operational', 'active'])
      .limit(40);
    if (!data?.length) return [];
    return rankChatModels(
      data
        .map((r) => String(r.default_model || r.provider_name || '').trim())
        .filter(isLikelyChatModel)
    );
  } catch {
    return [];
  }
}

/**
 * Build a short chat model attempt list:
 * 1) preferred · 2) synced DB inventory · 3) cached LiteLLM /models · 4) static pool
 * Caps attempts so one dead model cannot burn 60s+.
 */
export async function resolveLiveModelPool(preferred?: string): Promise<string[]> {
  const primary = String(preferred || process.env.AGENT_PRIMARY_MODEL || '').trim();
  let live: string[] = [];

  if (cachedLive && Date.now() - cachedLive.at < CACHE_MS) {
    live = cachedLive.ids;
  } else {
    const fromDb = await loadInventoryFromDb();
    if (fromDb.length) {
      live = fromDb.slice(0, 12);
      cachedLive = { at: Date.now(), ids: live };
    } else {
      try {
        const client = new LiteLLMClient();
        const res = await client.listModels();
        if (res.success && Array.isArray(res.data) && res.data.length) {
          live = rankChatModels(
            res.data
              .map((m) => String(m.id || '').trim())
              .filter(isLikelyChatModel)
          ).slice(0, 12);
          cachedLive = { at: Date.now(), ids: live };
        }
      } catch (e: unknown) {
        console.warn(
          '[agent.model-pool] live discovery failed',
          e instanceof Error ? e.message.slice(0, 160) : e
        );
      }
    }
  }

  const fallback = [...AGENT_MODEL_POOL];
  const merged = [
    ...(primary ? [primary] : []),
    ...live,
    ...fallback.filter((m) => m !== primary && !live.includes(m)),
  ];

  const unique = [...new Set(merged.map((m) => m.trim()).filter(Boolean))];
  const allowed = unique.filter((m) => circuitAllows(`model:${m}`));
  const pool = allowed.length ? allowed : unique;
  return pool.slice(0, MAX_CHAT_ATTEMPTS);
}

/** Public-safe offline copy — never append LiteLLM JSON, circuit maps, or hostnames. */
export function publicOfflineAssistantReply(opts?: { isAdmin?: boolean }): string {
  const base =
    'The AI assistant is temporarily offline (inference unavailable). ' +
    'Please try again shortly, or contact support if this continues.';
  if (opts?.isAdmin) {
    return (
      `${base} ` +
      'Admins: open Settings → Provisioning, confirm the LiteLLM URL + master key (sk-…), Probe, then Sync models on AI Gateway.'
    );
  }
  return base;
}

/** Strip provider internals before any user-facing string. */
export function sanitizePublicInferenceError(raw: unknown): string {
  const msg = String((raw as { message?: string })?.message || raw || '');
  if (!msg) return 'Inference unavailable.';
  if (
    /litellm|BadRequestError|no healthy|Deployment|api-gw|supabase|sk-|master key|traceback|ECONN|EAI_AGAIN|openai\.|anthropic|xai\//i.test(
      msg
    )
  ) {
    return 'Inference unavailable.';
  }
  return 'Inference unavailable.';
}
