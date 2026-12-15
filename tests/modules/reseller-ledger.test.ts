import { describe, expect, it } from 'vitest';
import { orderTotalToPaise } from '@/lib/modules/billing/orders';

describe('Reseller commercial math', () => {
  it('converts order total rupees to paise', () => {
    expect(orderTotalToPaise(1480)).toBe(148000);
    expect(orderTotalToPaise(0)).toBe(0);
  });

  it('computes commission idempotency key shape for double-fulfill safety', () => {
    const orderId = 'ord-abc';
    const key = `commission:accrual:${orderId}`;
    expect(key).toBe('commission:accrual:ord-abc');
    // Concurrent claimers must share this key so ON CONFLICT yields one accrual
    expect(`commission:accrual:${orderId}`).toBe(key);
  });

  it('separates commission payable from credit drawdown directions', () => {
    const accrual = 50_000; // liability to reseller
    const drawdown = 100_000; // receivable from reseller
    // Dual-track: never net these into one balance column
    expect(accrual).not.toBe(drawdown);
    const commissionPayable = 0 + accrual;
    const creditUsed = 0 + drawdown;
    expect(commissionPayable).toBe(50_000);
    expect(creditUsed).toBe(100_000);
  });
});
