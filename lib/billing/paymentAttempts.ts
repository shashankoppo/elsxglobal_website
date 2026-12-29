import { one, sql } from '@/lib/zerotrust/db';

export const PAYABLE_ORDER_STATUSES = ['pending', 'pending_payment', 'payment_failed', 'payment_cancelled'] as const;
export const MANUAL_PAYMENT_METHODS = ['upi_manual', 'bank_transfer'] as const;
export const PROOF_MAX_BYTES = 5 * 1024 * 1024;
const PROOFS_PER_ORDER = 3;

export type OrderRow = {
  id: string;
  user_id: string;
  status: string;
  payment_status: string | null;
  payment_method: string | null;
  payment_provider: string | null;
  razorpay_order_id: string | null;
  total: string | number;
};

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function isPayableOrder(order: Pick<OrderRow, 'status' | 'payment_status'>): boolean {
  return (PAYABLE_ORDER_STATUSES as readonly string[]).includes(String(order.status || ''))
    && String(order.payment_status || '').toLowerCase() !== 'paid';
}

export async function loadOrder(orderId: string): Promise<OrderRow | null> {
  if (!isUuid(orderId)) return null;
  return one<OrderRow>(
    `SELECT id, user_id, status, payment_status, payment_method, payment_provider, razorpay_order_id, total
       FROM public.hosting_orders WHERE id = $1::uuid`,
    [orderId],
  );
}

async function recordAttempt(order: OrderRow, gateway: string, status: string, metadata: Record<string, unknown>) {
  await sql(
    `INSERT INTO public.transactions (order_id, user_id, amount, currency, gateway, gateway_transaction_id, status, metadata)
     VALUES ($1::uuid, $2::uuid, $3, 'INR', $4, $5, $6, $7::jsonb)`,
    [order.id, order.user_id, Number(order.total) || 0, gateway, gateway === 'razorpay' ? order.razorpay_order_id : null, status, JSON.stringify(metadata)],
  );
}

/** Mark an unpaid order as waiting for payment through the chosen gateway. */
export async function startPaymentAttempt(orderId: string, gateway: 'razorpay' | 'stripe'): Promise<void> {
  await sql(
    `UPDATE public.hosting_orders
        SET status = 'pending_payment', payment_status = 'pending', payment_method = $2, payment_provider = $2, updated_at = now()
      WHERE id = $1::uuid AND status = ANY($3::text[]) AND lower(coalesce(payment_status, '')) <> 'paid'`,
    [orderId, gateway, [...PAYABLE_ORDER_STATUSES]],
  );
}

/** Record that the customer closed the payment window or the gateway declined it. */
export async function endPaymentAttempt(
  order: OrderRow,
  outcome: 'cancelled' | 'failed',
  reason: string,
  actorId: string,
): Promise<string | null> {
  const gateway = order.payment_method || order.payment_provider || (order.razorpay_order_id ? 'razorpay' : 'online');
  const next = outcome === 'failed' ? 'payment_failed' : 'payment_cancelled';
  const updated = await one<{ status: string }>(
    `UPDATE public.hosting_orders
        SET status = $2, payment_status = $3, payment_method = coalesce(payment_method, $4), updated_at = now()
      WHERE id = $1::uuid AND status = ANY($5::text[]) AND lower(coalesce(payment_status, '')) <> 'paid'
      RETURNING status`,
    [order.id, next, outcome, gateway, [...PAYABLE_ORDER_STATUSES]],
  );
  if (!updated) return null;
  await recordAttempt(order, gateway, outcome, { reason: reason.slice(0, 300), actor_id: actorId }).catch(() => undefined);
  return updated.status;
}

export function sniffProofType(bytes: Uint8Array): string | null {
  const at = (i: number, sig: number[]) => sig.every((b, k) => bytes[i + k] === b);
  if (at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (at(0, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50])) return 'image/webp';
  if (at(0, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf';
  return null;
}

export function proofUrlFor(id: string): string {
  return `/api/payments/proof/?id=${id}`;
}

export function proofIdFromUrl(url: string): string | null {
  const m = /^\/api\/payments\/proof\/\?id=([0-9a-f-]{36})$/i.exec(url.trim());
  return m && isUuid(m[1]) ? m[1] : null;
}

export async function saveProof(order: OrderRow, uploadedBy: string, fileName: string, contentType: string, bytes: Buffer): Promise<string> {
  const safeName = fileName.replace(/[^\w.\- ]+/g, '_').slice(0, 120) || 'proof';
  const row = await one<{ id: string }>(
    `INSERT INTO public.payment_proofs (order_id, user_id, uploaded_by, content_type, file_name, byte_size, content)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7) RETURNING id`,
    [order.id, order.user_id, uploadedBy, contentType, safeName, bytes.length, bytes],
  );
  await sql(
    `DELETE FROM public.payment_proofs WHERE order_id = $1::uuid AND id NOT IN (
       SELECT id FROM public.payment_proofs WHERE order_id = $1::uuid ORDER BY created_at DESC LIMIT $2)`,
    [order.id, PROOFS_PER_ORDER],
  );
  return proofUrlFor(String(row!.id));
}

export async function loadProof(id: string) {
  return one<{ id: string; order_id: string; user_id: string; content_type: string; file_name: string; content: Buffer }>(
    `SELECT id, order_id, user_id, content_type, file_name, content FROM public.payment_proofs WHERE id = $1::uuid`,
    [id],
  );
}

export async function submitManualPayment(order: OrderRow, method: string, proofUrl: string): Promise<boolean> {
  const proofId = proofIdFromUrl(proofUrl);
  if (!proofId) return false;
  const proof = await one<{ id: string }>(
    `SELECT id FROM public.payment_proofs WHERE id = $1::uuid AND order_id = $2::uuid`,
    [proofId, order.id],
  );
  if (!proof) return false;
  const updated = await one<{ id: string }>(
    `UPDATE public.hosting_orders
        SET status = 'pending_verification', payment_status = 'pending_verification', payment_method = $2,
            payment_proof_url = $3, updated_at = now()
      WHERE id = $1::uuid AND status = ANY($4::text[]) AND lower(coalesce(payment_status, '')) <> 'paid'
      RETURNING id`,
    [order.id, method, proofUrlFor(proofId), [...PAYABLE_ORDER_STATUSES]],
  );
  if (!updated) return false;
  await recordAttempt(order, method, 'pending', { proofUrl: proofUrlFor(proofId), payment_method: method }).catch(() => undefined);
  return true;
}
