import { NextResponse } from 'next/server';
import { createServiceClient, createUserScopedClient } from '@/lib/supabase/server';
import { DomainError, problemFromDomainError } from '@/lib/modules/errors';
import {
  assertActiveReseller,
  createInvite,
  getConsoleSnapshot,
  getResellerByUserId,
  ledgerToCsv,
  linkCustomerByEmail,
  recordStaffPayout,
} from '@/lib/modules/reseller/service';
import { mintResellerKey, revokeResellerKey, type ResellerKeyKind } from '@/lib/modules/reseller/keys';

export const dynamic = 'force-dynamic';

function domainErrorResponse(e: unknown) {
  if (e instanceof DomainError) {
    const problem = problemFromDomainError(e);
    return NextResponse.json(problem, { status: e.status });
  }
  return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
}

async function ownReseller() {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  const admin = createServiceClient();
  const reseller = await getResellerByUserId(admin, data.user.id);
  return { user: data.user, admin, reseller };
}

export async function GET(request: Request) {
  try {
    const ctx = await ownReseller();
    if ('error' in ctx && ctx.error) return ctx.error;
    if (!ctx.reseller) {
      return NextResponse.json({ reseller: null, customers: [], orders: [], ledger: [], payouts: [], invites: [] });
    }
    if (ctx.reseller.status !== 'active') {
      return NextResponse.json({ reseller: ctx.reseller, customers: [], orders: [], ledger: [], payouts: [], invites: [], blocked: true });
    }

    const url = new URL(request.url);
    if (url.searchParams.get('export') === 'ledger') {
      const snap = await getConsoleSnapshot(ctx.admin, ctx.reseller);
      const csv = ledgerToCsv(snap.ledger);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="reseller-ledger-${ctx.reseller.id}.csv"`,
        },
      });
    }

    const snap = await getConsoleSnapshot(ctx.admin, ctx.reseller);
    return NextResponse.json(snap);
  } catch (e) {
    return domainErrorResponse(e);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));

    if (body?.action === 'record_payout') {
      const session = createUserScopedClient();
      const { data, error } = await session.auth.getUser();
      if (error || !data.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      const { isStaffAdminFromAppMetadata } = await import('@/lib/billing/adminPrivilege');
      if (!isStaffAdminFromAppMetadata(data.user)) {
        return NextResponse.json({ error: 'Only staff can record a payout' }, { status: 403 });
      }
      const admin = createServiceClient();
      const result = await recordStaffPayout(admin, {
        resellerId: String(body.resellerId || ''),
        grossPaise: Number(body.grossPaise ?? body.amountPaise),
        tdsPaise: body.tdsPaise != null ? Number(body.tdsPaise) : 0,
        gstPaise: body.gstPaise != null ? Number(body.gstPaise) : 0,
        resellerInvoiceNo: body.resellerInvoiceNo ? String(body.resellerInvoiceNo) : undefined,
        bankUtr: body.bankUtr ? String(body.bankUtr) : undefined,
        note: String(body.note || ''),
        recordedBy: data.user.id,
      });
      return NextResponse.json({
        ok: true,
        payoutId: result.payoutId,
        message: 'Payout recorded with GST/TDS fields. No bank transfer was sent.',
      });
    }

    const ctx = await ownReseller();
    if ('error' in ctx && ctx.error) return ctx.error;
    const reseller = await assertActiveReseller(ctx.reseller);

    if (body?.action === 'invite') {
      const invite = await createInvite(ctx.admin, {
        resellerId: reseller.id,
        email: String(body.email || ''),
      });
      return NextResponse.json({
        ok: true,
        inviteId: invite.inviteId,
        expiresAt: invite.expiresAt,
        // Token returned once for the reseller to share; hash stored server-side.
        token: invite.token,
      });
    }

    if (body?.action === 'mint_key') {
      const kind = String(body.kind || 'read') as ResellerKeyKind;
      if (!['read', 'provision', 'billing'].includes(kind)) {
        throw new DomainError('validation', 'kind must be read | provision | billing');
      }
      const minted = await mintResellerKey(ctx.admin, {
        resellerId: reseller.id,
        userId: ctx.user.id,
        name: String(body.name || 'Reseller key'),
        kind,
        maxOrderPaise: body.maxOrderPaise != null ? Number(body.maxOrderPaise) : null,
        dailySpendCapPaise: body.dailySpendCapPaise != null ? Number(body.dailySpendCapPaise) : null,
      });
      return NextResponse.json({
        ok: true,
        ...minted,
        message: 'Copy the apiKey now. It is not stored in plaintext.',
      });
    }

    if (body?.action === 'revoke_key') {
      await revokeResellerKey(ctx.admin, {
        resellerId: reseller.id,
        keyId: String(body.keyId || ''),
      });
      return NextResponse.json({ ok: true });
    }

    if (body?.action === 'order_create') {
      const { createResellerCustomerOrder } = await import('@/lib/modules/reseller/createOrder');
      const result = await createResellerCustomerOrder(ctx.admin, {
        resellerId: reseller.id,
        planId: String(body.planId || body.plan_id || ''),
        billingCycle: body.billingCycle === 'annual' ? 'annual' : 'monthly',
        customerUserId: body.customerUserId ? String(body.customerUserId) : undefined,
        customerEmail: body.customerEmail ? String(body.customerEmail) : undefined,
        domain: body.domain ? String(body.domain) : undefined,
        location: body.location ? String(body.location) : undefined,
        os: body.os ? String(body.os) : undefined,
      });
      return NextResponse.json({
        ok: true,
        ...result,
        message:
          'Order created as pending_payment. Customer completes Razorpay checkout; commission accrues after atomic claim.',
        checkoutHint: '/vaulthost/checkout',
      });
    }

    const linked = await linkCustomerByEmail(ctx.admin, {
      resellerId: reseller.id,
      email: String(body.email || ''),
      actorUserId: ctx.user.id,
    });
    return NextResponse.json({ ok: true, customer_user_id: linked.customer_user_id });
  } catch (e) {
    return domainErrorResponse(e);
  }
}
