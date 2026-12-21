/**
 * Shared LiteLLM URL/key resolution for admin probes and the runtime client.
 * Rejects unsubstituted Coolify templates so a bad DB row cannot shadow a good env var.
 */

const TEMPLATE_RE = /\$\{[A-Z0-9_]+\}/;

export function looksLikeUnsubstitutedTemplate(value: string | undefined | null): boolean {
  return TEMPLATE_RE.test(String(value || ''));
}

/** Trim, strip wrapping quotes, strip accidental "Bearer " prefix. */
export function normalizeLiteLLMMasterKey(raw: string | undefined | null): string {
  let key = String(raw || '').trim();
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1).trim();
  }
  if (/^bearer\s+/i.test(key)) {
    key = key.replace(/^bearer\s+/i, '').trim();
  }
  return key;
}

export function normalizeLiteLLMBaseUrl(raw: string | undefined | null): string {
  return String(raw || '')
    .trim()
    .replace(/\/+$/, '');
}

export type ResolvedLiteLLMConfig = {
  baseUrl: string;
  masterKey: string;
  source: { url: 'db' | 'env' | 'none'; key: 'db' | 'env' | 'none' };
  issues: string[];
};

/**
 * Resolve base URL + master key from provisioning row + process env.
 * DB wins when present and valid; unsubstituted ${VAR} values are skipped.
 */
export function resolveLiteLLMConfig(cfg?: Record<string, unknown> | null): ResolvedLiteLLMConfig {
  const issues: string[] = [];
  const dbUrl = normalizeLiteLLMBaseUrl(
    (cfg?.litellm_base_url as string | undefined) || ''
  );
  const envUrl = normalizeLiteLLMBaseUrl(process.env.LITELLM_BASE_URL || '');
  const dbKeyRaw = String(cfg?.litellm_master_key || '');
  const envKeyRaw = String(process.env.LITELLM_MASTER_KEY || '');

  let urlSource: ResolvedLiteLLMConfig['source']['url'] = 'none';
  let baseUrl = '';
  if (dbUrl) {
    baseUrl = dbUrl;
    urlSource = 'db';
  } else if (envUrl) {
    baseUrl = envUrl;
    urlSource = 'env';
  }

  let keySource: ResolvedLiteLLMConfig['source']['key'] = 'none';
  let masterKey = '';
  const dbKey = normalizeLiteLLMMasterKey(dbKeyRaw);
  const envKey = normalizeLiteLLMMasterKey(envKeyRaw);

  if (dbKey && !looksLikeUnsubstitutedTemplate(dbKey)) {
    masterKey = dbKey;
    keySource = 'db';
  } else {
    if (dbKey && looksLikeUnsubstitutedTemplate(dbKey)) {
      issues.push(
        'Provisioning master key still contains an unsubstituted Coolify template — ignored. Paste the resolved secret.'
      );
    }
    if (envKey && !looksLikeUnsubstitutedTemplate(envKey)) {
      masterKey = envKey;
      keySource = 'env';
    } else if (envKey && looksLikeUnsubstitutedTemplate(envKey)) {
      issues.push('LITELLM_MASTER_KEY env also looks like an unsubstituted template.');
    }
  }

  if (!baseUrl) issues.push('LiteLLM base URL is not set.');
  if (!masterKey) issues.push('LiteLLM master key is not set (or only a Coolify ${…} template was saved).');

  return { baseUrl, masterKey, source: { url: urlSource, key: keySource }, issues };
}

export type LiteLLMProbeResult = {
  ok: boolean;
  configured: boolean;
  reachable: boolean;
  authenticated: boolean;
  statusCode: number;
  latencyMs: number;
  message: string;
  modelsSample?: string[];
  /** Present when auth only succeeded after prepending sk- — caller should persist this. */
  suggestedMasterKey?: string;
};

/**
 * Reachability via /health/liveliness (no auth), then auth via /v1/models (Bearer master key).
 * ok is true only when /models returns 2xx.
 */
