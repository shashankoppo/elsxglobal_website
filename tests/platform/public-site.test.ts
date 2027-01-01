import { describe, expect, it } from 'vitest';
import {
  checkoutReturnOrigin,
  customerFacingIp,
  isLoopbackOrigin,
  publishedAbsoluteUrl,
  publishedBrowserOrigin,
  publishedSiteHostname,
  publishedSiteOrigin,
} from '@/lib/platform/publicSite';
import { productProtocol } from '@/lib/portal/productProtocol';
import { customerSafeServiceRow } from '@/lib/portal/customerServices';

describe('published site origin', () => {
  it('never returns a loopback address as a public origin', () => {
    expect(publishedSiteOrigin({ NEXT_PUBLIC_SITE_URL: 'https://www.elsxglobal.com' })).toBe('https://www.elsxglobal.com');
    expect(publishedSiteOrigin({ NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3000' })).toBe('https://www.elsxglobal.com');
    expect(publishedSiteOrigin({ NEXT_PUBLIC_SITE_URL: 'http://localhost:3000' })).toBe('https://www.elsxglobal.com');
    expect(publishedSiteHostname({ NEXT_PUBLIC_SITE_URL: 'http://localhost:3000' })).toBe('www.elsxglobal.com');
    expect(publishedAbsoluteUrl('/portal/', { NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3000' })).toBe('https://www.elsxglobal.com/portal/');
    expect(publishedBrowserOrigin('http://127.0.0.1:3000')).toBe('https://www.elsxglobal.com');
    expect(isLoopbackOrigin('https://www.elsxglobal.com')).toBe(false);
  });

  it('keeps a local harness return origin only outside production', () => {
    expect(checkoutReturnOrigin({ NODE_ENV: 'development', NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3000' })).toBe('http://127.0.0.1:3000');
    expect(checkoutReturnOrigin({ NODE_ENV: 'production', NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3000' })).toBe('https://www.elsxglobal.com');
  });

  it('hides loopback and private addresses from customer VPS records', () => {
    expect(customerFacingIp('127.0.0.1')).toBeNull();
    expect(customerFacingIp('10.0.0.8')).toBeNull();
    expect(customerFacingIp('192.168.1.4')).toBeNull();
    expect(customerFacingIp('Unassigned')).toBeNull();
    expect(customerFacingIp('203.0.113.10')).toBe('203.0.113.10');
    const safe = customerSafeServiceRow({ id: 'svc', ip_address: '127.0.0.1', password: 'secret' });
    expect(safe?.ip_address).toBeNull();
    expect(safe).not.toHaveProperty('password');
  });

  it('rewrites portal protocol samples away from a local desk origin', () => {
    const protocol = productProtocol('workers', 'http://127.0.0.1:3000', 'office');
    expect(protocol.endpoint).toContain('https://www.elsxglobal.com');
    expect(JSON.stringify(protocol)).not.toMatch(/127\.0\.0\.1|localhost/);
  });
});
