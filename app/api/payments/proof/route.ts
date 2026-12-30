export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/supabase/auth-helpers';
import { callerMayBillOwner } from '@/lib/portal/serviceAccess';
import { canPerformAdminAction, resolveAdminRoleFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { consumeRateLimit } from '@/lib/http/rateLimit';
import { isPayableOrder, isUuid, loadOrder, loadProof, PROOF_MAX_BYTES, saveProof, sniffProofType } from '@/lib/billing/paymentAttempts';

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return fail('Sign in again to upload payment proof.', 401);
  if (!consumeRateLimit(`payment-proof:${auth.userId}`, { limit: 10, windowMs: 60_000 }).ok) {
    return fail('Too many uploads. Try again in a minute.', 429);
  }
  if (Number(req.headers.get('content-length') || 0) > PROOF_MAX_BYTES + 64 * 1024) {
    return fail('File too large. Maximum 5MB.', 413);
  }
  try {
    const form = await req.formData().catch(() => null);
    const orderId = String(form?.get('orderId') || '');
    const file = form?.get('file');
    if (!isUuid(orderId) || !file || typeof file === 'string') return fail('Choose a payment proof for this order.', 400);
    if (file.size <= 0 || file.size > PROOF_MAX_BYTES) return fail('Upload a file up to 5MB.', 413);

    const order = await loadOrder(orderId);
    if (!order) return fail('Order not found.', 404);
    if (!(await callerMayBillOwner(auth.supabase, auth.userId, String(order.user_id)))) return fail('You cannot pay for this order.', 403);
    if (!isPayableOrder(order)) return fail('This order is no longer waiting for payment.', 409);

    const bytes = Buffer.from(await file.arrayBuffer());
    const type = sniffProofType(bytes);
    if (!type) return fail('Upload a PNG, JPG, WebP image or a PDF.', 415);
    const proofUrl = await saveProof(order, auth.userId, file.name || 'proof', type, bytes);
    try {
      const { emitMailEvent, staffOpsInbox } = await import('@/lib/mail');
      if (auth.user.email) {
        await emitMailEvent('payment_proof_received', {
          to: auth.user.email,
          orderId,
          email: auth.user.email,
        });
      }
      await emitMailEvent('admin_payment_alert', {
        to: staffOpsInbox(),
        orderId,
        planName: 'VaultHost plan',
        email: auth.user.email || undefined,
      });
      const { notifyBillingEvent } = await import('@/lib/notifications');
      await notifyBillingEvent({
        userId: String(order.user_id || auth.userId),
        title: 'Payment proof received',
        message: 'Staff will verify the UPI or bank proof for this order.',
        href: '/portal/billing',
        relatedId: orderId,
      });
    } catch {
      /* proof is stored; mail/notify retry from the outbox */
    }
    return NextResponse.json({ success: true, proofUrl });
  } catch (e) {
    console.error('[payments/proof]', e instanceof Error ? e.message : 'unknown');
    return fail('Payment proof could not be saved. Try again.', 500);
  }
}

export async function GET(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return fail('Sign in to view this payment proof.', 401);
  const id = new URL(req.url).searchParams.get('id') || '';
  if (!isUuid(id)) return fail('Payment proof not found.', 404);
  try {
    const proof = await loadProof(id);
    if (!proof) return fail('Payment proof not found.', 404);
    let allowed = await callerMayBillOwner(auth.supabase, auth.userId, String(proof.user_id));
    if (!allowed) {
      const { data } = await auth.supabase.auth.getUser();
      allowed = Boolean(data.user && canPerformAdminAction(resolveAdminRoleFromAppMetadata(data.user), 'order-detail'));
    }
    if (!allowed) return fail('Payment proof not found.', 404);
    const pdf = proof.content_type === 'application/pdf';
    return new NextResponse(new Uint8Array(proof.content), {
      headers: {
        'Content-Type': proof.content_type,
        'Content-Disposition': `${pdf ? 'attachment' : 'inline'}; filename="${proof.file_name}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    });
  } catch (e) {
    console.error('[payments/proof]', e instanceof Error ? e.message : 'unknown');
    return fail('Payment proof could not be loaded.', 500);
  }
}
