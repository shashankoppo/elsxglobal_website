import { NextRequest } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';
import { DomainError, problemFromDomainError } from '@/lib/modules/errors';
import { ingestEvents, resolveSiteByWriteKey } from '@/lib/modules/analytics';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


export const dynamic = 'force-dynamic';

async function deskPost(req: NextRequest) {
  try {
    const writeKey =
      req.headers.get('x-vaultanalytics-key')?.trim() ||
      (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
    if (!writeKey) return err('UNAUTHORIZED', 'Write key required', { status: 401 });

    const body = await req.json().catch(() => ({}));
    const events = Array.isArray(body.events)
      ? body.events
      : body.event_name || body.path
        ? [body]
        : [];
    if (!events.length) return err('VALIDATION', 'events array required', { status: 400 });

    const admin = createServiceClient();
    const site = await resolveSiteByWriteKey(admin, writeKey);
    if (!site || !site.is_active) return err('UNAUTHORIZED', 'Invalid or inactive write key', { status: 401 });

    const count = await ingestEvents(admin, site.id, events);
    return ok({ ingested: count, site_id: site.id });
  } catch (e) {
    if (e instanceof DomainError) {
      const p = problemFromDomainError(e);
      return err(p.code.toUpperCase(), p.detail, { status: e.status });
    }
    return err('INTERNAL', 'Ingest failed', { status: 500 });
  }
}

const handlers = withDeskEvents('desk.analytics', { POST: deskPost });
export const POST = handlers.POST;
