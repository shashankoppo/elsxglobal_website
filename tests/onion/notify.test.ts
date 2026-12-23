import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { planStaffOnionUpdate } from '@/lib/onion/fulfillment';
import {
  classifyMailAttempt,
  onionPortalHref,
  planOnionCustomerNotice,
  staffOnionNoticeCopy,
} from '@/lib/onion/notify';
import { renderMail } from '@/lib/mail/templates';

const ROOT = process.cwd();
const V3 = 'abcdefghijklmnopqrstuvwxyz234567abcdefghijklmnopqrstuvwx.onion';
const V3B = 'bcdefghijklmnopqrstuvwxyz234567abcdefghijklmnopqrstuvwxy.onion';

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('onion customer notify plan', () => {
  it('notifies when staff records or replaces a hostname', () => {
    const recorded = planStaffOnionUpdate({
      currentStatus: 'pending_manual',
      currentHostname: null,
      nextStatus: 'active',
      nextHostname: V3,
    });
    expect(recorded.ok).toBe(true);
    if (!recorded.ok) return;
    const notice = planOnionCustomerNotice({
      requestId: '11111111-1111-4111-8111-111111111111',
      requestName: 'Portal ingress',
      previousHostname: null,
      nextHostname: recorded.onionHostname,
      hostnameChanged: recorded.hostnameChanged,
      hostnameCleared: recorded.hostnameCleared,
      statusChanged: recorded.statusChanged,
      nextStatus: recorded.status,
    });
    expect(notice).toMatchObject({
      kind: 'hostname_recorded',
      hostname: V3,
      href: '/portal/cloud/onion/?id=11111111-1111-4111-8111-111111111111',
      mail: true,
    });
    expect(notice?.message).toContain(V3);
    expect(notice?.message).not.toMatch(/password|secret/i);

    const replaced = planOnionCustomerNotice({
      requestId: '11111111-1111-4111-8111-111111111111',
      requestName: 'Portal ingress',
      previousHostname: V3,
      nextHostname: V3B,
      hostnameChanged: true,
      hostnameCleared: false,
      statusChanged: false,
      nextStatus: 'active',
    });
    expect(replaced?.kind).toBe('hostname_replaced');
    expect(replaced?.hostname).toBe(V3B);
  });

  it('skips unrelated status-only updates and notices failed or disabled', () => {
    expect(
      planOnionCustomerNotice({
        requestId: '11111111-1111-4111-8111-111111111111',
        requestName: 'Portal ingress',
        previousHostname: null,
        nextHostname: null,
        hostnameChanged: false,
        hostnameCleared: false,
        statusChanged: true,
        nextStatus: 'provisioning',
      }),
    ).toBeNull();

    expect(
      planOnionCustomerNotice({
        requestId: '11111111-1111-4111-8111-111111111111',
        requestName: 'Portal ingress',
        previousHostname: V3,
        nextHostname: V3,
        hostnameChanged: false,
        hostnameCleared: true,
        statusChanged: true,
        nextStatus: 'pending_manual',
      }),
    ).toBeNull();

    expect(
      planOnionCustomerNotice({
        requestId: '11111111-1111-4111-8111-111111111111',
        requestName: 'Portal ingress',
        previousHostname: V3,
        nextHostname: V3,
        hostnameChanged: false,
        hostnameCleared: false,
        statusChanged: true,
        nextStatus: 'failed',
      }),
    ).toMatchObject({ kind: 'status_failed' });

    expect(
      planOnionCustomerNotice({
        requestId: '11111111-1111-4111-8111-111111111111',
        requestName: 'Portal ingress',
        previousHostname: V3,
        nextHostname: V3,
        hostnameChanged: false,
        hostnameCleared: false,
        statusChanged: true,
        nextStatus: 'disabled',
      }),
    ).toMatchObject({ kind: 'status_disabled' });
  });

  it('reports mail unavailable instead of a fake sent state', () => {
    expect(classifyMailAttempt({ sent: false, skipped: true, error: 'Mail transport not configured' })).toMatchObject({
      mailed: false,
      mail: 'unavailable',
    });
    expect(
      staffOnionNoticeCopy({
        planned: true,
        portalRecorded: true,
        mailed: false,
        mail: 'unavailable',
        mailDetail: 'Mail transport is not configured on the app service.',
      }),
    ).toMatch(/Mail unavailable/);
    expect(staffOnionNoticeCopy({
      planned: true,
      portalRecorded: true,
      mailed: true,
      mail: 'sent',
      mailDetail: null,
    })).toMatch(/portal and by email/);
  });

  it('renders hostname mail without secrets and deep-links the portal desk', () => {
    const href = onionPortalHref('11111111-1111-4111-8111-111111111111');
    const rendered = renderMail('onion_request_update', {
      to: 'owner@example.com',
      serviceId: '11111111-1111-4111-8111-111111111111',
      planName: 'Portal ingress',
      subject: 'Onion hostname recorded',
      message: `Portal ingress: staff recorded ${V3} on this onion hosting request.`,
      hostname: V3,
      href,
    });
    expect(rendered.subject).toContain('Onion hostname recorded');
    expect(rendered.text).toContain(V3);
    expect(rendered.html).toContain(V3);
    expect(rendered.html).toContain('/portal/cloud/onion/');
    expect(rendered.html).not.toMatch(/password|ssh|private key/i);

    const route = read('app/api/admin/route.ts');
    const desk = read('app/admin/components/onion-desk.tsx');
    const portal = read('app/(portal)/portal/cloud/onion/page.tsx');
    expect(route).toMatch(/notifyAfterStaffOnionWrite/);
    expect(route).toMatch(/clearHostname/);
    expect(desk).toMatch(/Clear hostname/);
    expect(portal).toMatch(/URLSearchParams\(window.location.search\)/);
    expect(read('lib/onion/notify.ts')).toMatch(/notifyUser/);
    expect(read('lib/onion/notify.ts')).toMatch(/emitMailEvent\('onion_request_update'/);
    expect(read('lib/onion/notify.ts')).not.toMatch(/createServiceClient\s*\(/);
  });
});
