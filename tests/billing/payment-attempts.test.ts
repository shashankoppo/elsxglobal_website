import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import { isPayableOrder, proofIdFromUrl, proofUrlFor, sniffProofType } from '@/lib/billing/paymentAttempts';
import { publicTrustBadges } from '@/lib/site/siteSettingsPublic';
import { isUnpaidStatus } from '@/lib/billing/customerLedger';

const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

describe('payment attempts and proofs', () => {
  it('accepts only image and PDF proof content', () => {
    expect(sniffProofType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
    expect(sniffProofType(Buffer.from('%PDF-1.7'))).toBe('application/pdf');
    expect(sniffProofType(Buffer.from('<svg></svg>'))).toBeNull();
  });

  it('only links proofs stored by this app', () => {
    const id = '11111111-2222-4333-8444-555555555555';
    expect(proofIdFromUrl(proofUrlFor(id))).toBe(id);
    expect(proofIdFromUrl('https://example.com/proof.png')).toBeNull();
  });

  it('keeps cancelled attempts payable and paid orders closed', () => {
    expect(isPayableOrder({ status: 'payment_cancelled', payment_status: 'cancelled' })).toBe(true);
    expect(isPayableOrder({ status: 'pending_payment', payment_status: 'paid' })).toBe(false);
    expect(isPayableOrder({ status: 'cancelled', payment_status: 'pending' })).toBe(false);
    expect(isUnpaidStatus('payment_cancelled')).toBe(true);
    expect(read('supabase/migrations/20261229240000_payment_proofs_and_cancellation.sql')).toMatch(/'payment_cancelled'\)/);
    expect(read('components/portal/PayOrderButton.tsx')).toMatch(/reportPaymentAttempt/);
    expect(read('app/(vaulthost)/vaulthost/checkout/checkout-client.tsx')).toMatch(/reportPaymentAttempt/);
  });

  it('replaces retired partner badges with NameSilo', () => {
    const badges = publicTrustBadges([
      { id: 'godaddy-reseller', name: 'GoDaddy Authorized Reseller', verified: true, display: true },
      { id: 'aws-partner', name: 'AWS Partner Network', verified: true, display: true },
    ]);
    expect(badges.map((b) => b.name)).toEqual(['NameSilo Authorized Reseller']);
  });
});
