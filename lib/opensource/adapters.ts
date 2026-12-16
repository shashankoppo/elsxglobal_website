import type { OssDataroomAdapter, OssHealth, OssIntegrationRow, OssProvider } from '@/lib/opensource/types';
import { createConeShareAdapter } from '@/lib/opensource/coneshare/client';

function stubAdapter(provider: OssProvider, detail: string): OssDataroomAdapter {
  return {
    provider,
    async health(): Promise<OssHealth> {
      return {
        ok: false,
        detail,
        checkedAt: new Date().toISOString(),
      };
    },
    async createDataroom(input) {
      return {
        externalId: `stub-${provider}`,
        externalUrl: '',
        raw: { stub: true, title: input.title },
      };
    },
  };
}

/** Nextcloud — WebDAV/OCS; used as ConeShare import source + team drive. */
function nextcloudAdapter(row: OssIntegrationRow): OssDataroomAdapter {
  const base = row.base_url.replace(/\/+$/, '');
  return {
    provider: 'nextcloud',
    async health() {
      const checkedAt = new Date().toISOString();
      try {
        const res = await fetch(`${base}/status.php`, { method: 'GET' });
        const json = (await res.json().catch(() => ({}))) as { installed?: boolean };
        return {
          ok: Boolean(res.ok && json.installed !== false),
          detail: res.ok ? 'Nextcloud status.php OK' : `HTTP ${res.status}`,
          checkedAt,
        };
      } catch (e: unknown) {
        return {
          ok: false,
          detail: e instanceof Error ? e.message : 'Nextcloud unreachable',
          checkedAt,
        };
      }
    },
    async createDataroom(input) {
      const user = encodeURIComponent(row.username || 'admin');
      const folder = encodeURIComponent(input.title.replace(/[^\w\- ]+/g, '').trim() || 'DealRoom');
      const path = `/remote.php/dav/files/${user}/VaultHost/${folder}`;
      const password = String(row.password_cipher || row.api_key_cipher || '').trim();
      if (row.username && password) {
        try {
          const auth = Buffer.from(`${row.username}:${password}`).toString('base64');
          await fetch(`${base}/remote.php/dav/files/${user}/VaultHost`, {
            method: 'MKCOL',
            headers: { Authorization: `Basic ${auth}` },
          });
          const mk = await fetch(`${base}${path}`, {
            method: 'MKCOL',
            headers: { Authorization: `Basic ${auth}` },
          });
          return {
            externalId: path,
            externalUrl: `${base}/apps/files/?dir=/VaultHost/${folder}`,
            raw: { mkcol: mk.status },
          };
        } catch (e: unknown) {
          return {
            externalId: path,
            externalUrl: `${base}/apps/files/?dir=/VaultHost/${folder}`,
            raw: { error: e instanceof Error ? e.message : 'MKCOL failed' },
          };
        }
      }
      return {
        externalId: path,
        externalUrl: `${base}/apps/files/?dir=/VaultHost/${folder}`,
        raw: { note: 'Set Nextcloud username + app password for MKCOL' },
      };
    },
  };
}

function minioAdapter(row: OssIntegrationRow): OssDataroomAdapter {
  const base = row.base_url.replace(/\/+$/, '');
  return {
    provider: 'minio',
    async health() {
      const checkedAt = new Date().toISOString();
      try {
        const res = await fetch(`${base}/minio/health/live`, { method: 'GET' });
        return {
          ok: res.ok,
          detail: res.ok ? 'MinIO live' : `HTTP ${res.status}`,
          checkedAt,
        };
      } catch (e: unknown) {
        return {
          ok: false,
          detail: e instanceof Error ? e.message : 'MinIO unreachable',
          checkedAt,
        };
      }
    },
    async createDataroom(input) {
      const bucket = String(row.extra?.bucket || 'vaulthost-vdr');
      return {
        externalId: `${bucket}/${input.title}`,
        externalUrl: `${base}/${bucket}`,
        raw: { bucket },
      };
    },
  };
}

export function getOssAdapter(row: OssIntegrationRow): OssDataroomAdapter {
  switch (row.provider) {
    case 'coneshare':
      return createConeShareAdapter(row);
    case 'nextcloud':
      return nextcloudAdapter(row);
    case 'minio':
      return minioAdapter(row);
    case 'onlyoffice':
      return stubAdapter('onlyoffice', 'ONLYOFFICE Document Server slot — set base_url to DS');
    case 'collabora':
      return stubAdapter('collabora', 'Collabora Online slot');
    case 'matrix':
      return stubAdapter('matrix', 'Matrix Synapse slot — deal-room chat');
    case 'n8n':
      return stubAdapter('n8n', 'n8n workflow slot');
    case 'outline':
      return stubAdapter('outline', 'Outline wiki slot');
    default:
      return stubAdapter('other', 'Unknown provider');
  }
}
