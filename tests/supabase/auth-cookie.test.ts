import { describe, expect, it } from 'vitest';
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from '@/lib/supabase/auth-cookie';

describe('getAuthCookieOptions', () => {
  it('uses shared parent domain on production hosts', () => {
    expect(getAuthCookieOptions('www.elsxglobal.com')).toMatchObject({
      name: AUTH_COOKIE_NAME,
      domain: '.elsxglobal.com',
      path: '/',
      sameSite: 'lax',
      secure: true,
    });
    expect(getAuthCookieOptions('elsxglobal.com').domain).toBe('.elsxglobal.com');
  });

  it('omits domain for local hosts', () => {
    expect(getAuthCookieOptions('localhost').domain).toBeUndefined();
    expect(getAuthCookieOptions('127.0.0.1').domain).toBeUndefined();
  });
});
