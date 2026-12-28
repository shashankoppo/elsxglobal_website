import { describe, expect, it } from 'vitest';
import { mergePaymentSettingsForSave, maskPaymentSettingsForAdmin } from '@/lib/billing/paymentSettings';
import { maskProvisioningSettingsForAdmin, mergeProvisioningSettingsForSave } from '@/lib/admin/provisioningSettings';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { publicTrustBadges, sanitizeSiteSettingsForSave, toPublicSiteSettings } from '@/lib/site/siteSettings';

describe('settings round-trips', () => {
  it('publishes only verified and displayed trust badges', () => {
    expect(
      publicTrustBadges([
        { id: 'a', name: 'ISO', verified: true, display: true },
        { id: 'b', name: 'Hidden', verified: true, display: false },
        { id: 'c', name: 'Unverified', verified: false, display: true },
      ]).map((badge) => badge.id)
    ).toEqual(['a']);
  });

  it('rejects invalid site support email and keeps purchases switch', () => {
    expect(sanitizeSiteSettingsForSave({ support_email: 'not-an-email' }).error).toMatch(/email/i);
    const saved = sanitizeSiteSettingsForSave({
      org_name: 'ELSxGlobal',
      tagline: 'Cloud',
      new_customer_purchases_open: false,
      trust_badges: [{ id: 'a', name: 'ISO', verified: true, display: true }],
    });
    expect(saved.error).toBeUndefined();
    expect(saved.row.new_customer_purchases_open).toBe(false);
    expect(toPublicSiteSettings(saved.row).trust_badges).toHaveLength(1);
  });

  it('hydrates bank_details from flat columns and writes both shapes', () => {
    const masked = maskPaymentSettingsForAdmin({
      bank_account_name: 'ELSxGlobal',
      bank_account_number: '123',
      bank_ifsc: 'UTIB0000001',
      bank_name: 'Axis',
    });
    expect((masked.bank_details as { account_name?: string }).account_name).toBe('ELSxGlobal');
    const { row } = mergePaymentSettingsForSave(
      {},
      { bank_details: { account_name: 'Ops', account_number: '999', ifsc: 'UTIB0000001', bank_name: 'Axis' } }
    );
    expect(row.bank_account_name).toBe('Ops');
    expect(row.bank_ifsc).toBe('UTIB0000001');
  });

  it('masks provisioning secrets and aliases Proxmox token fields', () => {
    const masked = maskProvisioningSettingsForAdmin({
      proxmox_secret: 'pve-secret',
      hestiacp_username: 'admin',
    });
    expect(masked.proxmox_secret).toBe('');
    expect(masked.proxmox_secret_configured).toBe(true);
    expect(masked.proxmox_token_secret_configured).toBe(true);
    const saved = mergeProvisioningSettingsForSave(
      { proxmox_token_secret: 'keep-me', hestiacp_user: 'ops' },
      { proxmox_secret: '', hestiacp_username: '' }
    );
    expect(saved.proxmox_token_secret).toBe('keep-me');
    expect(saved.hestiacp_user).toBe('ops');
  });

  it('keeps the admin settings client off the Postgres fallback module', () => {
    const tab = readFileSync(resolve(process.cwd(), 'app/admin/components/payments-settings-tab.tsx'), 'utf8');
    const shared = readFileSync(resolve(process.cwd(), 'lib/site/siteSettingsPublic.ts'), 'utf8');
    expect(tab).toMatch(/siteSettingsPublic/);
    expect(tab).not.toMatch(/from '@\/lib\/site\/siteSettings'/);
    expect(shared).not.toMatch(/pgFallback/);
  });
});
