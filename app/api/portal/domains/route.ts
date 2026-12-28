import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/supabase/auth-helpers';
import { consumeRateLimit } from '@/lib/http/rateLimit';
import { runDomainControl, requestDomainTransfer, listCustomerTransferRequests, type DomainControlAction } from '@/lib/domains/domainControl';

export const dynamic = 'force-dynamic';

const ACTIONS = new Set<DomainControlAction>(['sync', 'lock', 'unlock', 'nameservers', 'email-auth-code']);

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const transfers = await listCustomerTransferRequests(auth.userId);
  return NextResponse.json({ transfers });
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const limited = consumeRateLimit(`portal-domain:${auth.userId}`, { limit: 12, windowMs: 60_000 });
  if (!limited.ok) {
    return NextResponse.json({ error: 'Too many domain actions. Try again shortly.' }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || '');

  if (action === 'transfer-request') {
    const result = await requestDomainTransfer({
      userId: auth.userId,
      domain: String(body.domain || ''),
      authCode: String(body.authCode || ''),
    });
    if (!result.ok) return NextResponse.json({ error: result.message }, { status: 409 });
    return NextResponse.json({ ok: true, message: result.message });
  }

  if (!ACTIONS.has(action as DomainControlAction)) {
    return NextResponse.json({ error: 'Unknown domain action.' }, { status: 400 });
  }

  const serviceId = String(body.serviceId || '').trim();
  if (!serviceId) return NextResponse.json({ error: 'serviceId is required.' }, { status: 400 });

  const nameservers = Array.isArray(body.nameservers)
    ? body.nameservers.map((item: unknown) => String(item || '').trim()).filter(Boolean)
    : String(body.nameservers || '')
        .split(/[\s,]+/)
        .map((item) => item.trim())
        .filter(Boolean);

  const result = await runDomainControl({
    serviceId,
    action: action as DomainControlAction,
    nameservers,
    actor: 'customer',
    userId: auth.userId,
  });
  if (!result.ok) return NextResponse.json({ error: result.message }, { status: 409 });
  return NextResponse.json({ ok: true, message: result.message, registrar: result.registrar || null });
}
