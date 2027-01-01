import { describe, expect, it } from 'vitest';
import { productProtocol } from '@/lib/portal/productProtocol';
import { invokeWorkerScript } from '@/lib/workers/invoke';
import { inspectRequest } from '@/lib/waf/inspect';
import { originAllowed, purgeCdnCache } from '@/lib/cdn/originProxy';

describe('portal product protocols', () => {
  it('builds a connect protocol for every cloud desk', () => {
    const ids = ['storage', 'database', 'dns', 'kv', 'workers', 'pages', 'queues', 'tunnels', 'containers', 'cdn', 'waf', 'onion', 'ai'] as const;
    for (const id of ids) {
      const protocol = productProtocol(id, 'https://www.elsxglobal.com', 'office');
      expect(protocol.endpoint).toContain('https://www.elsxglobal.com');
      expect(protocol.steps.length).toBeGreaterThan(1);
      expect(JSON.stringify(protocol)).not.toMatch(/cloudflared|S3-compatible|live global CDN/i);
    }
    expect(productProtocol('tunnels', 'http://127.0.0.1:3000', 'test').endpoint).toBe('https://www.elsxglobal.com/t/test/');
    expect(productProtocol('tunnels', 'http://127.0.0.1:3000', 'test').endpoint).not.toMatch(/127\.0\.0\.1|localhost/);
  });

  it('invokes a stored worker script', async () => {
    const response = await invokeWorkerScript(
      `export default { async fetch() { return new Response('ok'); } };`,
      new Request('https://www.elsxglobal.com/w/office/'),
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('ok');
  });

  it('blocks private CDN origins and WAF matches', () => {
    expect(originAllowed('http://127.0.0.1:8080')).toBeNull();
    expect(originAllowed('https://example.com/app')?.hostname).toBe('example.com');
    expect(inspectRequest({ url: 'https://www.elsxglobal.com/w/office/?q=1%3D1', mode: 'block', body: "or '1'='1'" }).action).toBe('block');
    purgeCdnCache('policy-1');
  });
});
