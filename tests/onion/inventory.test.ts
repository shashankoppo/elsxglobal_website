import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  adapterFromProbe,
  catalogPlans,
  honestyCopy,
  inventoryStatus,
  inventoryStatusLabel,
  isOnionHostname,
  mapService,
  meterCopy,
  runtimeStatusLabel,
  sanitizeRecordedHostname,
  sanitizeServiceName,
  sanitizeTargetServiceId,
} from '@/lib/onion/inventory';
import { getPlan } from '@/lib/platform/plan-registry';

const ROOT = process.cwd();

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('onion hosting inventory', () => {
  it('validates labels and target ids without treating them as live onions', () => {
    expect(sanitizeServiceName(' Portal ingress ')).toBe('Portal ingress');
    expect(sanitizeServiceName('a')).toBeNull();
    expect(sanitizeServiceName('bad\nname')).toBeNull();
    expect(sanitizeTargetServiceId('')).toBeUndefined();
    expect(sanitizeTargetServiceId('not-a-uuid')).toBeNull();
    expect(sanitizeTargetServiceId('11111111-1111-4111-8111-111111111111')).toBe(
      '11111111-1111-4111-8111-111111111111',
    );
    expect(isOnionHostname('abcdefghijklmnopqrstuvwxyz234567abcdefghijklmnopqrstuvwx.onion')).toBe(true);
    expect(isOnionHostname('facebookcorewwwi.onion')).toBe(true);
    expect(isOnionHostname('example.com')).toBe(false);
    expect(sanitizeRecordedHostname(' ABCDEFGHIJKLMNOP.onion ')).toBe('abcdefghijklmnop.onion');
  });

  it('does not treat stored requests as a live Tor fleet or generated hostnames', () => {
    expect(inventoryStatus('pending_manual')).toBe('pending_manual');
    expect(inventoryStatusLabel('pending_manual')).toBe('Waiting for staff fulfillment');
    expect(runtimeStatusLabel(false)).toMatch(/No \.onion hostname recorded/i);
    expect(honestyCopy()).toMatch(/Staff fulfill/i);
    expect(honestyCopy()).not.toMatch(/anonymity SLA is live|we operate the Tor network/i);
    expect(meterCopy().liveReachable).toBeNull();
    expect(meterCopy().circuitCount).toBeNull();

    const pending = mapService({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Portal ingress',
      onion_hostname: null,
      status: 'pending_manual',
      provider: 'tor-onion',
    });
    expect(pending.onionHostname).toBeNull();
    expect(pending.hostnameRecorded).toBe(false);
    expect(pending.liveReachable).toBeNull();
    expect(pending.inventoryStatusLabel).toBe('Waiting for staff fulfillment');

    const recorded = mapService({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Portal ingress',
      onion_hostname: 'abcdefghijklmnopqrstuvwxyz234567abcdefghijklmnopqrstuvwx.onion',
      status: 'active',
    });
    expect(recorded.hostnameValid).toBe(true);
    expect(recorded.liveReachable).toBeNull();
    expect(recorded.runtimeStatusLabel).toMatch(/not probed/i);
  });

  it('reports adapter probe states without claiming hostname mapping', () => {
    const unset = adapterFromProbe({ configured: false, reachable: false });
    expect(unset.configured).toBe(false);
    expect(unset.mapsHostnames).toBe(false);
    expect(unset.fleet).toBe(false);
    expect(unset.title).toMatch(/not configured/i);

    const down = adapterFromProbe({ configured: true, reachable: false });
    expect(down.reachable).toBe(false);
    expect(down.detail).toMatch(/staff/i);

    const up = adapterFromProbe({ configured: true, reachable: true });
    expect(up.reachable).toBe(true);
    expect(up.mapsHostnames).toBe(false);
    expect(up.detail).toMatch(/not a mapped hostname/i);
  });

  it('reads onion catalog prices from the plan registry', () => {
    const starter = getPlan('onion-hosting-starter');
    expect(starter?.category).toBe('privacy');
    expect(catalogPlans().map((plan) => plan.id)).toContain('onion-hosting-starter');
    expect(catalogPlans()[0]?.monthlyPaise).toBe(starter?.price_monthly_paise);
    expect(starter?.price_monthly_paise).toBe(99900);
  });

  it('keeps the portal desk and API honest, session-gated, and user-scoped', () => {
    const page = read('app/(portal)/portal/cloud/onion/page.tsx');
    const route = read('app/api/cloud/onion/route.ts');
    expect(page).toMatch(/CONTACT/);
    expect(page).toMatch(/\/portal\/support/);
    expect(page).toMatch(/No onion hosting requests on this account/);
    expect(page).toMatch(/Loading requests/);
    expect(page).not.toMatch(/PortalShell/);
    expect(page).not.toMatch(/generateOnion|randomBytes/i);
    expect(page).toMatch(/not a live hidden-service fleet/i);
    expect(route).toMatch(/getCloudRequestUser|auth\.getUser\(\)/);
    expect(route).toMatch(/createUserScopedClient/);
    expect(route).not.toMatch(/createServiceClient\s*\(/);
    expect(route).toMatch(/pending_manual/);
    expect(route).not.toMatch(/select\('\*'\)/);
    expect(route).toMatch(/onion_hostname/);
    expect(route).toMatch(/does not accept a customer-supplied hostname/);
    expect(route).toMatch(/Onion request status is staff-controlled/);
    expect(page).toMatch(/hostnameRecorded \? row\.onionHostname/);
    expect(page).toMatch(/URLSearchParams\(window.location.search\)/);
  });
});
