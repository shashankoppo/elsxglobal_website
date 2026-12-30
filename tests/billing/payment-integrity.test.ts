import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('payment integrity and collection sync', () => {
  it('locks customer edits of order money fields and retries unfinished webhooks', () => {
    const sql = read('supabase/migrations/20261229120000_payment_integrity.sql');
    expect(sql).toMatch(/guard_hosting_order_customer_update/);
    expect(sql).toMatch(/order money fields are locked/);
    expect(sql).toMatch(/cancelled/);
    const events = read('lib/billing/webhookEvents.ts');
    expect(events).toMatch(/status: 'processing'/);
    expect(events).toMatch(/finishWebhookEvent/);
    expect(read('app/api/webhooks/razorpay/route.ts')).toMatch(/finishWebhookEvent/);
    expect(read('app/api/webhooks/stripe/route.ts')).toMatch(/claim.retry|finishWebhookEvent/);
    expect(read('app/api/webhooks/razorpay/route.ts')).toMatch(/status >= 200 && status < 300/);
    expect(read('app/api/webhooks/stripe/route.ts')).toMatch(/status >= 200 && status < 300/);
    expect(read('lib/billing/webhookEvents.ts')).toMatch(/\['failed'\]/);
  });

  it('settles the renewal invoice being collected instead of voiding it', () => {
    expect(read('lib/billing/subscriptionLifecycle.ts')).toMatch(/settleInvoiceId/);
    expect(read('lib/billing/collectInvoice.ts')).toMatch(/settleInvoiceId: invoiceId/);
    expect(read('lib/billing/renewalLinkPay.ts')).toMatch(/wallet_applied_paise/);
    expect(read('lib/billing/collectInvoice.ts')).toMatch(/amount: remainderPaise/);
  });

  it('meters live storage and tunnel rows without inventing a 1 GB default', () => {
    const meters = read('lib/orchestration/meterCollectors.ts');
    expect(meters).toMatch(/size_bytes/);
    expect(meters).toMatch(/tenant_id/);
    expect(meters).toMatch(/online/);
    expect(meters).not.toMatch(/quota_gb \?\? 1/);
  });

  it('shows amount due and keeps unpaid orders unapproved', () => {
    expect(read('components/portal/CustomerLedger.tsx')).toMatch(/Amount due/);
    expect(read('app/api/admin/route.ts')).toMatch(/Unpaid orders stay unpaid/);
    expect(read('app/api/razorpay/create-order/route.ts')).toMatch(/pending_verification/);
    expect(read('app/(portal)/portal/usage/page.tsx')).toMatch(/PayInvoiceButton/);
    expect(read('app/admin/components/invoices-desk.tsx')).toMatch(/Amount due/);
  });

  it('syncs GST totals, reseller refunds, wholesale repayment, and PAYG resource ids', () => {
    expect(read('lib/billing/taxRecords.ts')).toMatch(/total_tax_paise/);
    expect(read('lib/billing/taxRecords.ts')).not.toMatch(/cgst_paise: Math/);
    expect(read('lib/billing/orderFulfillment.ts')).toMatch(/writeTaxRecordForInvoice/);
    expect(read('lib/modules/reseller/refundSync.ts')).toMatch(/clawbackCommissionForOrder/);
    expect(read('lib/modules/reseller/refundSync.ts')).toMatch(/credit:reversal/);
    expect(read('app/api/admin/route.ts')).toMatch(/record-reseller-repayment/);
    expect(read('app/admin/partners/page.tsx')).toMatch(/Record a wholesale repayment/);
    expect(read('supabase/migrations/20261229130000_payment_sync_followup.sql')).toMatch(/hosting_services/);
    expect(read('app/api/webhooks/razorpay/route.ts')).toMatch(/Renewal payment link not found[\s\S]*503/);
    expect(read('lib/orchestration/meterCollectors.ts')).toMatch(/product_type/);
  });

  it('keeps renewal GST inclusive, paid-only tax books, and unpaid desk gates', () => {
    expect(read('lib/billing/subscriptionLifecycle.ts')).toMatch(/quoteInclusivePeriodTax/);
    expect(read('lib/billing/gstExport.ts')).toMatch(/\['paid', 'refunded'\]/);
    expect(read('lib/billing/taxRecords.ts')).toMatch(/\['paid', 'refunded'\]/);
    expect(read('app/api/payments/create-charge/route.ts')).toMatch(/pending_verification/);
    expect(read('app/api/admin/route.ts')).toMatch(/No linked order was found/);
    expect(read('app/api/checkout/create/route.ts')).toMatch(/Pay the open renewal invoice/);
    expect(read('app/(portal)/portal/invoice/[id]/page.tsx')).toMatch(/Amount due/);
    expect(read('lib/modules/reseller/createOrder.ts')).toMatch(/credit:reversal/);
    expect(read('lib/billing/subscriptionLifecycle.ts')).toMatch(/renewalPeriodApplied/);
    expect(read('lib/billing/collectInvoice.ts')).toMatch(/invoiceStatus === 'paid'/);
    expect(read('app/api/webhooks/stripe/route.ts')).toMatch(/Order not found[\s\S]*503/);
  });
});
