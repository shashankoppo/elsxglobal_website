import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  cacheRulePathMatches,
  cacheRuleSkips,
  pickCacheRule,
  sanitizeCacheRuleMatch,
  sanitizeCacheRuleTtl,
} from '@/lib/catalog/cacheRules';
import { originAllowed, proxyCdnOrigin, purgeCdnCache } from '@/lib/cdn/originProxy';

const ROOT = process.cwd();

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('cache rules runtime', () => {
  it('matches path prefixes without treating /assetsfoo as /assets', () => {
    expect(sanitizeCacheRuleMatch('assets')).toBeNull();
    expect(sanitizeCacheRuleMatch('/assets/')).toBe('/assets');
    expect(cacheRulePathMatches('/assets', '/assets')).toBe(true);
    expect(cacheRulePathMatches('/assets', '/assets/app.js')).toBe(true);
    expect(cacheRulePathMatches('/assets', '/assetsfoo')).toBe(false);
    expect(cacheRulePathMatches('/*', '/anything')).toBe(true);
  });

  it('treats skip and TTL 0 as bypass and prefers lower priority', () => {
    expect(cacheRuleSkips({ skip: 'on', ttl: '3600' })).toBe(true);
    expect(sanitizeCacheRuleTtl('30', true)).toBe(0);
    const picked = pickCacheRule(
      [
        {
          id: 'wide',
          name: 'wide',
          status: 'recorded',
          metadata: { match: '/', ttl: '3600', priority: '200' },
        },
        {
          id: 'assets',
          name: 'assets',
          status: 'recorded',
          metadata: { match: '/assets', ttl: '120', priority: '50' },
        },
        {
          id: 'off',
          name: 'off',
          status: 'disabled',
          metadata: { match: '/assets', ttl: '10', priority: '1' },
        },
      ],
      { host: 'localhost', path: '/assets/app.js', fallbackTtl: 3600 },
    );
    expect(picked.matched).toBe(true);
    expect(picked.ruleName).toBe('assets');
    expect(picked.ttlSeconds).toBe(120);
    expect(picked.skipCache).toBe(false);
  });

  it('reports SKIP then SKIP when origin cache is bypassed', async () => {
    expect(originAllowed('https://example.com/')).toBeTruthy();
    purgeCdnCache('cache-rule-skip');
    const request = new Request('http://localhost:3000/c/demo/skip');
    const first = await proxyCdnOrigin({
      policyId: 'cache-rule-skip',
      originUrl: 'https://example.com/',
      ttlSeconds: 0,
      skipCache: true,
      request,
      path: '/',
    });
    const second = await proxyCdnOrigin({
      policyId: 'cache-rule-skip',
      originUrl: 'https://example.com/',
      ttlSeconds: 0,
      skipCache: true,
      request,
      path: '/',
    });
    expect(first.headers.get('x-vault-cache')).toBe('SKIP');
    expect(second.headers.get('x-vault-cache')).toBe('SKIP');
    expect(first.headers.get('cache-control')).toBe('no-store');
  });

  it('reports MISS then HIT for an eligible origin GET', async () => {
    purgeCdnCache('cache-rule-hit');
    const request = new Request('http://localhost:3000/c/demo/');
    const first = await proxyCdnOrigin({
      policyId: 'cache-rule-hit',
      originUrl: 'https://example.com/',
      ttlSeconds: 60,
      request,
      path: '/',
    });
    const second = await proxyCdnOrigin({
      policyId: 'cache-rule-hit',
      originUrl: 'https://example.com/',
      ttlSeconds: 60,
      request,
      path: '/',
    });
    expect(first.ok).toBe(true);
    expect(first.headers.get('x-vault-cache')).toBe('MISS');
    expect(second.headers.get('x-vault-cache')).toBe('HIT');
    purgeCdnCache('cache-rule-hit');
    const third = await proxyCdnOrigin({
      policyId: 'cache-rule-hit',
      originUrl: 'https://example.com/',
      ttlSeconds: 60,
      request,
      path: '/',
    });
    expect(third.headers.get('x-vault-cache')).toBe('MISS');
  });
});

describe('cache-rules desk completeness', () => {
  it('covers every leaf with loading, empty, and error chrome', () => {
    const source = read('components/portal/desks/cache-rulesConsole.tsx');
    expect(source).toMatch(/activeLeaf === 'overview'/);
    expect(source).toMatch(/activeLeaf === 'rules'/);
    expect(source).toMatch(/activeLeaf === 'match'/);
    expect(source).toMatch(/activeLeaf === 'purge'/);
    expect(source).toMatch(/activeLeaf === 'settings'/);
    expect(source).toMatch(/Loading cache rules/);
    expect(source).toMatch(/No cache rules/);
    expect(source).toMatch(/Retry/);
    expect(source).toMatch(/timedFetch/);
    expect(source).toMatch(/Bypass cache/);
    expect(source).toMatch(/Confirm purge/);
    expect(source).toMatch(/Run probe/);
    expect(source).toMatch(/cacheHitRate is null/);
    expect(source).not.toMatch(/hit rate \d+%/i);
    expect(read('app/c/[name]/[[...path]]/route.ts')).toMatch(/X-Vault-Cache-Rule/);
    expect(read('lib/catalog/runtime.ts')).toMatch(/hasExplicitValue/);
  });
});
