import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import { partnerDeskStatusCopy, validatePartnerProfile } from '@/lib/partners/profile';
import { PORTAL_NAV } from '@/lib/portal/nav';

const ROOT = path.resolve(__dirname, '../..');

describe('partner program desks', () => {
  it('does not treat a missing application as waiting on staff', () => {
    expect(
      partnerDeskStatusCopy({ program: 'infra', applied: false, deskOpen: false })
    ).toBe('Not applied');
    expect(
      partnerDeskStatusCopy({ program: 'delivery', applied: true, status: 'pending', deskOpen: false })
    ).toBe('Pending staff review');
    expect(
      partnerDeskStatusCopy({ program: 'infra', applied: true, status: 'approved', deskOpen: true })
    ).toBe('Infrastructure desk open');
  });

  it('validates infra and delivery profile fields', () => {
    expect(validatePartnerProfile('infra', { regions: 'IN-West', capacity_summary: 'Two hypervisor hosts documented for staff.' }).ok).toBe(true);
    expect(validatePartnerProfile('delivery', { escalation_email: 'not-an-email' }).ok).toBe(false);
    expect(validatePartnerProfile('reseller', { timezone: 'Asia/Kolkata' }).ok).toBe(true);
  });

  it('keeps published claims off the portal sidebar and ships dedicated desks', () => {
    expect(PORTAL_NAV.some((item) => item.href === '/portal/data-room')).toBe(false);
    expect(PORTAL_NAV.some((item) => item.href === '/portal/partners')).toBe(true);
    expect(PORTAL_NAV.some((item) => item.href === '/portal/partners/infra')).toBe(false);
    expect(PORTAL_NAV.some((item) => item.href === '/portal/partners/delivery')).toBe(false);
    expect(fs.existsSync(path.join(ROOT, 'app/(portal)/portal/partners/infra/page.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, 'app/(portal)/portal/partners/delivery/page.tsx'))).toBe(true);
    const dealRoom = fs.readFileSync(path.join(ROOT, 'app/api/deal-room/route.ts'), 'utf8');
    const dealRoomItem = fs.readFileSync(path.join(ROOT, 'app/api/deal-room/[id]/route.ts'), 'utf8');
    const gate = fs.readFileSync(path.join(ROOT, 'lib/partners/deal-room-access.ts'), 'utf8');
    expect(dealRoom).not.toMatch(/category: 'marketplace'/);
    expect(dealRoom).toMatch(/dealRoomOwnerMayAct/);
    expect(dealRoomItem).toMatch(/dealRoomOwnerMayAct/);
    expect(gate).toMatch(/partnerHasOpenDesk/);
    expect(gate).not.toMatch(/createServiceClient/);
  });
});