export async function probeLiteLLM(
  cfg?: Record<string, unknown> | null,
  opts?: { timeoutMs?: number }
): Promise<LiteLLMProbeResult> {
  const timeoutMs = opts?.timeoutMs ?? 4500;
  const resolved = resolveLiteLLMConfig(cfg);
  const start = Date.now();

  if (!resolved.baseUrl) {
    return {
      ok: false,
      configured: false,
      reachable: false,
      authenticated: false,
      statusCode: 0,
      latencyMs: Date.now() - start,
      message: resolved.issues.join(' ') || 'LiteLLM URL is not configured.',
    };
  }

  if (!resolved.masterKey) {
    return {
      ok: false,
      configured: true,
      reachable: false,
      authenticated: false,
      statusCode: 0,
      latencyMs: Date.now() - start,
      message: resolved.issues.join(' '),
    };
  }

  let reachable = false;
  let statusCode = 0;

  const healthPaths = ['/health/liveliness', '/health/readiness', '/health'];
  for (const path of healthPaths) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const res = await fetch(`${resolved.baseUrl}${path}`, {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timer);
      reachable = true;
      statusCode = res.status;
      break;
    } catch {
      /* try next */
    }
  }

  const modelPaths = ['/v1/models', '/models'];
  // Coolify often stores LITELLM_MASTER_KEY=sk-${SERVICE_PASSWORD_…}. Pasting only the
  // password half (no sk-) causes exact-match 401 — try both forms.
  const keyCandidates = Array.from(
    new Set(
      [
        resolved.masterKey,
        resolved.masterKey.startsWith('sk-') ? '' : `sk-${resolved.masterKey}`,
      ].filter(Boolean)
    )
  );

  let authStatus = 0;
  let modelsSample: string[] = [];
  let lastAuthErr = '';
  let workingKey = '';

  outer: for (const key of keyCandidates) {
    for (const path of modelPaths) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        const res = await fetch(`${resolved.baseUrl}${path}`, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${key}`,
          },
          signal: controller.signal,
        });
        clearTimeout(timer);
        reachable = true;
        authStatus = res.status;
        statusCode = res.status;

        if (res.ok) {
          const json = await res.json().catch(() => ({}));
          const rawList: unknown[] = Array.isArray(json)
            ? json
            : Array.isArray((json as { data?: unknown[] }).data)
              ? (json as { data: unknown[] }).data
              : [];
          modelsSample = rawList
            .map((m) => {
              if (typeof m === 'string') return m;
              if (m && typeof m === 'object' && 'id' in m) return String((m as { id: unknown }).id || '');
              return '';
            })
            .filter(Boolean)
            .slice(0, 12);

          workingKey = key;
          const usedSkPrefix = key !== resolved.masterKey && key.startsWith('sk-');
          return {
            ok: true,
            configured: true,
            reachable: true,
            authenticated: true,
            statusCode: res.status,
            latencyMs: Date.now() - start,
            message:
              `LiteLLM authenticated via ${path} (${modelsSample.length} model id(s) sample). ` +
              `key=${resolved.source.key} url=${resolved.source.url}` +
              (usedSkPrefix
                ? '. NOTE: key worked only with sk- prefix — re-Save Provisioning as sk-<your-secret> so chat/completions match.'
                : ''),
            modelsSample,
            suggestedMasterKey: usedSkPrefix ? key : undefined,
          };
        }

        lastAuthErr = `HTTP ${res.status} from ${path}`;
        if (res.status === 401 || res.status === 403) {
          // try next key candidate
          continue outer;
        }
      } catch (err: unknown) {
        const e = err as { name?: string; message?: string; cause?: { code?: string; message?: string } };
        lastAuthErr =
          e?.name === 'AbortError'
            ? 'timeout'
            : [e?.message, e?.cause?.code, e?.cause?.message].filter(Boolean).join(' — ');
      }
    }
  }

  void workingKey;

  if (authStatus === 401 || authStatus === 403) {
    const missingSkHint = !resolved.masterKey.startsWith('sk-')
      ? ` Your saved key has no sk- prefix. If Coolify set LITELLM_MASTER_KEY=sk-\${SERVICE_PASSWORD_…}, paste sk-${resolved.masterKey.slice(0, 6)}… (full sk- + secret), Save, Probe.`
      : '';
    return {
      ok: false,
      configured: true,
      reachable: true,
      authenticated: false,
      statusCode: authStatus,
      latencyMs: Date.now() - start,
      message:
        `LiteLLM reachable but master key rejected (HTTP ${authStatus}). ` +
        `Copy the exact resolved LITELLM_MASTER_KEY from the LiteLLM Coolify project (must match character-for-character).` +
        missingSkHint,
    };
  }

  if (!reachable) {
    return {
      ok: false,
      configured: true,
      reachable: false,
      authenticated: false,
      statusCode: 0,
      latencyMs: Date.now() - start,
      message:
        `LiteLLM probe failed: ${lastAuthErr || 'network error'}. ` +
        `From elsxglobal-app prefer Docker DNS (http://<litellm-container>:4000) on the coolify network.`,
    };
  }

  return {
    ok: false,
    configured: true,
    reachable: true,
    authenticated: false,
    statusCode: statusCode || authStatus,
    latencyMs: Date.now() - start,
    message: `LiteLLM reachable but /models failed: ${lastAuthErr || `HTTP ${statusCode}`}.`,
    modelsSample,
  };
}
