import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { catalogProductById, leafEditorFor } from '@/lib/portal/catalog-products';

const ROOT = process.cwd();

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('ssl desk completeness', () => {
  it('exposes overview, certificates, hosts, and settings leaves', () => {
    const service = catalogServiceById('ssl');
    expect(service).toBeTruthy();
    expect(leavesForService(service!).map((leaf) => leaf.id)).toEqual(['overview', 'certificates', 'hosts', 'settings']);
    expect(leafEditorFor('ssl', 'certificates')?.submitLabel).toBe('Probe certificate');
    expect(leafEditorFor('ssl', 'hosts')?.action).toBe('attach_hostname');
    expect(catalogProductById('ssl')?.honesty).toMatch(/TLS handshake/);
    expect(catalogProductById('ssl')?.honesty).toMatch(/Empty stays empty/);
  });

  it('wires the unique SSL console with handshake, loading, empty, and error states', () => {
    const host = read('components/portal/CatalogDeskHost.tsx');
    const consoleSource = read('components/portal/desks/sslConsole.tsx');
    const runtime = read('lib/catalog/runtime.ts');
    expect(host).toMatch(/ssl: SslConsole/);
    expect(consoleSource).toMatch(/activeLeaf === 'overview'/);
    expect(consoleSource).toMatch(/activeLeaf === 'certificates'/);
    expect(consoleSource).toMatch(/activeLeaf === 'hosts'/);
    expect(consoleSource).toMatch(/activeLeaf === 'settings'/);
    expect(consoleSource).toMatch(/Loading certificates/);
    expect(consoleSource).toMatch(/No certificate records/);
    expect(consoleSource).toMatch(/Certificate records could not be loaded/);
    expect(consoleSource).toMatch(/Probe certificate/);
    expect(consoleSource).toMatch(/handshake succeeded|Handshake succeeded/);
    expect(consoleSource).toMatch(/pending until a TLS handshake succeeds|pending until Probe certificate/);
    expect(consoleSource).not.toMatch(/Issuer note/);
    expect(consoleSource).not.toMatch(/Issuer and expiry stay as notes/);
    expect(consoleSource).toMatch(/from '@\/lib\/catalog\/sslView'/);
    expect(consoleSource).not.toMatch(/from '@\/lib\/catalog\/sslProbe'/);
    expect(runtime).toMatch(/probeSslHostname/);
    expect(runtime).toMatch(/prepareSslCreateMetadata/);
    expect(runtime).toMatch(/Issuer and expiry are recorded from a TLS handshake/);
  });
});
