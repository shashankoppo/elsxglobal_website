import { createClient } from '@/lib/supabase/resilientClient';
import {
  isLoopbackRuntimeUrl,
  normalizeWorkerdUrl,
  probeWorkerdAt,
  workerdBaseUrl,
} from '@/lib/workers/inventory';

export interface Worker {
  id: string;
  userId: string;
  name: string;
  slug: string;
  code: string;
  runtime: 'v8_isolate';
  status: 'running' | 'stopped' | 'error';
  routes: string[];
  envVars: Record<string, string>;
  memoryMb: number;
  cpuMs: number;
  deployedAt: string;
  lastModified: string;
  invocations24h: number;
  errorsRate: number;
}

export interface WorkerLog {
  timestamp: string;
  level: 'log' | 'error' | 'warn';
  message: string;
}

export interface WorkerMetrics {
  requests: number | null;
  errors: number | null;
  p50Ms: number | null;
  p99Ms: number | null;
  cpuTimeMs: number | null;
  published: boolean;
  detail: string;
}

export type WorkerdAdapterResolution = {
  url: string;
  source: 'env' | 'settings';
  loopback: boolean;
};

const INVOKE_TIMEOUT_MS = 5_000;
const UNPUBLISHED_METRICS_DETAIL =
  'Workerd adapter metrics are unpublished while the daemon is down, unconfigured, or did not return a metrics payload. Null is not a healthy zero.';

function unpublishedWorkerMetrics(): WorkerMetrics {
  return {
    requests: null,
    errors: null,
    p50Ms: null,
    p99Ms: null,
    cpuTimeMs: null,
    published: false,
    detail: UNPUBLISHED_METRICS_DETAIL,
  };
}

function metricNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function looksLikeManagementCatalog(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const rec = payload as Record<string, unknown>;
  if (typeof rec.service === 'string' && /workerd API/i.test(rec.service)) return true;
  return Array.isArray(rec.routes) && rec.status == null && rec.invoked == null;
}

function parseInvokePayload(payload: unknown): { status: number; headers: Record<string, string>; body: string } | null {
  if (!payload || typeof payload !== 'object') return null;
  const rec = payload as Record<string, unknown>;
  if (rec.invoked !== true && rec.executed !== true) return null;
  const status = typeof rec.status === 'number' ? rec.status : typeof rec.statusCode === 'number' ? rec.statusCode : null;
  if (status == null || status < 100 || status > 599) return null;
  const headers: Record<string, string> = {};
  if (rec.headers && typeof rec.headers === 'object' && !Array.isArray(rec.headers)) {
    for (const [key, value] of Object.entries(rec.headers as Record<string, unknown>)) {
      if (typeof value === 'string') headers[key] = value;
    }
  }
  const body = rec.body == null ? '' : typeof rec.body === 'string' ? rec.body : JSON.stringify(rec.body);
  return { status, headers, body };
}

export interface WorkerdResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * workerd runtime adapter for this deployment.
 * Stores worker code in Supabase and talks to WORKERD_API_URL when that adapter is configured.
 */
export class WorkerdClient {
  private config: Record<string, any>;
  private configLoaded: boolean = false;

  /**
   * Initializes the workerd manager.
   * @param config Optional initial configuration object (e.g. from provisioning_settings).
   */
  constructor(config?: Record<string, any>) {
    this.config = config ? { ...config } : {};
  }

  /**
   * Resolves a configuration value from explicit config, Supabase provisioning_settings row id=1, or environment variables.
   */
  private async getConfigValue(key: string, envVar?: string): Promise<string | undefined> {
    if (this.config[key] !== undefined && this.config[key] !== '') {
      return String(this.config[key]);
    }

    if (!this.configLoaded) {
      try {
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (supabaseUrl && supabaseServiceKey) {
          const supabase = createClient(supabaseUrl, supabaseServiceKey);
          const { data } = await supabase.from('provisioning_settings').select('*').eq('id', 1).single();
          if (data) {
            this.config = { ...data, ...this.config };
          }
        }
      } catch (err: any) {
        console.warn('[WorkerdClient] Failed to load configuration from Supabase:', err.message);
      }
      this.configLoaded = true;
    }

    if (this.config[key] !== undefined && this.config[key] !== '') {
      return String(this.config[key]);
    }

    if (envVar && process.env[envVar] !== undefined && process.env[envVar] !== '') {
      return process.env[envVar];
    }

    return undefined;
  }

