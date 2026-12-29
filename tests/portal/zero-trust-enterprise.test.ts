import crypto from 'crypto';
import { describe, expect, it } from 'vitest';
import { parseAppConfig, parseOrgConfig } from '@/lib/zerotrust/config';
import { describeAgent, evaluateAccess, ipMatches, isIpRange, parseRules, type Policy } from '@/lib/zerotrust/policy';
import { isPrivateAddress, publicRequest, seal, signJwt, unseal, verifyJwt } from '@/lib/zerotrust/secrets';

const allow = (rules: Record<string, unknown>, id = 'p'): Policy => ({ id, name: id, decision: 'allow', rules: parseRules({ domains: ['corp.com'], ...rules }) });
const who = { email: 'a@corp.com', ip: '203.0.113.5', method: 'sso' as const };
const LIST = '11111111-1111-4111-8111-111111111111';

describe('enterprise Zero Trust policies', () => {
  it('matches IPv6 ranges', () => {
    expect(isIpRange('2001:db8::/32')).toBe(true);
    expect(isIpRange('2001:db8::/129')).toBe(false);
    expect(ipMatches('2001:db8:1::1', ['2001:db8::/32'])).toBe(true);
    expect(ipMatches('2001:db9::1', ['2001:db8::/32'])).toBe(false);
  });

  it('enforces country, method, device, and provider groups', () => {
    const p = allow({ countries: ['IN'], methods: ['sso'], requireDevice: true, requireIdpGroups: ['eng'] });
    const ok = { ...who, country: 'IN', deviceApproved: true, idpGroups: ['eng'] };
    expect(evaluateAccess([p], ok, []).allowed).toBe(true);
    expect(evaluateAccess([p], { ...ok, country: 'US' }, []).allowed).toBe(false);
    expect(evaluateAccess([p], { ...ok, method: 'otp' }, []).allowed).toBe(false);
    expect(evaluateAccess([p], { ...ok, deviceApproved: false }, []).allowed).toBe(false);
    expect(evaluateAccess([p], { ...ok, idpGroups: [] }, []).allowed).toBe(false);
    expect(evaluateAccess([allow({ excludeCountries: ['KP'] })], who, []).allowed).toBe(false);
  });

  it('uses lists, expiry, schedules, and approvals', () => {
    const lists = [{ id: LIST, name: 'office', kind: 'ip' as const, items: ['198.51.100.0/24'] }];
    expect(evaluateAccess([allow({ ipLists: [LIST] })], who, [], lists).allowed).toBe(false);
    expect(evaluateAccess([allow({ ipLists: [LIST] })], who, [], []).allowed).toBe(false);
    expect(evaluateAccess([allow({ expiresAt: '2020-01-01T00:00:00Z' })], who, []).allowed).toBe(false);
    const monday = new Date('2026-12-28T06:00:00Z');
    expect(evaluateAccess([allow({ days: [1], hours: { start: 11, end: 12 }, timezone: 'Asia/Kolkata' })], { ...who, now: monday }, []).allowed).toBe(true);
    const jit = allow({ approval: true });
    expect(evaluateAccess([jit], who, []).needsApproval).toBe(true);
    expect(evaluateAccess([jit], { ...who, approvals: ['p'] }, []).allowed).toBe(true);
  });

  it('describes browsers', () => {
    expect(describeAgent('Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537')).toEqual({ os: 'windows', browser: 'Chrome' });
  });
});

describe('Zero Trust configuration and secrets', () => {
  it('sanitises application and organisation settings', () => {
    const c = parseAppConfig({ requestHeaders: 'Host: x\nX-VH-User-Email: y\nX-Team: core', redirectUris: ['http://evil.com/cb', 'https://ok.com/cb'], publicPaths: ['/', '/health'] });
    expect(c.requestHeaders).toEqual({ 'x-team': 'core' });
    expect(c.redirectUris).toEqual(['https://ok.com/cb']);
    expect(c.publicPaths).toEqual(['/health']);
    expect(parseOrgConfig({ webhookUrl: 'http://x.com', brandColor: 'red' })).toMatchObject({ webhookUrl: '', brandColor: '' });
  });

  it('seals secrets and verifies signed tokens', () => {
    expect(unseal(seal('value'))).toBe('value');
    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k' };
    const token = signJwt({ kid: 'k', privateKey }, { sub: 'a', exp: Math.floor(Date.now() / 1000) + 60 });
    expect(verifyJwt(token, [jwk])?.sub).toBe('a');
    expect(verifyJwt(`${token.slice(0, -4)}AAAA`, [jwk])).toBeNull();
  });

  it('refuses private outbound addresses', async () => {
    for (const ip of ['127.0.0.1', '10.0.0.1', '169.254.169.254', '172.18.0.2', '::1', 'fd00::1', '::ffff:192.168.1.1']) expect(isPrivateAddress(ip)).toBe(true);
    expect(isPrivateAddress('8.8.8.8')).toBe(false);
    await expect(publicRequest('https://127.0.0.1/')).rejects.toThrow();
    await expect(publicRequest('https://localhost/')).rejects.toThrow();
  });
});
