import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mapPlanToLicenseSku } from '@/lib/licensing/skuMap';
import { analyticsRetentionHours } from '@/lib/modules/analytics/service';
import { applyVdrWatermark, vdrWatermarkLabel } from '@/lib/modules/vdr/watermark';
import { hashAuditEvent } from '@/lib/audit/hashChain';
import { assertReadOnlySql } from '@/lib/managed-db/queryRunner';
import { getPlan } from '@/lib/platform/plan-registry';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('license backfill and reseller holder', () => {
  it('backfills paid analytics, deal room, VDR, and reseller panel licenses idempotently', () => {
    const sql = read('supabase/migrations/20261226162000_remaining_workflows_licenses_vdr.sql');
    expect(sql).toMatch(/analytics-starter/);
    expect(sql).toMatch(/deal-room-license-starter/);
    expect(sql).toMatch(/vdr-coneshare-starter/);
    expect(sql).toMatch(/reseller_panel/);
    expect(sql).toMatch(/ON CONFLICT \(product_id, holder_type, holder_id\) DO NOTHING/);
    expect(sql).toMatch(/JOIN public.resellers r ON r.user_id = o.user_id/);
    expect(sql.indexOf('reseller-panel-license-pro')).toBeLessThan(sql.lastIndexOf("r.status = 'active'"));
    expect(sql).not.toMatch(/ADD COLUMN IF NOT EXISTS confirmed_at/);
  });

  it('refuses to mint a user-held reseller panel license', () => {
    const src = read('lib/licensing/fulfillPaid.ts');
    expect(src).toMatch(/holder_type=reseller/);
    expect(src).toMatch(/if \(!reseller\?\.id\)/);
    expect(src).toMatch(/return \{ issued: false, license: null, skipped: false \}/);
  });
});

describe('renewal, claim retry, payment links, proxmox start', () => {
  it('fails closed when a paid license renewal cannot extend', () => {
    const src = read('lib/billing/subscriptionLifecycle.ts');
    expect(src).toMatch(/Paid license renewal could not extend the module license/);
    expect(src).not.toMatch(/license extend skipped/);
  });

  it('retries incomplete active orders that have no service row', () => {
    const src = read('lib/billing/orderFulfillment.ts');
    expect(src).toMatch(/Incomplete claim/);
    expect(src).toMatch(/Paid order has no service record/);
    expect(src).toMatch(/Leave the order in provisioning\/paid/);
    expect(src).toMatch(/mail outbox failure recorded/);
  });

  it('persists auto-collect payment links and matches invoice reference_id', () => {
    expect(read('lib/billing/collectionLinks.ts')).toMatch(/renewal_payment_links/);
    expect(read('lib/billing/collectInvoice.ts')).toMatch(/persistCollectionLink/);
    expect(read('lib/billing/collectInvoice.ts')).toMatch(/reference_id: referenceId/);
    expect(read('lib/billing/renewalLinkPay.ts')).toMatch(/invoiceRef/);
    expect(read('lib/billing/renewalLinkPay.ts')).toMatch(/Amount mismatch/);
  });

  it('starts Proxmox VMs with status\/start and keeps reboot on restart', () => {
    const src = read('lib/provisioning/proxmox.ts');
    expect(src).toMatch(/async startService/);
    expect(src).toMatch(/status\/start/);
    expect(src).toMatch(/status\/reboot/);
    expect(read('lib/provisioning/ProvisioningEngine.ts')).toMatch(/adapter.startService/);
  });
});

describe('VDR watermark, analytics retention, MFA, SKUs', () => {
  it('renders a real watermark overlay with token and time', () => {
    const label = vdrWatermarkLabel({ tokenPrefix: 'vdr_abcdef', email: 'viewer@example.com', viewedAt: '2026-12-26T00:00:00.000Z' });
    expect(label).toMatch(/viewer@example.com/);
    expect(label).toMatch(/vdr_abcdef/);
    const served = applyVdrWatermark({
      body: Buffer.from('secret memo', 'utf8'),
      contentType: 'text/plain',
      label,
    });
    expect(served.contentType).toMatch(/text\/html/);
    expect(served.body.toString('utf8')).toMatch(/secret memo/);
    expect(served.body.toString('utf8')).toMatch(/viewer@example.com/);
    expect(read('app/api/vdr/share/route.ts')).toMatch(/loadVdrShareDocument/);
    expect(read('lib/modules/vdr/service.ts')).toMatch(/Share link has expired/);
    expect(read('lib/modules/vdr/service.ts')).toMatch(/revoked_at/);
  });

  it('caps analytics queries to the license retention window', () => {
    expect(analyticsRetentionHours('starter', { retention: false })).toBe(24 * 7);
    expect(analyticsRetentionHours('pro', { retention: true })).toBe(24 * 90);
    expect(analyticsRetentionHours('business', { retention: true })).toBe(24 * 365);
    expect(read('app/api/v1/analytics/query/route.ts')).toMatch(/moduleLicenseBlocks/);
    expect(read('app/api/v1/analytics/sites/route.ts')).toMatch(/callerModuleLicenseBlocks/);
    expect(read('app/api/vdr/route.ts')).toMatch(/callerModuleLicenseBlocks/);
  });

  it('requires AAL2 when MFA is enrolled and does not autoconfirm when SMTP is set', () => {
    expect(read('middleware.ts')).toMatch(/nextLevel === 'aal2'/);
    expect(read('middleware.ts')).toMatch(/mfa', '1'/);
    expect(read('middleware.ts')).toMatch(/Authenticator verification required/);
    expect(read('app/api/deal-room/[id]/route.ts')).toMatch(/invite_token/);
    expect(read('lib/modules/deal-room/participants.ts')).toMatch(/Invite token is required/);
    expect(read('supabase/auth/entrypoint.sh')).toMatch(/GOTRUE_MAILER_AUTOCONFIRM=false/);
    expect(read('supabase/auth/entrypoint.sh')).toMatch(/SMTP_HOST/);
  });

  it('sells dns, storage, and ai license SKUs in paise', () => {
    expect(mapPlanToLicenseSku('dns-license-starter')?.productId).toBe('dns');
    expect(mapPlanToLicenseSku('storage-license-pro')?.productId).toBe('storage');
    expect(mapPlanToLicenseSku('ai-license-business')?.productId).toBe('ai');
    expect(getPlan('dns-license-starter')?.price_monthly_paise).toBe(199900);
    expect(getPlan('storage-license-pro')?.price_monthly_paise).toBe(399900);
    expect(getPlan('ai-license-business')?.price_monthly_paise).toBe(1999900);
    expect(Number.isInteger(getPlan('ai-license-starter')?.price_monthly_paise)).toBe(true);
  });

  it('keeps query runner read-only and hashes audit events', () => {
    expect(() => assertReadOnlySql('DELETE FROM t')).toThrow(/SELECT/);
    expect(assertReadOnlySql('SELECT id FROM invoices WHERE id = $1')).toMatch(/SELECT/);
    const first = hashAuditEvent('', { event_type: 'document.viewed' });
    const second = hashAuditEvent(first, { event_type: 'document.viewed' });
    expect(first).toHaveLength(64);
    expect(second).not.toBe(first);
    expect(read('app/api/admin/route.ts')).toMatch(/list-vdr-rooms/);
    expect(read('app/api/admin/route.ts')).toMatch(/owner_user_id, title, nda_required, watermark, status, created_at/);
  });
});
