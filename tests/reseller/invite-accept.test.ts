import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import { hashInviteToken } from '@/lib/modules/reseller/service';
import { resellerInviteHref, resellerInvitePath } from '@/lib/modules/reseller/invite-mail';
import { renderMail } from '@/lib/mail/templates';

const ROOT = path.resolve(__dirname, '../..');

describe('reseller invite accept path', () => {
  it('hashes invite tokens and builds a portal accept URL', () => {
    const token = 'a'.repeat(48);
    expect(hashInviteToken(token)).toHaveLength(64);
    expect(resellerInvitePath(token)).toBe(`/portal/reseller-invite/?token=${token}`);
    expect(resellerInviteHref(token)).toContain('/portal/reseller-invite/?token=');
  });

  it('renders the reseller invite mail with an accept CTA', () => {
    const rendered = renderMail('reseller_invite', {
      to: 'buyer@example.com',
      subject: 'Acme invited you to VaultHost',
      href: 'https://www.elsxglobal.com/portal/reseller-invite/?token=abc',
      message: 'Sign in with the invited email and accept.',
    });
    expect(rendered.subject).toContain('Acme');
    expect(rendered.html).toContain('Accept invite');
    expect(rendered.text).toContain('/portal/reseller-invite/');
  });

  it('keeps office catalog complete and admin credit in rupees', () => {
    const office = fs.readFileSync(path.join(ROOT, 'components/reseller/ResellerConsole.tsx'), 'utf8');
    expect(office).not.toMatch(/slice\(0,\s*24\)/);
    expect(office).toMatch(/Order this plan/);
    expect(office).toMatch(/portal\/billing/);
    const admin = fs.readFileSync(path.join(ROOT, 'app/admin/partners/page.tsx'), 'utf8');
    expect(admin).toMatch(/Credit limit \(₹\)/);
    expect(admin).not.toMatch(/Credit limit \(paise\)/);
    expect(admin).toMatch(/Open storefront/);
  });
});
