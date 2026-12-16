import type { OssCatalogEntry } from '@/lib/opensource/types';

/**
 * Strategic OSS stack — self-hosted, INR-settlement control plane.
 * ConeShare is the VDR/DocSend peer; others plug via connectors.
 */
export const OSS_CATALOG: readonly OssCatalogEntry[] = [
  {
    provider: 'coneshare',
    name: 'ConeShare',
    role: 'Virtual data room, NDA gates, watermarks, page-level engagement',
    license: 'MIT',
    upstream: 'https://github.com/coneshare/coneshare',
    integratesWith: ['deal_room', 'partners', 'investor', 'marketplace'],
    status: 'wired',
  },
  {
    provider: 'nextcloud',
    name: 'Nextcloud',
    role: 'Team file sync + ConeShare import source',
    license: 'AGPL-3.0',
    upstream: 'https://github.com/nextcloud/server',
    integratesWith: ['deal_room', 'coneshare', 'storage'],
    status: 'partial',
  },
  {
    provider: 'minio',
    name: 'MinIO',
    role: 'S3-compatible object store for VaultR2 / VDR blobs',
    license: 'AGPL-3.0',
    upstream: 'https://github.com/minio/minio',
    integratesWith: ['storage', 'coneshare', 'backup'],
    status: 'partial',
  },
  {
    provider: 'onlyoffice',
    name: 'ONLYOFFICE Docs',
    role: 'In-browser office editing for SOWs / term sheets',
    license: 'AGPL-3.0',
    upstream: 'https://github.com/ONLYOFFICE/DocumentServer',
    integratesWith: ['deal_room', 'nextcloud'],
    status: 'slot',
  },
  {
    provider: 'collabora',
    name: 'Collabora Online',
    role: 'LibreOffice-based collaborative editing alternative',
    license: 'MPL-2.0',
    upstream: 'https://github.com/CollaboraOnline/online',
    integratesWith: ['deal_room', 'nextcloud'],
    status: 'slot',
  },
  {
    provider: 'matrix',
    name: 'Matrix Synapse + Element',
    role: 'Encrypted deal-room chat / partner war rooms',
    license: 'AGPL-3.0',
    upstream: 'https://github.com/element-hq/synapse',
    integratesWith: ['deal_room', 'partners', 'support'],
    status: 'slot',
  },
  {
    provider: 'n8n',
    name: 'n8n',
    role: 'Workflow automation for partner webhooks & diligence alerts',
    license: 'Sustainable Use License',
    upstream: 'https://github.com/n8n-io/n8n',
    integratesWith: ['webhooks', 'coneshare', 'reseller'],
    status: 'slot',
  },
  {
    provider: 'outline',
    name: 'Outline',
    role: 'Partner / ops knowledge wiki (SOPs)',
    license: 'BSL 1.1 → Apache',
    upstream: 'https://github.com/outline/outline',
    integratesWith: ['sops', 'partners'],
    status: 'slot',
  },
] as const;
