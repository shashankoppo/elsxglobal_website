import { describe, expect, it } from 'vitest';
import { CONTACT } from '@/lib/contact';
import {
  backendCopy,
  builderBaseUrl,
  deploymentStatusLabel,
  deploymentsCopy,
  inventoryStatusLabel,
  isLoopbackBuilderUrl,
  logsCopy,
  meterCopy,
  nameFromGitRepo,
  runtimeStatusLabel,
  sanitizeBranch,
  sanitizeBuildCommand,
  sanitizeDomain,
  sanitizeGitRepo,
  sanitizeOutputDir,
  sanitizeProjectName,
  storedDomain,
  supportLine,
} from '@/lib/pages/inventory';

describe('pages desk inventory', () => {
  it('normalizes project names and rejects unsafe identifiers', () => {
    expect(sanitizeProjectName('Portal Web')).toBe('portal-web');
    expect(sanitizeProjectName('app')).toBe('app');
    expect(sanitizeProjectName('a')).toBeNull();
    expect(sanitizeProjectName('../etc')).toBeNull();
    expect(nameFromGitRepo('https://github.com/acme/storefront.git')).toBe('storefront');
  });

  it('stores git remotes, branches, and hostnames without inventing a production URL', () => {
    expect(sanitizeGitRepo('github.com/acme/storefront')).toBe('https://github.com/acme/storefront');
    expect(sanitizeGitRepo('https://gitlab.com/acme/storefront.git')).toBe('https://gitlab.com/acme/storefront');
    expect(sanitizeGitRepo('http://github.com/acme/storefront')).toBeNull();
    expect(sanitizeGitRepo('https://localhost/acme/storefront')).toBeNull();
    expect(sanitizeBranch('release/1.2')).toBe('release/1.2');
    expect(sanitizeBranch('../main')).toBeNull();
    expect(sanitizeBuildCommand('npm run build')).toBe('npm run build');
    expect(sanitizeBuildCommand('bad\ncmd')).toBeNull();
    expect(sanitizeOutputDir('.next')).toBe('.next');
    expect(sanitizeOutputDir('../dist')).toBeNull();
    expect(sanitizeDomain('')).toBeNull();
    expect(sanitizeDomain('app.example.com')).toBe('app.example.com');
    expect(sanitizeDomain('https://app.example.com/')).toBe('app.example.com');
    expect(sanitizeDomain('not a domain')).toBeUndefined();
    expect(storedDomain(null).published).toBe(false);
    expect(storedDomain(null).href).toBeNull();
    expect(storedDomain('shop.example.com').href).toBe('https://shop.example.com');
  });

  it('does not treat a missing or loopback builder as a Pages CDN fleet', () => {
    expect(builderBaseUrl({})).toBeNull();
    expect(builderBaseUrl({ COOLIFY_BASE_URL: 'http://localhost:8000' })).toBe('http://localhost:8000');
    expect(isLoopbackBuilderUrl('http://localhost:8000')).toBe(true);
    expect(isLoopbackBuilderUrl('http://127.0.0.1:8000')).toBe(true);
    expect(isLoopbackBuilderUrl('https://coolify.example.com')).toBe(false);

    const absent = backendCopy({ configured: false, reachable: false, loopback: false });
    expect(absent.fleet).toBe(false);
    expect(absent.detail).toMatch(/not treated as a fleet/);
    expect(absent.detail).toMatch(/no preview URL is issued/);
    expect(absent.detail).not.toMatch(/Cloudflare Pages is live/i);

    const loopback = backendCopy({ configured: true, reachable: true, loopback: true });
    expect(loopback.fleet).toBe(false);
    expect(loopback.detail).toMatch(/not a Cloudflare Pages fleet/);
    expect(runtimeStatusLabel({ configured: false, reachable: false, loopback: false }, 'idle')).toBe(
      'Builder unavailable',
    );
    expect(runtimeStatusLabel({ configured: true, reachable: true, loopback: true }, 'live')).toBe(
      'Loopback builder answered',
    );
    expect(inventoryStatusLabel('live', storedDomain(null))).toBe('Marked live; no hostname stored');
    expect(deploymentStatusLabel('queued', { configured: false, reachable: false, loopback: false })).toMatch(
      /no builder is attached/,
    );
  });

  it('keeps meters and deployment lists empty unless real rows exist', () => {
    expect(meterCopy().deploymentsToday).toBeNull();
    expect(meterCopy().bandwidthBytes).toBeNull();
    expect(meterCopy().detail).toMatch(/not usage meters/);
    expect(deploymentsCopy(0).collected).toBe(false);
    expect(deploymentsCopy(0).detail).toMatch(/does not invent/);
    expect(deploymentsCopy(2).collected).toBe(true);
    expect(logsCopy(false).collected).toBe(false);
    expect(logsCopy(false).detail).toMatch(/No build log is stored/);
    expect(supportLine()).toContain(CONTACT.email.support);
    expect(supportLine()).toContain(CONTACT.website.main);
  });
});
