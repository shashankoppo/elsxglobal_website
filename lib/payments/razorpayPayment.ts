/**
 * Fetch a captured Razorpay payment. Amount checks fail closed if the API is unreachable.
 */

import { getRazorpayCredentials } from '@/lib/billing/paymentSettings';

export type RazorpayPaymentSnapshot = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
};

export async function fetchRazorpayPayment(paymentId: string): Promise<RazorpayPaymentSnapshot | null> {
  const creds = await getRazorpayCredentials();
  if (!creds.keyId || !creds.keySecret || !paymentId) return null;
  const auth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
  const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: `Basic ${auth}` },
    cache: 'no-store',
  });
  if (!res.ok) return null;
  const json = (await res.json()) as {
    id?: string;
    order_id?: string;
    amount?: number;
    currency?: string;
    status?: string;
  };
  if (!json.id || !json.order_id) return null;
  return {
    id: String(json.id),
    order_id: String(json.order_id),
    amount: Math.round(Number(json.amount || 0)),
    currency: String(json.currency || 'INR').toUpperCase(),
    status: String(json.status || ''),
  };
}
