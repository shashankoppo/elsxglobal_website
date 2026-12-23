import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canPerformAdminAction } from '@/lib/billing/adminPrivilege';
import {
  isLegalOnionStatus,
  mapAdminOnionRequest,
  normalizeStaffOnionStatus,
  onionRequestMatchesQuery,
  parseStaffRecordedHostname,
  planStaffOnionUpdate,
  summarizeAdminOnionRequests,
} from '@/lib/onion/fulfillment';
import { mapService } from '@/lib/onion/inventory';

const ROOT = process.cwd();
const V3 = 'abcdefghijklmnopqrstuvwxyz234567abcdefghijklmnopqrstuvwx.onion';

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('staff onion fulfillment', () => {
  it('accepts only CHECK statuses and maps console suspend onto disabled', () => {
    expect(isLegalOnionStatus('pending_manual')).toBe(true);
    expect(isLegalOnionStatus('provisioning')).toBe(true);
    expect(isLegalOnionStatus('active')).toBe(true);
    expect(isLegalOnionStatus('failed')).toBe(true);
    expect(isLegalOnionStatus('disabled')).toBe(true);
    expect(isLegalOnionStatus('suspended')).toBe(false);
    expect(normalizeStaffOnionStatus('suspended')).toBe('disabled');
    expect(normalizeStaffOnionStatus('paused')).toBe('disabled');
    expect(normalizeStaffOnionStatus('deleted')).toBeNull();
  });

  it('validates staff-entered hostnames and rejects empty or invented shapes', () => {
    expect(parseStaffRecordedHostname('')).toMatchObject({ error: expect.stringMatching(/provisioned/i) });
    expect(parseStaffRecordedHostname('example.com')).toMatchObject({
      error: expect.stringMatching(/v2 or v3/i),
    });
    expect(parseStaffRecordedHostname(` ${V3.toUpperCase()} `)).toEqual({ hostname: V3 });
    expect(parseStaffRecordedHostname('facebookcorewwwi.onion')).toEqual({
      hostname: 'facebookcorewwwi.onion',
    });
  });

  it('requires a recorded hostname before active and never invents one', () => {
    const pending = planStaffOnionUpdate({
      currentStatus: 'pending_manual',
      currentHostname: null,
      nextStatus: 'active',
    });
    expect(pending.ok).toBe(false);

    const recorded = planStaffOnionUpdate({
      currentStatus: 'pending_manual',
      currentHostname: null,
      nextStatus: 'active',
      nextHostname: V3,
    });
    expect(recorded).toMatchObject({ ok: true, status: 'active', onionHostname: V3, hostnameChanged: true });

    const cleared = planStaffOnionUpdate({
      currentStatus: 'active',
      currentHostname: V3,
      clearHostname: true,
    });
    expect(cleared).toMatchObject({
      ok: true,
      status: 'pending_manual',
      onionHostname: null,
      hostnameCleared: true,
    });

    const clearActive = planStaffOnionUpdate({
      currentStatus: 'active',
      currentHostname: V3,
      clearHostname: true,
      nextStatus: 'active',
    });
    expect(clearActive.ok).toBe(false);

    const illegal = planStaffOnionUpdate({
      currentStatus: 'pending_manual',
      currentHostname: null,
      nextStatus: 'suspended',
    });
    expect(illegal).toMatchObject({ ok: true, status: 'disabled' });

    const unknown = planStaffOnionUpdate({
      currentStatus: 'pending_manual',
      currentHostname: null,
      nextStatus: 'deleted',
    });
    expect(unknown.ok).toBe(false);
  });

  it('maps admin rows for search without treating missing hostnames as live onions', () => {
    const pending = mapAdminOnionRequest(
      {
        id: '11111111-1111-4111-8111-111111111111',
        user_id: '22222222-2222-4222-8222-222222222222',
        name: 'Portal ingress',
        onion_hostname: null,
        target_service_id: '33333333-3333-4333-8333-333333333333',
        status: 'pending_manual',
        created_at: '2026-12-24T00:00:00.000Z',
      },
      'owner@example.com',
    );
    expect(pending.hostnameRecorded).toBe(false);
    expect(pending.ownerEmail).toBe('owner@example.com');
    expect(onionRequestMatchesQuery(pending, 'owner@')).toBe(true);
    expect(onionRequestMatchesQuery(pending, '33333333')).toBe(true);
    expect(summarizeAdminOnionRequests([pending]).pendingManual).toBe(1);

    const junk = mapService({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Portal ingress',
      onion_hostname: 'not-an-onion.example',
      status: 'pending_manual',
    });
    expect(junk.onionHostname).toBeNull();
    expect(junk.hostnameRecorded).toBe(false);
  });

  it('keeps admin fulfillment session-gated and customer hostname writes closed', () => {
    const adminRoute = read('app/api/admin/route.ts');
    const customerRoute = read('app/api/cloud/onion/route.ts');
    const adminPage = read('app/admin/onion/page.tsx');
    const desk = read('app/admin/components/onion-desk.tsx');
    const migration = read('supabase/migrations/20261224121500_onion_staff_hostname_guard.sql');

    expect(adminRoute).toMatch(/auth\.getUser\(\)/);
    expect(adminRoute).toMatch(/list-onion-requests/);
    expect(adminRoute).toMatch(/fulfill-onion-request/);
    expect(adminRoute).toMatch(/planStaffOnionUpdate/);
    expect(adminRoute).toMatch(/onion_fulfill/);
    expect(adminRoute).toMatch(/notifyAfterStaffOnionWrite/);
    expect(adminRoute).toMatch(/No hostname was generated/);
    expect(desk).toMatch(/Paste the hostname you provisioned/);
    expect(desk).not.toMatch(/generateOnion|randomBytes/);
    expect(read('lib/onion/fulfillment.ts')).not.toMatch(/generateOnion|randomBytes/);
    expect(adminPage).toMatch(/OnionDesk/);
    expect(customerRoute).toMatch(/does not accept a customer-supplied hostname/);
    expect(customerRoute).toMatch(/Onion request status is staff-controlled/);
    expect(migration).toMatch(/onion hostname is recorded by staff/);
    expect(canPerformAdminAction('ops_admin', 'fulfill-onion-request')).toBe(true);
    expect(canPerformAdminAction('ops_admin', 'list-onion-requests')).toBe(true);
    expect(canPerformAdminAction('ops_admin', 'resend-onion-mail')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'list-onion-requests')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'fulfill-onion-request')).toBe(false);
    expect(canPerformAdminAction('readonly_admin', 'resend-onion-mail')).toBe(false);
    expect(canPerformAdminAction('support_admin', 'fulfill-onion-request')).toBe(false);
    expect(canPerformAdminAction('support_admin', 'resend-onion-mail')).toBe(false);
    expect(adminRoute).toMatch(/resend-onion-mail/);
    expect(desk).toMatch(/Resend mail/);
    expect(desk).toMatch(/Last mail/);
  });
});
