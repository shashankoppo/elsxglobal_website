import { describe, expect, it } from 'vitest';
import { listDownloadArtifacts, buildDownloadArtifact } from '@/lib/platform/downloads';
import { buildStoreZip } from '@/lib/platform/zip';
import { getCatalogSyncSnapshot } from '@/lib/platform/sync-status';

describe('download packs', () => {
  it('lists SDK, OpenAPI, apps, and modules', () => {
    const ids = listDownloadArtifacts().map((a) => a.id);
    expect(ids).toContain('sdk-typescript');
    expect(ids).toContain('openapi');
    expect(ids.some((id) => id.startsWith('app-'))).toBe(true);
    expect(ids.some((id) => id.startsWith('module-'))).toBe(true);
  });

  it('builds a zip with a PK header', async () => {
    const zip = buildStoreZip([{ name: 'README.md', data: 'hello' }]);
    expect(zip.subarray(0, 2).toString()).toBe('PK');
    const sdk = await buildDownloadArtifact('sdk-typescript');
    expect(sdk?.filename).toBe('vaulthost-sdk-typescript.zip');
    expect(sdk?.body.subarray(0, 2).toString()).toBe('PK');
    expect(sdk?.body.includes(Buffer.from('examples/quickstart.mjs'))).toBe(true);
    expect(sdk?.body.includes(Buffer.from('INSTALL.md'))).toBe(true);
    const missing = await buildDownloadArtifact('nope');
    expect(missing).toBeNull();
    const openapi = await buildDownloadArtifact('openapi');
    expect(openapi?.filename).toBe('vaulthost-openapi.json');
    expect(openapi?.body.toString('utf8')).toContain('"openapi": "3.1.0"');
  });

  it('sync snapshot counts registry sources', () => {
    const snap = getCatalogSyncSnapshot();
    expect(snap.sources.apps.registry).toBeGreaterThan(0);
    expect(snap.sources.plans.active).toBeGreaterThan(0);
    expect(snap.sources.downloads.artifacts).toBeGreaterThan(0);
  });
});
