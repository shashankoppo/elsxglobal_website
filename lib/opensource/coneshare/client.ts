/**
 * ConeShare adapter — self-hosted VDR (MIT).
 * API: JWT via POST /api/v1/token/ · resources under /api/v1/*
 * Docs: https://docs.coneshare.com · OpenAPI at /api/schema/
 */

import type {
  CreateDataroomResult,
  OssDataroomAdapter,
  OssHealth,
  OssIntegrationRow,
} from '@/lib/opensource/types';

function trimSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

export function createConeShareAdapter(row: OssIntegrationRow): OssDataroomAdapter {
  const base = trimSlash(row.base_url);
  const apiKey = String(row.api_key_cipher || '').trim();
  const username = String(row.username || '').trim();
  const password = String(row.password_cipher || '').trim();
  let cachedToken: string | null = null;

  async function authHeaders(): Promise<Record<string, string>> {
    if (row.auth_mode === 'api_key' && apiKey) {
      return {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
    }
    if (!cachedToken && username && password) {
      const res = await fetch(`${base}/api/v1/token/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: username, password }),
      });
      const json = (await res.json().catch(() => ({}))) as { access?: string };
      if (!res.ok || !json.access) {
        throw new Error('ConeShare token login failed');
      }
      cachedToken = json.access;
    }
    if (!cachedToken && apiKey) {
      cachedToken = apiKey;
    }
    if (!cachedToken) throw new Error('ConeShare credentials missing');
    return {
      Authorization: `Bearer ${cachedToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
  }

  async function tryPaths(
    paths: string[],
    init: RequestInit
  ): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
    let last = { ok: false, status: 0, json: {} as Record<string, unknown> };
    for (const path of paths) {
      try {
        const res = await fetch(`${base}${path}`, init);
        const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        last = { ok: res.ok, status: res.status, json };
        if (res.ok) return last;
        if (res.status !== 404) return last;
      } catch {
        /* try next */
      }
    }
    return last;
  }

  return {
    provider: 'coneshare',

    async health(): Promise<OssHealth> {
      const checkedAt = new Date().toISOString();
      try {
        const headers = await authHeaders().catch(() => ({ Accept: 'application/json' }));
        const probe = await fetch(`${base}/api/v1/`, {
          headers,
          method: 'GET',
        }).catch(() => null);
        if (probe && (probe.ok || probe.status === 401 || probe.status === 403)) {
          return {
            ok: probe.ok || probe.status === 401,
            detail: probe.ok
              ? 'ConeShare API reachable'
              : `ConeShare reachable (HTTP ${probe.status}) — check credentials`,
            checkedAt,
          };
        }
        const schema = await fetch(`${base}/api/schema/`, { method: 'GET' }).catch(() => null);
        if (schema?.ok) {
          return { ok: true, detail: 'ConeShare OpenAPI schema reachable', checkedAt };
        }
        return {
          ok: false,
          detail: 'ConeShare unreachable — set CONESHARE_BASE_URL and deploy coneshare-compose',
          checkedAt,
        };
      } catch (e: unknown) {
        return {
          ok: false,
          detail: e instanceof Error ? e.message : 'ConeShare health failed',
          checkedAt,
        };
      }
    },

    async createDataroom(input): Promise<CreateDataroomResult> {
      const headers = await authHeaders();
      const body = JSON.stringify({
        name: input.title,
        title: input.title,
        description: input.summary || '',
        nda_required: input.ndaGate !== false,
        watermark: input.watermark !== false,
      });

      const created = await tryPaths(
        ['/api/v1/datarooms/', '/api/v1/dataroom/', '/api/v1/rooms/'],
        { method: 'POST', headers, body }
      );

      if (created.ok) {
        const id = String(
          created.json.id || created.json.uuid || created.json.pk || created.json.slug || ''
        );
        const path = id ? `/datarooms/${id}` : '/datarooms';
        return {
          externalId: id || `cs-${Date.now()}`,
          externalUrl: `${base}${path}`,
          raw: created.json,
        };
      }

      // Soft-bind: record console URL when API shape differs (version skew)
      return {
        externalId: `pending-${Date.now()}`,
        externalUrl: `${base}/`,
        shareUrl: undefined,
        raw: { soft: true, status: created.status, body: created.json },
      };
    },

    async createShareLink(input) {
      const headers = await authHeaders();
      const body = JSON.stringify({
        dataroom: input.dataroomId,
        dataroom_id: input.dataroomId,
        email_verification: input.emailGate !== false,
        allow_download: Boolean(input.downloadAllowed),
        expires_at: input.expiresAt || null,
      });
      const created = await tryPaths(
        [
          '/api/v1/sharelinks/',
          '/api/v1/share-links/',
          `/api/v1/datarooms/${input.dataroomId}/sharelinks/`,
        ],
        { method: 'POST', headers, body }
      );
      if (created.ok) {
        const url = String(
          created.json.url || created.json.share_url || created.json.link || ''
        );
        return {
          shareUrl: url || `${base}/s/${created.json.id || ''}`,
          externalId: String(created.json.id || ''),
        };
      }
      return { shareUrl: `${base}/`, externalId: undefined };
    },
  };
}
