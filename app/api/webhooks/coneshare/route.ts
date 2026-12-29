export const dynamic = 'force-dynamic';

/**
 * ConeShare → VaultHost engagement webhook.
 * Configure ConeShare automation to POST view/download events here.
 * Shared secret required: CONESHARE_WEBHOOK_SECRET (timing-safe). Missing secret fails closed.
 */

import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { createClient } from '@/lib/supabase/resilientClient';
import { logDealActivity } from '@/lib/deal-room/activity';

function validSecret(provided: string | null, expected: string): boolean {
  if (!expected) return false;
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  try {
    const expected = String(process.env.CONESHARE_WEBHOOK_SECRET || '').trim();
    if (!expected) {
      return NextResponse.json({ error: 'Webhook not configured' }, { status: 503 });
    }
    const provided =
      req.headers.get('x-coneshare-signature') ||
      req.headers.get('x-webhook-secret') ||
      req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ||
      null;
    if (!validSecret(provided, expected)) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const eventType = String(body.event || body.type || body.event_type || 'view');
    const meta = (body.metadata && typeof body.metadata === 'object'
      ? body.metadata
      : {}) as Record<string, unknown>;
    const roomId = String(body.room_id || body.vaulthost_room_id || meta.room_id || '');
    const bindingId = String(body.binding_id || '');
    const viewerObj =
      body.viewer && typeof body.viewer === 'object'
        ? (body.viewer as Record<string, unknown>)
        : {};
    const viewerEmail = body.viewer_email || body.email || viewerObj.email || null;

    const supabaseUrl =
      process.env.SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      'http://api-gw:8000';
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY;
    if (!supabaseUrl || !key) {
      return NextResponse.json({ error: 'Server config error' }, { status: 500 });
    }
    const admin = createClient(supabaseUrl, key, { auth: { persistSession: false } });

    await admin.from('oss_share_events').insert({
      binding_id: bindingId || null,
      room_id: roomId || null,
      provider: 'coneshare',
      event_type: eventType,
      viewer_email: viewerEmail ? String(viewerEmail) : null,
      document_id: body.document_id ? String(body.document_id) : null,
      page: body.page != null ? Number(body.page) : null,
      duration_ms: body.duration_ms != null ? Number(body.duration_ms) : null,
      payload: body,
    });

    if (roomId) {
      await logDealActivity(admin, {
        roomId,
        actorEmail: viewerEmail ? String(viewerEmail) : null,
        eventType: `coneshare.${eventType}`,
        message: `ConeShare ${eventType}${viewerEmail ? ` by ${viewerEmail}` : ''}`,
        metadata: { page: body.page, document_id: body.document_id },
      });
    }

    return NextResponse.json({ received: true });
  } catch (e: unknown) {
    console.error('[webhooks/coneshare]', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
