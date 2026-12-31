import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';

const ROOT = process.cwd();

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

const DESKS = [
  { id: 'ddos', file: 'components/portal/desks/ddosConsole.tsx', leaves: ['overview', 'policies', 'events', 'settings'] },
  { id: 'bots', file: 'components/portal/desks/botsConsole.tsx', leaves: ['overview', 'policies', 'events', 'settings'] },
  { id: 'turnstile', file: 'components/portal/desks/turnstileConsole.tsx', leaves: ['overview', 'widgets', 'analytics', 'settings'] },
  { id: 'ssl', file: 'components/portal/desks/sslConsole.tsx', leaves: ['overview', 'certificates', 'hosts', 'settings'] },
  { id: 'page-shield', file: 'components/portal/desks/page-shieldConsole.tsx', leaves: ['overview', 'scripts', 'events', 'settings'] },
  { id: 'api-shield', file: 'components/portal/desks/api-shieldConsole.tsx', leaves: ['overview', 'endpoints', 'schema', 'events', 'settings'] },
  { id: 'rate-limiting', file: 'components/portal/desks/rate-limitingConsole.tsx', leaves: ['overview', 'rules', 'events', 'settings'] },
  { id: 'security-center', file: 'components/portal/desks/security-centerConsole.tsx', leaves: ['overview', 'findings', 'events', 'settings'] },
  { id: 'gateway', file: 'components/portal/desks/gatewayConsole.tsx', leaves: ['overview', 'dns', 'http', 'network', 'policies', 'logs', 'settings'] },
  { id: 'load-balancing', file: 'components/portal/desks/load-balancingConsole.tsx', leaves: ['overview', 'pools', 'origins', 'monitors', 'routes', 'health', 'settings'] },
  { id: 'spectrum', file: 'components/portal/desks/spectrumConsole.tsx', leaves: ['overview', 'applications', 'origins', 'health', 'settings'] },
  { id: 'wan', file: 'components/portal/desks/wanConsole.tsx', leaves: ['overview', 'sites', 'routes', 'health', 'settings'] },
  { id: 'network-routes', file: 'components/portal/desks/network-routesConsole.tsx', leaves: ['overview', 'routes', 'origins', 'health', 'settings'] },
  { id: 'cache-rules', file: 'components/portal/desks/cache-rulesConsole.tsx', leaves: ['overview', 'rules', 'match', 'purge', 'settings'] },
  { id: 'speed', file: 'components/portal/desks/speedConsole.tsx', leaves: ['overview', 'minify', 'compression', 'probe', 'settings'] },
  { id: 'waiting-room', file: 'components/portal/desks/waiting-roomConsole.tsx', leaves: ['overview', 'rooms', 'queue', 'settings'] },
  { id: 'argo', file: 'components/portal/desks/argoConsole.tsx', leaves: ['overview', 'routing', 'analytics', 'settings'] },
] as const;

describe('security and delivery catalog desks', () => {
  it('keeps in-place leaf hrefs for every listed catalog desk', () => {
    for (const desk of DESKS) {
      const service = catalogServiceById(desk.id);
      expect(service, desk.id).toBeTruthy();
      const leaves = leavesForService(service!);
      expect(leaves.map((leaf) => leaf.id)).toEqual([...desk.leaves]);
      expect(leaves[0]?.href).toBe(service!.href);
      for (const leaf of leaves.slice(1)) {
        expect(leaf.href).toBe(`${service!.href}/${leaf.id}`);
      }
    }
  });

  it('covers product leaves with create, empty, and retry chrome', () => {
    const host = read('components/portal/CatalogDeskHost.tsx');
    for (const desk of DESKS) {
      const source = read(desk.file);
      expect(host.includes(`'${desk.id}':`) || host.includes(`${desk.id}:`)).toBe(true);
      for (const leaf of desk.leaves) {
        expect(source, `${desk.id} ${leaf}`).toMatch(new RegExp(`'${leaf}'`));
      }
      expect(source).toMatch(/ConsoleEmpty|No /);
      expect(source).toMatch(/Retry|onRetry|LeafErrorPanel|CatalogDeskFrame/);
      expect(source).toMatch(/LeafLoadingPanel|Loading |CatalogDeskFrame/);
      expect(source).not.toMatch(/Cloudflare|Akamai|CloudFront|Global Accelerator|Direct Connect|\bELB\b/);
      expect(source).not.toMatch(/\bCDN\b|\banycast\b/);
    }
  });

  it('keeps dedicated cache and waf leaves on in-place product editors', () => {
    const cache = read('components/portal/leaves/CdnLeaves.tsx');
    const waf = read('components/portal/leaves/WafLeaves.tsx');
    expect(cache).toMatch(/leaf === 'overview' \|\| leaf === 'policies'/);
    expect(cache).toMatch(/leaf === 'rules'/);
    expect(cache).toMatch(/leaf === 'purge'/);
    expect(cache).toMatch(/leaf === 'settings'/);
    expect(cache).toMatch(/Create policy/);
    expect(cache).toMatch(/Delete/);
    expect(waf).toMatch(/leaf === 'overview'/);
    expect(waf).toMatch(/leaf === 'rules'/);
    expect(waf).toMatch(/leaf === 'custom-rules'/);
    expect(waf).toMatch(/leaf === 'managed'/);
    expect(waf).toMatch(/leaf === 'tools'/);
    expect(waf).toMatch(/leaf === 'events'/);
    expect(waf).toMatch(/leaf === 'settings'/);
    expect(read('app/(portal)/portal/cloud/cdn/[leaf]/page.tsx')).toMatch(/CdnDeskLeaf/);
    expect(read('app/(portal)/portal/cloud/waf/[leaf]/page.tsx')).toMatch(/WafDeskLeaf/);
  });
});
