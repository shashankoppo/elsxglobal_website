/**
 * NameSilo Domain API client.
 * Live: https://www.namesilo.com/api
 * Sandbox: https://sandbox.namesilo.com/api (separate sandbox key from NameSilo).
 * Requests are GET. The API key is never written into thrown errors or logs.
 */

export const NAMESILO_LIVE_API = 'https://www.namesilo.com/api';
export const NAMESILO_SANDBOX_API = 'https://sandbox.namesilo.com/api';

const SUCCESS_CODES = new Set(['300', '301', '302']);

export type NameSiloConfig = {
  apiKey: string;
  sandbox?: boolean;
};

export type NameSiloAvailability = {
  domain: string;
  available: boolean;
  premium: boolean;
  invalid: boolean;
};

export type NameSiloDomainInfo = {
  domain: string;
  status: string;
  created: string;
  expires: string;
  locked: boolean;
  privacy: boolean;
  nameservers: string[];
};

export type NameSiloResult<T> = {
  ok: boolean;
  code: string;
  detail: string;
  pending: boolean;
  data?: T;
};

type FetchLike = typeof fetch;

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
}

function redact(message: string, apiKey: string): string {
  if (!apiKey) return message;
  return message.split(apiKey).join('[redacted]');
}

function asList(value: unknown): unknown[] {
  if (value == null || value === '') return [];
  if (Array.isArray(value)) return value;
  if (typeof value === 'object' && value && 'domain' in (value as Record<string, unknown>)) {
    const domain = (value as { domain: unknown }).domain;
    return Array.isArray(domain) ? domain : [domain];
  }
  return [value];
}

function domainName(entry: unknown): string {
  if (typeof entry === 'string') return entry.trim().toLowerCase();
  if (entry && typeof entry === 'object') {
    const row = entry as Record<string, unknown>;
    return text(row.domain || row['#text'] || row.name).toLowerCase();
  }
  return '';
}

function truthyFlag(value: unknown): boolean {
  const raw = text(value).toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes';
}

export function namesiloEndpoint(sandbox: boolean): string {
  return sandbox ? NAMESILO_SANDBOX_API : NAMESILO_LIVE_API;
}

export function namesiloSuccess(code: string): boolean {
  return SUCCESS_CODES.has(code);
}

export function normalizeDomainName(raw: unknown): string {
  let value = text(raw).toLowerCase();
  value = value.replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/\.$/, '');
  if (value.startsWith('www.')) value = value.slice(4);
  return value;
}

export function isRegistrableDomain(domain: string): boolean {
  return /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(domain);
}

function xmlTag(xml: string, tag: string): string {
  const match = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i'));
  return match ? match[1].trim() : '';
}

function parseBody(body: string): Record<string, unknown> {
  const trimmed = body.trim();
  if (trimmed.startsWith('{')) {
    const json = JSON.parse(trimmed) as { reply?: Record<string, unknown> };
    return json.reply && typeof json.reply === 'object' ? json.reply : {};
  }
  return {
    code: xmlTag(trimmed, 'code'),
    detail: xmlTag(trimmed, 'detail'),
    balance: xmlTag(trimmed, 'balance'),
    message: xmlTag(trimmed, 'message'),
    domain: xmlTag(trimmed, 'domain'),
    order_amount: xmlTag(trimmed, 'order_amount'),
    created: xmlTag(trimmed, 'created'),
    expires: xmlTag(trimmed, 'expires'),
    status: xmlTag(trimmed, 'status'),
    locked: xmlTag(trimmed, 'locked'),
    private: xmlTag(trimmed, 'private'),
  };
}

export class NameSiloClient {
  private apiKey: string;
  private sandbox: boolean;
  private fetchImpl: FetchLike;

  constructor(config: NameSiloConfig, fetchImpl: FetchLike = fetch) {
    this.apiKey = text(config.apiKey);
    this.sandbox = Boolean(config.sandbox);
    this.fetchImpl = fetchImpl;
  }

  get environment(): 'sandbox' | 'live' {
    return this.sandbox ? 'sandbox' : 'live';
  }

