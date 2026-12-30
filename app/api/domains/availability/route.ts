import { NextResponse } from 'next/server';
import { consumeRateLimit, clientIpFromHeaders } from '@/lib/http/rateLimit';
import { assertDomainCheckout, loadRegistrarSettings, registrarReadiness } from '@/lib/domains/registrarDesk';
import { getPlan } from '@/lib/platform/plan-registry';
import { isRegistrableDomain, nameSiloFromSettings, normalizeDomainName } from '@/lib/domains/namesilo';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const limited = consumeRateLimit(`domain-availability:${clientIpFromHeaders(req.headers)}`, {
    limit: 20,
    windowMs: 60_000,
  });
  if (!limited.ok) {
    return NextResponse.json({ error: 'Too many availability checks. Try again shortly.' }, { status: 429 });
  }

  const url = new URL(req.url);
  const domain = normalizeDomainName(url.searchParams.get('domain') || '');
  const planId = String(url.searchParams.get('planId') || '').trim();
  const settings = await loadRegistrarSettings();
  const ready = registrarReadiness(settings);

  if (!domain || !isRegistrableDomain(domain)) {
    return NextResponse.json({ live: ready.live, error: 'Enter a valid domain name.' }, { status: 400 });
  }

  if (!ready.live) {
    return NextResponse.json({
      live: false,
      domain,
      available: false,
      message: ready.message || 'Domain registration is not live yet. Contact support to register this name.',
    });
  }

  if (planId) {
    const plan = getPlan(planId);
    if (!plan || plan.category !== 'domains') {
      return NextResponse.json({ error: 'Unknown domain plan.' }, { status: 400 });
    }
    const gate = await assertDomainCheckout({ planId, domain });
    if (!gate.ok) {
      return NextResponse.json({ live: true, domain, available: false, error: gate.error }, { status: gate.status });
    }
    return NextResponse.json({ live: true, domain: gate.domain, available: true, premium: false });
  }

  const checked = await nameSiloFromSettings(settings).checkAvailability([domain]);
  const row = checked.data?.[0];
  if (!checked.ok || !row) {
    return NextResponse.json({ live: true, error: 'Domain availability could not be confirmed.' }, { status: 503 });
  }
  return NextResponse.json({
    live: true,
    domain: row.domain,
    available: row.available && !row.premium && !row.invalid,
    premium: row.premium,
    invalid: row.invalid,
  });
}
