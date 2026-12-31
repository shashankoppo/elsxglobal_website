import { describe, expect, it } from 'vitest';
import {
  checkoutReturnCopy,
  parseCheckoutReturnQuery,
  resolveCheckoutReturnStatus,
} from '@/lib/billing/checkoutReturn';
import { invoiceAmountDueRupees } from '@/lib/billing/customerLedger';

describe('checkout return states', () => {
  it('parses payment-link and checkout return flags without treating them as paid', () => {
    const returned = parseCheckoutReturnQuery('payment=returned&invoice=inv-1');
    expect(returned.kind).toBe('returned');
    expect(returned.invoiceId).toBe('inv-1');

    const failed = parseCheckoutReturnQuery('razorpay_payment_link_status=failed&order=ord-1');
    expect(failed.kind).toBe('failed');
    expect(failed.orderId).toBe('ord-1');

    const cancelled = parseCheckoutReturnQuery('payment=cancelled');
    expect(cancelled.kind).toBe('cancelled');

    const paidHint = parseCheckoutReturnQuery('status=paid');
    expect(paidHint.kind).toBe('paid_hint');
    expect(
      resolveCheckoutReturnStatus({
        query: paidHint,
        invoiceStatus: 'unpaid',
        found: true,
      }),
    ).toBe('pending');
  });

  it('reads paid, failed, cancelled, and missing from stored rows', () => {
    const query = parseCheckoutReturnQuery('payment=returned&order=ord-1');
    expect(resolveCheckoutReturnStatus({ query, orderStatus: 'paid', found: true })).toBe('paid');
    expect(resolveCheckoutReturnStatus({ query, orderStatus: 'payment_failed', found: true })).toBe('failed');
    expect(resolveCheckoutReturnStatus({ query, orderStatus: 'payment_cancelled', found: true })).toBe('cancelled');
    expect(resolveCheckoutReturnStatus({ query, found: false })).toBe('missing');
    expect(checkoutReturnCopy('pending').title).toMatch(/pending/i);
    expect(checkoutReturnCopy('failed').detail).toMatch(/failed/i);
  });

  it('computes amount due after a stored wallet application', () => {
    expect(invoiceAmountDueRupees({ total: 100, wallet_applied_paise: 2500 })).toBe(75);
    expect(invoiceAmountDueRupees({ amount: 40 })).toBe(40);
    expect(invoiceAmountDueRupees({})).toBeNull();
  });
});