  /**
   * Returns a Supabase admin client instance.
   */
  private getSupabaseAdmin() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error('Supabase admin credentials missing (NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY)');
    }

    return createClient(supabaseUrl, supabaseServiceKey);
  }

  /**
   * Resolves WORKERD_API_URL or a configured adapter URL.
   * Does not fall back to the default localhost:8787 address.
   */
  async resolveAdapter(): Promise<WorkerdAdapterResolution | null> {
    const fromEnv = workerdBaseUrl();
    if (fromEnv) {
      return { url: fromEnv, source: 'env', loopback: isLoopbackRuntimeUrl(fromEnv) };
    }
    const fromSettings = normalizeWorkerdUrl(await this.getConfigValue('workerd_api_url'));
    if (fromSettings) {
      return { url: fromSettings, source: 'settings', loopback: isLoopbackRuntimeUrl(fromSettings) };
    }
    return null;
  }

  async probeAdapter(): Promise<WorkerdAdapterResolution & { reachable: boolean } | null> {
    const adapter = await this.resolveAdapter();
    if (!adapter) return null;
    const probe = await probeWorkerdAt(adapter.url);
    return { ...adapter, reachable: probe.reachable };
  }

  /**
   * Dispatches an HTTP request to the workerd management API daemon.
   * @param endpoint Management endpoint path
   * @param method HTTP method
   * @param body Optional request payload
   */
  private async fetchWorkerdAPI(endpoint: string, method: string = 'GET', body?: any): Promise<Response> {
    const adapter = await this.resolveAdapter();
    if (!adapter) {
      throw new Error('WORKERD_UNCONFIGURED');
    }
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;

    return fetch(`${adapter.url}${cleanEndpoint}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  /**
   * Sends the inbound HTTP request to the configured workerd adapter.
   * Returns null when the adapter did not execute the worker.
   */
  async invokeOnAdapter(
    adapterUrl: string,
    workerName: string,
    script: string,
    request: Request,
    env: Record<string, { type: string; resource: string }> = {},
  ): Promise<Response | null> {
    const inboundUrl = new URL(request.url);
    const headers: Record<string, string> = {};
    request.headers.forEach((value, key) => {
      headers[key] = value;
    });
    const body =
      request.method === 'GET' || request.method === 'HEAD' ? '' : await request.clone().text().catch(() => '');
    const payload = {
      name: workerName,
      slug: workerName,
      script,
      method: request.method,
      url: request.url,
      path: inboundUrl.pathname + inboundUrl.search,
      headers,
      body,
      env,
    };
    const endpoints = [
      `/api/workers/${encodeURIComponent(workerName)}/invoke`,
      `/workers/${encodeURIComponent(workerName)}/invoke`,
    ];

    for (const endpoint of endpoints) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), INVOKE_TIMEOUT_MS);
      try {
        const res = await fetch(`${adapterUrl}${endpoint}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json, text/plain, */*',
            'X-VaultHost-Worker-Invoke': '1',
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        const invokedHeader = res.headers.get('x-workerd-invoke') || res.headers.get('x-vaulthost-workerd');
        const contentType = res.headers.get('content-type') || '';
        if (invokedHeader === '1') {
          const passthrough = new Headers(res.headers);
          passthrough.delete('content-encoding');
          passthrough.delete('transfer-encoding');
          return new Response(res.body, { status: res.status, headers: passthrough });
        }
        if (res.status === 404 || res.status === 405 || res.status === 501) {
          continue;
        }
        if (!contentType.includes('application/json')) {
          continue;
        }
        const parsed: unknown = await res.json().catch(() => null);
        if (looksLikeManagementCatalog(parsed)) {
          continue;
        }
        const invokeResult = parseInvokePayload(parsed);
        if (invokeResult) {
          return new Response(invokeResult.body, {
            status: invokeResult.status,
            headers: invokeResult.headers,
          });
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'invoke failed';
        const aborted = err instanceof Error && (err.name === 'AbortError' || message.includes('aborted'));
        if (aborted) {
          throw new Error('WORKERD_INVOKE_TIMEOUT');
        }
        console.warn('[WorkerdClient] workerd invoke call error:', message);
      } finally {
        clearTimeout(timer);
      }
    }
    return null;
  }

  /**
   * Generates a Cap'n Proto configuration string for the Cloudflare workerd runtime.
   * @param worker Worker entity configuration
   */
  generateWorkerConfig(worker: Worker): string {
    const escapedCode = JSON.stringify(worker.code || '');
    const bindingEntries = Object.entries(worker.envVars || {});
    const bindingsCapnp = bindingEntries.length > 0
      ? bindingEntries.map(([k, v]) => `          (name = "${k}", text = ${JSON.stringify(v)})`).join(',\n')
      : '';

    return [
      'using Workerd = import "/workerd/workerd.capnp";',
      '',
      'const config :Workerd.Config = (',
      '  services = [',
      '    (',
      `      name = "${worker.slug}",`,
      '      worker = (',
      '        modules = [',
      `          (name = "worker.js", esModule = ${escapedCode}),`,
      '        ],',
      '        compatibilityDate = "2024-01-01",',
      '        bindings = [',
      bindingsCapnp,
      '        ],',
      '      ),',
      '    ),',
      '  ],',
      '  sockets = [',
      '    (',
      '      name = "http",',
      '      address = "*:8080",',
      '      http = (),',
      `      service = "${worker.slug}",`,
      '    ),',
      '  ],',
      ');',
    ].join('\n');
  }

  /**
   * Deploys a new worker or updates an existing worker script and configuration.
   * @param userId Owner user ID
   * @param name Worker friendly name
   * @param code JavaScript / TypeScript isolate script code
   * @param routes List of URL routing patterns
   * @param envVars Environment variables key-value map
   */
  async deployWorker(
    userId: string,
    name: string,
    code: string,
    routes: string[],
    envVars: Record<string, string>
  ): Promise<WorkerdResponse<Worker>> {
    try {
      const slug = name.toLowerCase().replace(/[^a-z0-9-]/g, '-');
      const now = new Date().toISOString();

      const worker: Worker = {
        id: crypto.randomUUID(),
        userId,
        name,
        slug,
        code,
        runtime: 'v8_isolate',
        status: 'running',
        routes,
        envVars: envVars || {},
        memoryMb: 128,
        cpuMs: 50,
        deployedAt: now,
        lastModified: now,
        invocations24h: 0,
        errorsRate: 0,
      };

      // 1. Store worker in Supabase
      try {
        const supabase = this.getSupabaseAdmin();
        const { data: existing } = await supabase
          .from('cloud_workers')
          .select('id')
          .or(`tenant_id.eq.${userId},user_id.eq.${userId}`)
          .eq('name', name)
          .maybeSingle();

        if (existing?.id) {
          worker.id = existing.id;
        }

        await supabase.from('cloud_workers').upsert({
          id: worker.id,
          tenant_id: userId,
          name: worker.name,
          route_pattern: routes.join(','),
          script_code: worker.code,
          runtime: worker.runtime,
          memory_limit_mb: worker.memoryMb,
          cpu_limit_ms: worker.cpuMs,
          status: 'running',
          updated_at: now,
        });
      } catch (dbErr: any) {
        console.warn('[WorkerdClient] DB upsert warning:', dbErr.message);
      }

      // 2. Push config and code to workerd daemon API
      try {
        const configString = this.generateWorkerConfig(worker);
        const deployPayload = {
          id: worker.id,
          name: worker.name,
          slug: worker.slug,
          code: worker.code,
          routes: worker.routes,
          envVars: worker.envVars,
          capnpConfig: configString,
        };

        const res = await this.fetchWorkerdAPI('/api/workers/deploy', 'POST', deployPayload);
        if (!res.ok) {
          const errText = await res.text();
          console.warn('[WorkerdClient] workerd daemon returned error:', errText);
        }
      } catch (daemonErr: any) {
        console.warn('[WorkerdClient] workerd daemon call error:', daemonErr.message);
      }

      return { success: true, data: worker };
    } catch (error: any) {
      return { success: false, error: error.message || 'Unknown error occurred while deploying worker' };
    }
  }

  /**
   * Deletes a worker from the workerd runtime and marks it removed in the database.
   * @param workerId Unique identifier of the worker
   */
  async deleteWorker(workerId: string): Promise<WorkerdResponse<void>> {
    try {
      let slug = workerId;
      try {
        const supabase = this.getSupabaseAdmin();
        const { data } = await supabase.from('cloud_workers').select('name').eq('id', workerId).single();
        if (data?.name) {
          slug = data.name.toLowerCase().replace(/[^a-z0-9-]/g, '-');
        }

        await supabase.from('cloud_workers').delete().eq('id', workerId);
      } catch (dbErr: any) {
        console.warn('[WorkerdClient] DB deletion warning:', dbErr.message);
      }

      try {
        const res = await this.fetchWorkerdAPI(`/api/workers/${encodeURIComponent(slug)}`, 'DELETE');
        if (!res.ok && res.status !== 404) {
          const errText = await res.text();
          console.warn('[WorkerdClient] workerd daemon delete warning:', errText);
        }
      } catch (daemonErr: any) {
        console.warn('[WorkerdClient] workerd daemon delete error:', daemonErr.message);
      }

      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message || 'Unknown error occurred while deleting worker' };
    }
  }

  /**
   * Fetches the latest execution logs for a specified worker.
   * @param workerId Identifier of the worker
   * @param lines Number of log lines to retrieve (default: 100)
   */
  async getWorkerLogs(workerId: string, lines: number = 100): Promise<WorkerdResponse<WorkerLog[]>> {
    try {
      let slug = workerId;
      try {
        const supabase = this.getSupabaseAdmin();
        const { data } = await supabase.from('cloud_workers').select('name').eq('id', workerId).single();
        if (data?.name) {
          slug = data.name.toLowerCase().replace(/[^a-z0-9-]/g, '-');
        }
      } catch {
        // Fallback
      }

      // Try fetching from daemon REST API
      try {
        const res = await this.fetchWorkerdAPI(`/api/workers/${encodeURIComponent(slug)}/logs?lines=${lines}`, 'GET');
        if (res.ok) {
          const rawLogs = await res.json();
          if (Array.isArray(rawLogs)) {
            const logs: WorkerLog[] = rawLogs.map((l: any) => ({
              timestamp: l.timestamp || new Date().toISOString(),
              level: l.level || 'log',
              message: l.message || '',
            }));
            return { success: true, data: logs };
          }
        }
      } catch (err: any) {
        console.warn('[WorkerdClient] Daemon logs fetch failed, checking DB:', err.message);
      }

      // Fallback: check cloud_worker_logs table in Supabase
      try {
        const supabase = this.getSupabaseAdmin();
        const { data: dbLogs } = await supabase
          .from('cloud_worker_logs')
          .select('*')
          .eq('worker_id', workerId)
          .order('timestamp', { ascending: false })
          .limit(lines);

        if (dbLogs) {
          const logs: WorkerLog[] = dbLogs.map((l: any) => ({
            timestamp: l.timestamp,
            level: l.level === 'error' ? 'error' : l.level === 'warn' ? 'warn' : 'log',
            message: l.message || '',
          }));
          return { success: true, data: logs };
        }
      } catch {
        // Gracefully ignore
      }

      return { success: true, data: [] };
    } catch (error: any) {
      return { success: false, error: error.message || 'Unknown error occurred while fetching worker logs' };
    }
  }

  /**
   * Retrieves runtime metrics for the specified worker.
   * @param workerId Identifier of the worker
   */
  async getWorkerMetrics(workerId: string): Promise<WorkerdResponse<WorkerMetrics>> {
    try {
      let slug = workerId;
      try {
        const supabase = this.getSupabaseAdmin();
        const { data } = await supabase.from('cloud_workers').select('name').eq('id', workerId).single();
        if (data?.name) {
          slug = data.name.toLowerCase().replace(/[^a-z0-9-]/g, '-');
        }
      } catch {
        // Fallback
      }

      try {
        const res = await this.fetchWorkerdAPI(`/api/workers/${encodeURIComponent(slug)}/metrics`, 'GET');
        if (res.ok) {
          const raw: unknown = await res.json().catch(() => null);
          if (raw && typeof raw === 'object' && !looksLikeManagementCatalog(raw)) {
            const rec = raw as Record<string, unknown>;
            const metrics: WorkerMetrics = {
              requests: metricNumber(rec.requests),
              errors: metricNumber(rec.errors),
              p50Ms: metricNumber(rec.p50Ms ?? rec.p50_ms),
              p99Ms: metricNumber(rec.p99Ms ?? rec.p99_ms),
              cpuTimeMs: metricNumber(rec.cpuTimeMs ?? rec.cpu_time_ms),
              published: true,
              detail: 'These figures came from the configured workerd adapter. They are not a worldwide fleet meter.',
            };
            if (
              metrics.requests != null ||
              metrics.errors != null ||
              metrics.p50Ms != null ||
              metrics.p99Ms != null ||
              metrics.cpuTimeMs != null
            ) {
              return { success: true, data: metrics };
            }
          }
        }
      } catch (daemonErr: any) {
        if (daemonErr?.message !== 'WORKERD_UNCONFIGURED') {
          console.warn('[WorkerdClient] Daemon metrics fetch error:', daemonErr.message);
        }
      }

      return { success: true, data: unpublishedWorkerMetrics() };
    } catch (error: any) {
      return { success: false, error: error.message || 'Unknown error occurred while fetching worker metrics' };
    }
  }

  /**
   * Sets the execution status of a worker (running or stopped).
   * @param workerId Identifier of the worker
   * @param status Target status ('running' or 'stopped')
   */
  async setWorkerStatus(workerId: string, status: 'running' | 'stopped'): Promise<WorkerdResponse<void>> {
    try {
      let slug = workerId;
      try {
        const supabase = this.getSupabaseAdmin();
        const { data } = await supabase.from('cloud_workers').select('name').eq('id', workerId).single();
        if (data?.name) {
          slug = data.name.toLowerCase().replace(/[^a-z0-9-]/g, '-');
        }

        await supabase.from('cloud_workers').update({
          status: status === 'stopped' ? 'suspended' : 'running',
          updated_at: new Date().toISOString(),
        }).eq('id', workerId);
      } catch (dbErr: any) {
        console.warn('[WorkerdClient] DB status update warning:', dbErr.message);
      }

      try {
        const res = await this.fetchWorkerdAPI(`/api/workers/${encodeURIComponent(slug)}/status`, 'POST', { status });
        if (!res.ok) {
          const errText = await res.text();
          console.warn('[WorkerdClient] workerd status update warning:', errText);
        }
      } catch (daemonErr: any) {
        console.warn('[WorkerdClient] workerd daemon status call error:', daemonErr.message);
      }

      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message || 'Unknown error occurred while setting worker status' };
    }
  }

  /**
   * Lists all workers belonging to a user.
   * @param userId Owner user ID
   */
  async listWorkers(userId: string): Promise<WorkerdResponse<Worker[]>> {
    try {
      const supabase = this.getSupabaseAdmin();
      const { data, error } = await supabase
        .from('cloud_workers')
        .select('*')
        .or(`tenant_id.eq.${userId},user_id.eq.${userId}`);

      if (error) {
        return { success: false, error: `Failed to query workers: ${error.message}` };
      }

      const workers: Worker[] = (data || []).map((row: any) => ({
        id: row.id,
        userId: row.tenant_id || row.user_id,
        name: row.name,
        slug: row.name.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
        code: row.script_code || '',
        runtime: 'v8_isolate',
        status: row.status === 'suspended' ? 'stopped' : (row.status || 'running'),
        routes: row.route_pattern ? row.route_pattern.split(',') : [],
        envVars: {},
        memoryMb: row.memory_limit_mb || 128,
        cpuMs: row.cpu_limit_ms || 50,
        deployedAt: row.created_at,
        lastModified: row.updated_at,
        invocations24h: 0,
        errorsRate: 0,
      }));

      return { success: true, data: workers };
    } catch (error: any) {
      return { success: false, error: error.message || 'Unknown error occurred while listing workers' };
    }
  }
}
