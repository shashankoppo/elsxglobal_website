import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/supabase/auth-helpers';
import { consumeRateLimit, clientIpFromHeaders } from '@/lib/http/rateLimit';
import { loadPriceBook, serverQuote } from '@/lib/domains/pricingStore';
import { purchaseBlockReason, type DomainOperationKind } from '@/lib/domains/pricing';
import { pgFindOneByColumn } from '@/lib/db/pgFallback';
import { loadRegistrarSettings, registrarReadiness, registrarSummary } from '@/lib/domains/registrarDesk';
import { callerMayBillOwner } from '@/lib/portal/serviceAccess';

export const dynamic = 'force-dynamic';

const KINDS = new Set<DomainOperationKind>(['register', 'renew', 'transfer']);

export async function GET(req: Request) {
  const limited = consumeRateLimit(`domain-pricing:${clientIpFromHeaders(req.headers)}`, { limit: 60, windowMs: 60_000 });
  if (!limited.ok) return NextResponse.json({ error: 'Too many requests. Try again shortly.' }, { status: 429 });

  const params = new URL(req.url).searchParams;
  const auth = await requireAuth().catch(() => null);
  let userId = auth?.ok ? auth.userId : null;
  let expires: string | null = null;

  const renewalId = params.get('renewal');
  if (renewalId && auth?.ok && /^[0-9a-f-]{36}$/i.test(renewalId)) {
    const service = await pgFindOneByColumn('hosting_services', 'id', renewalId).catch(() => null);
    const owner = service?.user_id ? String(service.user_id) : '';
    if (service && owner && (owner === auth.userId || (await callerMayBillOwner(auth.supabase, auth.userId, owner)))) {
      userId = owner;
      const fallback = service.renewal_date || service.next_renewal_at;
      expires = registrarSummary(service)?.expires || (fallback ? new Date(fallback).toISOString() : null);
    }
  }

  const ctx = await loadPriceBook(userId);
  const ready = registrarReadiness(await loadRegistrarSettings());
  const registrarLive = ready.live;
  const registrarMessage = registrarLive
    ? null
    : ready.message || 'Domain registration is paused until the registrar connector is live.';
  const planId = params.get('plan');
  const kind = (params.get('kind') || 'register') as DomainOperationKind;
  if (!planId) return NextResponse.json({ book: ctx.book, registrarLive, registrarMessage });
  if (!KINDS.has(kind)) return NextResponse.json({ error: 'Unknown domain operation.' }, { status: 400 });

  const rate = ctx.book.rates.find((row) => row.planId === planId);
  if (!rate) return NextResponse.json({ error: 'Unknown domain extension.' }, { status: 404 });
  const quote = serverQuote(ctx, planId, kind, Number(params.get('years')) || 1, expires);
  const blocked =
    (!registrarLive ? registrarMessage : null) ||
    purchaseBlockReason(ctx.book, rate, kind) ||
    (quote ? null : 'This domain is already registered for the maximum term.');
  return NextResponse.json({ book: ctx.book, quote, blocked, expires, registrarLive, registrarMessage });
}
