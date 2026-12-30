import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAIL_EVENTS } from '@/lib/mail/events';
import { renderMail } from '@/lib/mail/templates';
import { isPaidStatus, isUnpaidStatus } from '@/lib/billing/customerLedger';
import { mailIdempotencyKey } from '@/lib/mail/send';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('payment ledger and lifecycle mail', () => {
  it('records captured payments and announces them from fulfillment and collection', () => {
    expect(read('lib/billing/paymentLedger.ts')).toMatch(/payment_transactions/);
    expect(read('lib/billing/orderFulfillment.ts')).toMatch(/announcePaidCapture/);
    expect(read('lib/billing/collectInvoice.ts')).toMatch(/announceCollectedInvoice/);
    expect(read('lib/billing/renewalLinkPay.ts')).toMatch(/announcePaidCapture/);
    expect(read('lib/billing/walletTopup.ts')).toMatch(/announceWalletTopup/);
    expect(read('app/api/razorpay/verify/route.ts')).toMatch(/payment.status !== 'captured'/);
    expect(read('app/api/webhooks/razorpay/route.ts')).toMatch(/announcePaymentFailed/);
    expect(read('app/api/webhooks/razorpay/route.ts')).toMatch(/finishWebhookEvent\(webhookAdmin as never, 'razorpay', claimedEventId, 'failed'\)/);
  });

  it('treats provisioning paid orders as paid and pending_verification as unpaid', () => {
    expect(isPaidStatus('provisioning')).toBe(true);
    expect(isPaidStatus('paid')).toBe(true);
    expect(isUnpaidStatus('pending_verification')).toBe(true);
    expect(isUnpaidStatus('paid')).toBe(false);
  });

  it('covers payment, refund, suspend, wallet, proof, domain, and staff reply mail', () => {
    expect(Object.keys(MAIL_EVENTS)).toEqual(
      expect.arrayContaining([
        'payment_failed',
        'refund_issued',
        'service_suspended',
        'service_restored',
        'wallet_topup',
        'payment_proof_received',
        'domain_registered',
        'ticket_customer_replied',
      ]),
    );
    expect(renderMail('payment_failed', { to: 'a@b.c', orderId: 'ord-1', planName: 'VPS' }).subject).toMatch(/Payment failed/);
    expect(renderMail('wallet_topup', { to: 'a@b.c', totalInr: '100.00' }).text).toMatch(/100.00/);
    expect(renderMail('ticket_customer_replied', { to: 'ops@b.c', ticketId: 't1', subject: 'Down' }).subject).toMatch(/Customer reply/);
  });

  it('does not collapse two ticket replies with different bodies in the same minute', () => {
    const a = mailIdempotencyKey('ticket_replied', { to: 'a@b.c', ticketId: 't1', replyPreview: 'first' }, 'a@b.c');
    const b = mailIdempotencyKey('ticket_replied', { to: 'a@b.c', ticketId: 't1', replyPreview: 'second' }, 'a@b.c');
    expect(a).not.toBe(b);
  });
});
