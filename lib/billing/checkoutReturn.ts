/**
 * Checkout and payment-link return states for the customer billing desk.
 * Query flags never mark an order paid. Stored order/invoice status does.
 */

import { isPaidStatus, isRefundedStatus, isUnpaidStatus, rowStatus } from '@/lib/billing/customerLedger';

export type CheckoutReturnKind =
  | 'returned'
  | 'paid_hint'
  | 'failed'
  | 'cancelled'
  | 'pending_hint'
  | 'none';

export type CheckoutReturnQuery = {
  kind: CheckoutReturnKind;
  orderId: string | null;
  invoiceId: string | null;
  renewal: boolean;
  rawStatus: string | null;
};

export type CheckoutReturnResolution =
  | 'loading'
  | 'paid'
  | 'pending'
  | 'failed'
  | 'cancelled'
  | 'refunded'
  | 'unknown'
  | 'missing';

const ORDER_KEYS = ['order', 'orderId', 'order_id'] as const;
const INVOICE_KEYS = ['invoice', 'invoiceId', 'invoice_id'] as const;

function firstParam(params: URLSearchParams, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = String(params.get(key) || '').trim();
    if (value) return value;
  }
  return null;
}

export function parseCheckoutReturnQuery(input: URLSearchParams | string): CheckoutReturnQuery {
  const params = typeof input === 'string' ? new URLSearchParams(input.startsWith('?') ? input.slice(1) : input) : input;
  const payment = String(params.get('payment') || '').trim().toLowerCase();
  const linkStatus = String(
    params.get('razorpay_payment_link_status') || params.get('status') || '',
  )
    .trim()
    .toLowerCase();
  const renewal = String(params.get('renewal') || '').trim().toLowerCase() === 'paid';
  const rawStatus = payment || linkStatus || (renewal ? 'paid' : '') || null;

  let kind: CheckoutReturnKind = 'none';
  if (payment === 'failed' || linkStatus === 'failed' || linkStatus === 'expired') kind = 'failed';
  else if (payment === 'cancelled' || payment === 'canceled' || linkStatus === 'cancelled' || linkStatus === 'canceled') {
    kind = 'cancelled';
  } else if (payment === 'pending' || linkStatus === 'created' || linkStatus === 'partially_paid') {
    kind = 'pending_hint';
  } else if (payment === 'returned' || renewal) kind = 'returned';
  else if (payment === 'paid' || linkStatus === 'paid') kind = 'paid_hint';
  else if (rawStatus) kind = 'returned';

  return {
    kind,
    orderId: firstParam(params, ORDER_KEYS),
    invoiceId: firstParam(params, INVOICE_KEYS),
    renewal,
    rawStatus,
  };
}

export function resolveCheckoutReturnStatus(input: {
  query: CheckoutReturnQuery;
  orderStatus?: string | null;
  invoiceStatus?: string | null;
  found: boolean;
}): CheckoutReturnResolution {
  if (!input.found && (input.query.orderId || input.query.invoiceId)) return 'missing';
  const status = String(input.invoiceStatus || input.orderStatus || '')
    .trim()
    .toLowerCase();
  if (status && isRefundedStatus(status)) return 'refunded';
  if (status && isPaidStatus(status)) return 'paid';
  if (status === 'payment_failed' || status === 'failed') return 'failed';
  if (status === 'payment_cancelled' || status === 'cancelled' || status === 'canceled') return 'cancelled';
  if (status && isUnpaidStatus(status)) return 'pending';
  if (input.query.kind === 'failed') return 'failed';
  if (input.query.kind === 'cancelled') return 'cancelled';
  if (input.query.kind === 'none' && !status) return 'unknown';
  return status ? 'unknown' : 'pending';
}

export function checkoutReturnCopy(resolution: CheckoutReturnResolution): { title: string; detail: string } {
  switch (resolution) {
    case 'loading':
      return {
        title: 'Confirming payment',
        detail: 'This page reads the stored order and invoice. A return URL does not mark a charge as paid.',
      };
    case 'paid':
      return {
        title: 'Payment stored as paid',
        detail: 'The order or invoice row is paid. Fulfillment still uses the atomic claim. Track the service from the portal.',
      };
    case 'pending':
      return {
        title: 'Payment still pending',
        detail: 'The charge is not stored as paid yet. Refresh this page, or pay again from the unpaid order or invoice.',
      };
    case 'failed':
      return {
        title: 'Payment failed',
        detail: 'The last attempt failed. No successful payment is stored. You can retry from the unpaid order or invoice.',
      };
    case 'cancelled':
      return {
        title: 'Payment cancelled',
        detail: 'Checkout was closed before a successful charge. The order stays unpaid until a payment is stored.',
      };
    case 'refunded':
      return {
        title: 'Charge refunded',
        detail: 'A refund is stored on this order or invoice. Credit notes appear after the refund is recorded.',
      };
    case 'missing':
      return {
        title: 'Billing record not found',
        detail: 'No order or invoice for this return is visible on the signed-in account.',
      };
    default:
      return {
        title: 'Payment return received',
        detail: 'Open billing to review stored orders and invoices. This page does not invent a paid status.',
      };
  }
}

export function rowReturnStatus(row: { status?: unknown; payment_status?: unknown } | null | undefined): string | null {
  if (!row) return null;
  const status = rowStatus(row);
  return status === 'unknown' ? null : status;
}
