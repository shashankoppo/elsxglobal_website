import { describe, expect, it } from 'vitest';
import { collectSpeedHosts, minifyBody, speedHostApplies } from '@/lib/catalog/deliveryRuntime';
import { htmlLooksMinified, inspectSpeedHeaders, sanitizeSpeedProbePath } from '@/lib/speed/probe';

describe('speed runtime', () => {
  it('minifies HTML whitespace without inventing savings', () => {
    const html = Buffer.from('<html>\n  <body>\n    <p>Hi</p>\n  </body>\n</html>', 'utf8');
    const next = minifyBody('text/html; charset=utf-8', html).toString('utf8');
    expect(next).toBe('<html><body><p>Hi</p></body></html>');
    expect(htmlLooksMinified('text/html', next)).toBe(true);
    expect(htmlLooksMinified('application/json', next)).toBeNull();
  });

  it('matches blank hostnames to every host and stored names to request or resource hosts', () => {
    expect(speedHostApplies('', ['localhost'])).toBe(true);
    expect(speedHostApplies('app.example.com', ['localhost'])).toBe(false);
    expect(speedHostApplies('app.example.com', ['localhost', 'app.example.com'])).toBe(true);
    expect(speedHostApplies('example.com', ['cdn.example.com'])).toBe(true);
    expect(collectSpeedHosts('http://localhost:3000/c/site/', ['cdn.example.com'])).toEqual([
      'localhost',
      'cdn.example.com',
    ]);
  });

  it('accepts only relative /c/ and /p/ probe paths', () => {
    expect(sanitizeSpeedProbePath('/c/site-policy/')).toMatchObject({ surface: 'cdn', name: 'site-policy' });
    expect(sanitizeSpeedProbePath('/p/docs-site/index.html')).toMatchObject({ surface: 'pages', name: 'docs-site' });
    expect(sanitizeSpeedProbePath('https://evil.example/c/site/')).toBeNull();
    expect(sanitizeSpeedProbePath('/c/../secret')).toBeNull();
    expect(sanitizeSpeedProbePath('/portal/desk/speed')).toBeNull();
  });

  it('reads minify and gzip evidence from response headers', () => {
    const headers = new Headers({
      'content-type': 'text/html; charset=utf-8',
      'x-vault-minify': 'on',
      'x-vault-compression': 'gzip',
      'content-encoding': 'gzip',
    });
    expect(inspectSpeedHeaders(headers)).toMatchObject({
      minifyHeader: 'on',
      compressionHeader: 'gzip',
      contentEncoding: 'gzip',
    });
  });
});
