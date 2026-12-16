/** Open-source product adapters deeply wired into VaultHost control plane. */

export type OssProvider =
  | 'coneshare'
  | 'nextcloud'
  | 'minio'
  | 'onlyoffice'
  | 'collabora'
  | 'matrix'
  | 'n8n'
  | 'outline'
  | 'other';

export type OssAuthMode = 'api_key' | 'bearer' | 'basic' | 'oidc' | 'none';

export interface OssIntegrationRow {
  id: string;
  provider: OssProvider;
  name: string;
  base_url: string;
  status: 'configured' | 'online' | 'degraded' | 'disabled';
  auth_mode: OssAuthMode;
  api_key_cipher?: string | null;
  username?: string | null;
  password_cipher?: string | null;
  extra?: Record<string, unknown>;
  last_health_ok?: boolean | null;
  last_health_detail?: string | null;
}

export interface OssHealth {
  ok: boolean;
  detail: string;
  checkedAt: string;
}

export interface CreateDataroomResult {
  externalId: string;
  externalUrl: string;
  shareUrl?: string;
  raw?: unknown;
}

export interface OssDataroomAdapter {
  provider: OssProvider;
  health(): Promise<OssHealth>;
  createDataroom(input: {
    title: string;
    summary?: string;
    ndaGate?: boolean;
    watermark?: boolean;
  }): Promise<CreateDataroomResult>;
  createShareLink?(input: {
    dataroomId: string;
    emailGate?: boolean;
    downloadAllowed?: boolean;
    expiresAt?: string;
  }): Promise<{ shareUrl: string; externalId?: string }>;
}

export interface OssCatalogEntry {
  provider: OssProvider;
  name: string;
  role: string;
  license: string;
  upstream: string;
  integratesWith: string[];
  status: 'wired' | 'partial' | 'slot';
}
