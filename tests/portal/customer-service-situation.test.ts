import { describe, expect, it } from 'vitest';
import { customerServiceKind, customerServiceSituation } from '@/lib/portal/customerServiceSituation';

describe('customer service situation', () => {
  it('treats domain registrations as registrar desks', () => {
    expect(customerServiceKind({ tier: 'domain', planName: 'Domain .com' })).toBe('domain');
    const situation = customerServiceSituation({
      kind: 'domain',
      status: 'active',
      domain: 'example.com',
    });
    expect(situation.showRegistrar).toBe(true);
    expect(situation.showServerAccess).toBe(false);
    expect(situation.showConsole).toBe(false);
    expect(situation.showPower).toBe(false);
  });

  it('keeps compute access visible and host tools behind delivery', () => {
    expect(customerServiceKind({ planId: 'vps-standard', planName: 'VPS Standard' })).toBe('compute');
    const pending = customerServiceSituation({
      kind: 'compute',
      status: 'pending_provisioning',
      credentialState: 'awaiting_credentials',
    });
    expect(pending.showConsole).toBe(true);
    expect(pending.showHostTools).toBe(false);
    const ready = customerServiceSituation({
      kind: 'compute',
      status: 'active',
      hostname: 'vps.example',
      credentialsDelivered: true,
    });
    expect(ready.showHostTools).toBe(true);
    expect(ready.showMailboxes).toBe(true);
  });

  it('opens mailbox tools for email plans after delivery', () => {
    expect(customerServiceKind({ planId: 'email-starter', planName: 'Email Starter' })).toBe('email');
    const situation = customerServiceSituation({
      kind: 'email',
      status: 'active',
      domain: 'mail.example',
      credentialsDelivered: true,
    });
    expect(situation.showMailboxes).toBe(true);
    expect(situation.showPower).toBe(false);
    expect(situation.showConsole).toBe(false);
  });

  it('does not treat cloud products as VPS consoles', () => {
    expect(customerServiceKind({ planId: 'storage-starter', planName: 'Storage Starter' })).toBe('storage');
    expect(customerServiceKind({ planId: 'tunnel-starter', planName: 'Tunnel Starter' })).toBe('tunnel');
    expect(customerServiceKind({ planId: 'workers-starter', planName: 'Workers Starter' })).toBe('workers');
    expect(customerServiceKind({ planId: 'shared-starter', planName: 'Shared Starter' })).toBe('hosting');
    const situation = customerServiceSituation({
      kind: 'storage',
      status: 'active',
      credentialsDelivered: true,
    });
    expect(situation.showConsole).toBe(false);
    expect(situation.showPower).toBe(false);
    expect(situation.showServerAccess).toBe(false);
    expect(situation.deskHref).toBe('/portal/cloud/storage');
    const pendingDesk = customerServiceSituation({
      kind: 'storage',
      status: 'pending_provisioning',
      credentialState: 'not_applicable',
    });
    expect(pendingDesk.pending).toBe(false);
    expect(pendingDesk.nextAction).toMatch(/storage desk/i);
  });
});
