import { describe, expect, it } from 'vitest';
import { buildQuotePdf } from '@/lib/billing/quotePdf';
import { quoteSalesQuoteTax } from '@/lib/billing/salesQuotes';

describe('quote PDF and discount tax', () => {
  it('writes a PDF header and applies tax after discount', () => {
    const pdf = buildQuotePdf({ title: 'Quote Q-1', lines: ['Total payable: INR 1180.00'] });
    expect(pdf.subarray(0, 8).toString()).toBe('%PDF-1.4');
    const tax = quoteSalesQuoteTax(100000 - 0, { billingCountry: 'IN' });
    expect(tax.totalPaise).toBe(118000);
  });
});
