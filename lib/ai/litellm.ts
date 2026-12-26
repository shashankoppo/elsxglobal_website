import {
  normalizeLiteLLMBaseUrl,
  normalizeLiteLLMMasterKey,
  resolveLiteLLMConfig,
  looksLikeUnsubstitutedTemplate,
  probeLiteLLM,
  type LiteLLMProbeResult,
} from '@/lib/ai/litellmConfig';
import { getServiceRoleClient } from '@/lib/supabase/service-role';

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ChatResponse {
  id: string;
  model: string;
  choices: Array<{
    message: ChatMessage;
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export interface Model {
  id: string;
  object: 'model';
  created: number;
  owned_by: string;
}

export interface UsageStats {
  totalTokens: number;
  totalCost: number;
  requestCount: number;
  period: string;
}

export interface LiteLLMResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * LiteLLM AI Proxy Client.
 * Provides OpenAI-compatible chat, embeddings, model discovery, key generation, and usage tracking.
 */
export class LiteLLMClient {
  private config: Record<string, any>;
  private configLoaded: boolean = false;

  /**
   * Initializes the LiteLLM client.
   * @param config Optional initial configuration object (e.g. from provisioning_settings).
   */
  constructor(config?: Record<string, any>) {
    this.config = config ? { ...config } : {};
  }

  private async loadProvisioningConfig(): Promise<void> {
    if (this.configLoaded) return;
    try {
      const supabase = getServiceRoleClient();
      const { data } = await supabase.from('provisioning_settings').select('*').eq('id', 1).maybeSingle();
      if (data) {
        this.config = { ...data, ...this.config };
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn('[LiteLLMClient] Failed to load configuration from Supabase:', message);
    }
    this.configLoaded = true;
  }

  private async resolvedEndpoint(): Promise<{ baseUrl: string; masterKeys: string[] }> {
    await this.loadProvisioningConfig();
    const resolved = resolveLiteLLMConfig(this.config);
    if (!resolved.baseUrl) {
      throw new Error(resolved.issues[0] || 'LiteLLM base URL is not set.');
    }
    const baseUrl = resolved.baseUrl;
    const masterKey = normalizeLiteLLMMasterKey(resolved.masterKey);
    if (!masterKey) {
      throw new Error(
        resolved.issues[0] ||
          'LiteLLM master key missing. Set it under Admin → Provisioning (resolved secret, not a Coolify template).'
      );
    }
    if (looksLikeUnsubstitutedTemplate(masterKey)) {
      throw new Error('LiteLLM master key looks like an unsubstituted Coolify ${VAR} template.');
    }
    const keys = masterKey.startsWith('sk-') ? [masterKey] : [masterKey, `sk-${masterKey}`];
    return {
      baseUrl: normalizeLiteLLMBaseUrl(baseUrl),
      masterKeys: keys,
    };
  }

  /**
   * Sends an authenticated request to LiteLLM server using the master key.
   * Tries /v1-prefixed paths when a bare OpenAI path returns 404.
   * Retries with sk- prefix if the first key form returns 401.
   */
  private async fetchLiteLLM(
    endpoint: string,
    method: string = 'GET',
    body?: unknown,
    opts?: { timeoutMs?: number }
  ): Promise<Response> {
    const { baseUrl, masterKeys } = await this.resolvedEndpoint();
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const pathCandidates =
      cleanEndpoint.startsWith('/v1/') || cleanEndpoint === '/health' || cleanEndpoint.startsWith('/health/')
        ? [cleanEndpoint]
        : [cleanEndpoint.startsWith('/v1') ? cleanEndpoint : `/v1${cleanEndpoint}`, cleanEndpoint];

    const timeoutMs = Math.max(
      3_000,
      opts?.timeoutMs ?? (Number(process.env.AGENT_CHAT_TIMEOUT_MS || 28_000) || 28_000)
    );

    let last: Response | null = null;
    for (const key of masterKeys) {
      for (const path of pathCandidates) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetch(`${baseUrl}${path}`, {
            method,
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              Authorization: `Bearer ${key}`,
            },
            body: body ? JSON.stringify(body) : undefined,
            signal: controller.signal,
          });
          last = res;
          if (res.status === 404) continue;
          if (res.status === 401 || res.status === 403) break; // try next key form
          return res;
        } catch (err: unknown) {
          if (err instanceof Error && err.name === 'AbortError') {
            throw new Error(`LiteLLM request timed out after ${timeoutMs}ms`);
          }
          throw err;
        } finally {
          clearTimeout(timer);
        }
      }
    }
    return last as Response;
  }

  /**
   * Generates a chat completion using the OpenAI-compatible endpoint.
   * @param model Model identifier (e.g. 'gpt-4o', 'claude-3-5-sonnet-20240620')
   * @param messages Conversation message history
   * @param options Hyperparameters (temperature, max_tokens, stream)
   */
  async chat(
    model: string,
    messages: ChatMessage[],
    options?: { temperature?: number; max_tokens?: number; stream?: boolean }
  ): Promise<LiteLLMResponse<ChatResponse>> {
    try {
      const payload = {
        model,
        messages,
        ...options,
      };

      const res = await this.fetchLiteLLM('/chat/completions', 'POST', payload);
      if (!res.ok) {
        const errText = await res.text();
        return { success: false, error: `LiteLLM chat completion error: ${errText}` };
      }

      if (options?.stream) {
        return { success: false, error: 'Use chatStream for streamed completions' };
      }

      const data: ChatResponse = await res.json();
      return { success: true, data };
    } catch (error: any) {
      return { success: false, error: error.message || 'Unknown error occurred during chat completion' };
    }
  }

  /**
   * OpenAI-compatible chat with optional tools (function calling).
   * Used by the modular assistant plane.
   */
  async chatRaw(
    model: string,
    messages: unknown[],
    options?: {
      temperature?: number;
      max_tokens?: number;
      tools?: unknown[];
      tool_choice?: 'auto' | 'none' | object;
      timeoutMs?: number;
    }
  ): Promise<LiteLLMResponse<Record<string, unknown>>> {
    try {
      const payload: Record<string, unknown> = {
        model,
        messages,
        temperature: options?.temperature ?? 0.3,
        max_tokens: options?.max_tokens ?? 1200,
      };
      if (options?.tools?.length) {
        payload.tools = options.tools;
        payload.tool_choice = options.tool_choice ?? 'auto';
      }
      const res = await this.fetchLiteLLM('/chat/completions', 'POST', payload, {
        timeoutMs: options?.timeoutMs,
      });
      if (!res.ok) {
        const errText = await res.text();
        return { success: false, error: `LiteLLM chat error: ${errText.slice(0, 400)}` };
      }
      const data = (await res.json()) as Record<string, unknown>;
      return { success: true, data };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Chat failed';
      return { success: false, error: message };
    }
  }

  async chatStream(
    model: string,
    messages: unknown[],
    options?: { temperature?: number; max_tokens?: number }
  ): Promise<LiteLLMResponse<Response>> {
    try {
      const payload: Record<string, unknown> = {
        model,
        messages,
        temperature: options?.temperature ?? 0.3,
        max_tokens: options?.max_tokens ?? 1200,
        stream: true,
      };
      const res = await this.fetchLiteLLM('/chat/completions', 'POST', payload, { timeoutMs: 60_000 });
      if (!res.ok || !res.body) {
        const errText = await res.text().catch(() => '');
        return { success: false, error: `LiteLLM stream error: ${errText.slice(0, 400)}` };
      }
      return { success: true, data: res };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Stream failed';
      return { success: false, error: message };
    }
  }

  /**
   * Generates vector embeddings for the provided input text(s).
   * @param model Embedding model name (e.g. 'text-embedding-3-small')
   * @param input Single text string or array of texts
   */
  async embed(model: string, input: string | string[]): Promise<LiteLLMResponse<any>> {
    try {
      const payload = { model, input };
      const res = await this.fetchLiteLLM('/embeddings', 'POST', payload);
      if (!res.ok) {
        const errText = await res.text();
        return { success: false, error: `LiteLLM embedding error: ${errText}` };
      }

      const data = await res.json();
      return { success: true, data };
    } catch (error: any) {
      return { success: false, error: error.message || 'Unknown error occurred during embeddings generation' };
    }
  }

  /**
   * Live reachability + /models probe. Does not invent provider health.
   */
  async probeRuntime(opts?: { timeoutMs?: number }): Promise<LiteLLMProbeResult> {
    await this.loadProvisioningConfig();
    return probeLiteLLM(this.config, opts);
  }

  /**
   * Lists available LLM models proxied through this LiteLLM instance.
   */
  async listModels(): Promise<LiteLLMResponse<Model[]>> {
    try {
      const res = await this.fetchLiteLLM('/models', 'GET');
      if (!res.ok) {
        const errText = await res.text();
        if (res.status === 401 || res.status === 403) {
          return {
            success: false,
            error:
              `LiteLLM rejected the master key (HTTP ${res.status}). ` +
              'Paste the resolved key from the LiteLLM Coolify project into Admin → Provisioning and Save.',
          };
        }
        return { success: false, error: `Failed to list models: ${errText.slice(0, 240)}` };
      }

      const json = await res.json();
      const rawList: any[] = Array.isArray(json) ? json : json.data || [];
      const models: Model[] = rawList.map((m) => ({
        id: m.id || m.model_name || '',
        object: 'model',
        created: m.created || Date.now(),
        owned_by: m.owned_by || 'litellm',
      }));

      return { success: true, data: models };
    } catch (error: any) {
      return { success: false, error: error.message || 'Unknown error occurred while listing models' };
    }
  }

  /**
   * Retrieves aggregated usage statistics for a specific customer.
   * @param customerId Customer identifier
   * @param period Query timeframe ('day' or 'month')
   */
  async getUsage(customerId: string, period: 'day' | 'month'): Promise<LiteLLMResponse<UsageStats>> {
    try {
      const res = await this.fetchLiteLLM(`/usage?customer_id=${encodeURIComponent(customerId)}&period=${period}`, 'GET');
      if (!res.ok) {
        // Fallback to spend calculate if /usage is not enabled
        const spendRes = await this.fetchLiteLLM(`/spend/calculate?user_id=${encodeURIComponent(customerId)}`, 'GET');
        if (spendRes.ok) {
          const spendData = await spendRes.json();
          return {
            success: true,
            data: {
              totalTokens: spendData.total_tokens || 0,
              totalCost: spendData.total_spend || 0,
              requestCount: spendData.total_requests || 0,
              period,
            },
          };
        }
        const errText = await res.text();
        return { success: false, error: `Failed to get usage stats: ${errText}` };
      }

      const data = await res.json();
      return {
        success: true,
        data: {
          totalTokens: data.total_tokens || 0,
          totalCost: data.total_cost || data.spend || 0,
          requestCount: data.request_count || 0,
          period,
        },
      };
    } catch (error: any) {
      return { success: false, error: error.message || 'Unknown error occurred while getting usage statistics' };
    }
  }

  /**
   * Generates a new scoped virtual API key for a customer with specific model permissions.
   * @param customerId Customer user ID
   * @param models Permitted models list
   */
  async addCustomerKey(customerId: string, models: string[]): Promise<LiteLLMResponse<{ key: string; keyName?: string }>> {
    try {
      const payload = {
        user_id: customerId,
        models,
        duration: '90d',
      };

      const res = await this.fetchLiteLLM('/key/generate', 'POST', payload);
      if (!res.ok) {
        const errText = await res.text();
        return { success: false, error: `Failed to generate customer key: ${errText}` };
      }

      const data = await res.json();
      return {
        success: true,
        data: {
          key: data.key,
          keyName: data.key_name,
        },
      };
    } catch (error: any) {
      return { success: false, error: error.message || 'Unknown error occurred while generating customer key' };
    }
  }

  /**
   * Revokes an issued virtual customer key by its token hash or identifier.
   * @param keyHash Virtual key string or hash
   */
  async revokeCustomerKey(keyHash: string): Promise<LiteLLMResponse<void>> {
    try {
      const payload = { keys: [keyHash] };
      const res = await this.fetchLiteLLM('/key/delete', 'POST', payload);
      if (!res.ok) {
        const errText = await res.text();
        return { success: false, error: `Failed to revoke key: ${errText}` };
      }

      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message || 'Unknown error occurred while revoking customer key' };
    }
  }

  /**
   * Transparently proxies an incoming HTTP Request to LiteLLM with customer API key authorization.
   * @param req Standard Fetch Request object
   * @param customerApiKey Customer's virtual API key
   */
  async proxyRequest(req: Request, customerApiKey: string): Promise<LiteLLMResponse<any>> {
    try {
      await this.loadProvisioningConfig();
      const resolved = resolveLiteLLMConfig(this.config);
      if (!resolved.baseUrl) {
        return { success: false, error: resolved.issues[0] || 'LiteLLM base URL is not set.' };
      }
      const baseUrl = resolved.baseUrl;

      let pathname = '/v1/chat/completions';
      try {
        const parsed = new URL(req.url);
        pathname = parsed.pathname;
      } catch {
        // Fallback
      }

      let body: any;
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        body = await req.text();
      }

      const res = await fetch(`${baseUrl}${pathname}`, {
        method: req.method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${normalizeLiteLLMMasterKey(customerApiKey)}`,
        },
        body,
      });

      const responseText = await res.text();
      let responseData: any;
      try {
        responseData = JSON.parse(responseText);
      } catch {
        responseData = responseText;
      }

      if (!res.ok) {
        return {
          success: false,
          error: typeof responseData === 'string' ? responseData : JSON.stringify(responseData),
        };
      }

      return { success: true, data: responseData };
    } catch (error: any) {
      return { success: false, error: error.message || 'Unknown error occurred while proxying request' };
    }
  }
}
