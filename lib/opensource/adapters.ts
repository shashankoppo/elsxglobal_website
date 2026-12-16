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
      // Folder path convention — full MKCOL requires WebDAV auth (partial until wired)
      const path = `/remote.php/dav/files/${encodeURIComponent(row.username || 'admin')}/VaultHost/${encodeURIComponent(input.title)}`;
      return {
        externalId: path,
        externalUrl: `${base}/apps/files/?dir=/VaultHost/${encodeURIComponent(input.title)}`,
        raw: { note: 'Create folder via WebDAV MKCOL when credentials present' },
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