  configured(): boolean {
    return this.apiKey.length > 0;
  }

  private async call(operation: string, params: Record<string, string> = {}): Promise<NameSiloResult<Record<string, unknown>>> {
    if (!this.apiKey) {
      return { ok: false, code: '', detail: 'NameSilo API key is not configured', pending: false };
    }
    const query = new URLSearchParams({
      version: '1',
      type: 'json',
      key: this.apiKey,
      ...params,
    });
    const url = `${namesiloEndpoint(this.sandbox)}/${operation}?${query.toString()}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await this.fetchImpl(url, {
        method: 'GET',
        headers: { Accept: 'application/json, text/xml' },
        signal: controller.signal,
      });
      const body = await res.text();
      if (!res.ok) {
        return {
          ok: false,
          code: String(res.status),
          detail: `NameSilo HTTP ${res.status}`,
          pending: false,
        };
      }
      const reply = parseBody(body);
      const code = text(reply.code);
      const detail = text(reply.detail || reply.message) || 'NameSilo returned no detail';
      return {
        ok: namesiloSuccess(code),
        code,
        detail: redact(detail, this.apiKey),
        pending: code === '400',
        data: reply,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'NameSilo request failed';
      return {
        ok: false,
        code: '',
        detail: redact(message === 'The operation was aborted.' ? 'NameSilo request timed out' : message, this.apiKey),
        pending: true,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async getAccountBalance(): Promise<NameSiloResult<{ balance: string; environment: 'sandbox' | 'live' }>> {
    const result = await this.call('getAccountBalance');
    return {
      ...result,
      data: result.ok
        ? { balance: text(result.data?.balance) || '0', environment: this.environment }
        : undefined,
    };
  }

  async checkAvailability(domains: string[]): Promise<NameSiloResult<NameSiloAvailability[]>> {
    const list = domains.map(normalizeDomainName).filter(isRegistrableDomain);
    if (list.length === 0) {
      return { ok: false, code: '', detail: 'Enter a valid domain name', pending: false };
    }
    const result = await this.call('checkRegisterAvailability', { domains: list.join(',') });
    if (!result.ok || !result.data) return { ...result, data: undefined };

    const available = new Map<string, { premium: boolean }>();
    for (const entry of asList(result.data.available)) {
      const name = domainName(entry);
      if (!name) continue;
      const premium = entry && typeof entry === 'object' ? truthyFlag((entry as Record<string, unknown>).premium) : false;
      available.set(name, { premium });
    }
    const unavailable = new Set(asList(result.data.unavailable).map(domainName).filter(Boolean));
    const invalid = new Set(asList(result.data.invalid).map(domainName).filter(Boolean));

    return {
      ...result,
      data: list.map((domain) => ({
        domain,
        available: available.has(domain),
        premium: available.get(domain)?.premium || false,
        invalid: invalid.has(domain) || (!available.has(domain) && !unavailable.has(domain)),
      })),
    };
  }

  async registerDomain(domain: string, years = 1): Promise<NameSiloResult<{ domain: string; orderAmount: string; code: string }>> {
    const name = normalizeDomainName(domain);
    const term = Math.min(10, Math.max(1, Math.trunc(years) || 1));
    const result = await this.call('registerDomain', {
      domain: name,
      years: String(term),
      private: '1',
      auto_renew: '0',
    });
    return {
      ...result,
      data: result.ok
        ? {
            domain: text(result.data?.domain) || name,
            orderAmount: text(result.data?.order_amount),
            code: result.code,
          }
        : undefined,
    };
  }

  async renewDomain(domain: string, years = 1): Promise<NameSiloResult<{ domain: string; orderAmount: string }>> {
    const name = normalizeDomainName(domain);
    const term = Math.min(10, Math.max(1, Math.trunc(years) || 1));
    const result = await this.call('renewDomain', { domain: name, years: String(term) });
    return {
      ...result,
      data: result.ok
        ? { domain: text(result.data?.domain) || name, orderAmount: text(result.data?.order_amount) }
        : undefined,
    };
  }

  async getDomainInfo(domain: string): Promise<NameSiloResult<NameSiloDomainInfo>> {
    const name = normalizeDomainName(domain);
    const result = await this.call('getDomainInfo', { domain: name });
    if (!result.ok || !result.data) return { ...result, data: undefined };
    const nameservers = asList(result.data.nameservers)
      .map((entry) => {
        if (typeof entry === 'string') return entry.trim().toLowerCase();
        if (entry && typeof entry === 'object') {
          const row = entry as Record<string, unknown>;
          return text(row.nameserver || row.nameservers || row['#text']).toLowerCase();
        }
        return '';
      })
      .filter(Boolean);
    return {
      ...result,
      data: {
        domain: name,
        status: text(result.data.status),
        created: text(result.data.created),
        expires: text(result.data.expires),
        locked: truthyFlag(result.data.locked) || text(result.data.locked).toLowerCase() === 'yes',
        privacy: truthyFlag(result.data.private),
        nameservers,
      },
    };
  }

  async changeNameServers(domain: string, nameservers: string[]): Promise<NameSiloResult<{ domain: string }>> {
    const name = normalizeDomainName(domain);
    const hosts = nameservers.map((item) => text(item).toLowerCase()).filter(Boolean);
    if (hosts.length < 2) {
      return { ok: false, code: '', detail: 'At least two nameservers are required', pending: false };
    }
    const params: Record<string, string> = { domain: name };
    hosts.slice(0, 13).forEach((host, index) => {
      params[`ns${index + 1}`] = host;
    });
    const result = await this.call('changeNameServers', params);
    return { ...result, data: result.ok ? { domain: name } : undefined };
  }

  async setDomainLock(domain: string, locked: boolean): Promise<NameSiloResult<{ domain: string; locked: boolean }>> {
    const name = normalizeDomainName(domain);
    const result = await this.call(locked ? 'domainLock' : 'domainUnlock', { domain: name });
    const already = locked ? result.code === '252' : result.code === '253';
    const ok = result.ok || already;
    return {
      ...result,
      ok,
      detail: already ? (locked ? 'Domain is already locked.' : 'Domain is already unlocked.') : result.detail,
      data: ok ? { domain: name, locked } : undefined,
    };
  }

  async emailAuthCode(domain: string): Promise<NameSiloResult<{ domain: string }>> {
    const name = normalizeDomainName(domain);
    const result = await this.call('retrieveAuthCode', { domain: name });
    return { ...result, data: result.ok ? { domain: name } : undefined };
  }

  async checkTransferAvailability(domain: string): Promise<NameSiloResult<{ domain: string; transferable: boolean }>> {
    const name = normalizeDomainName(domain);
    const result = await this.call('checkTransferAvailability', { domains: name });
    if (!result.ok || !result.data) return { ...result, data: undefined };
    const available = asList(result.data.available).map(domainName);
    return {
      ...result,
      data: { domain: name, transferable: available.includes(name) },
    };
  }

  async transferDomain(domain: string, authCode: string): Promise<NameSiloResult<{ domain: string; orderAmount: string }>> {
    const name = normalizeDomainName(domain);
    const auth = text(authCode);
    if (auth.length < 6) {
      return { ok: false, code: '', detail: 'Transfer authorization code is required', pending: false };
    }
    const result = await this.call('transferDomain', {
      domain: name,
      auth,
      private: '1',
      auto_renew: '0',
    });
    return {
      ...result,
      data: result.ok
        ? { domain: text(result.data?.domain) || name, orderAmount: text(result.data?.order_amount) }
        : undefined,
    };
  }
}

export function nameSiloFromSettings(settings: Record<string, unknown> | null | undefined, fetchImpl?: FetchLike): NameSiloClient {
  const row = settings || {};
  const sandbox = row.namesilo_sandbox === true || row.namesilo_sandbox === 'true' || row.namesilo_sandbox === 1;
  return new NameSiloClient({ apiKey: text(row.domains_api_key), sandbox }, fetchImpl);
}
