export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient, createServiceClient } from '@/lib/supabase/server';
import { createDealRoom, listDealRoomsForUser } from '@/lib/deal-room';
import type { DealRoomKind } from '@/lib/deal-room';

export async function GET() {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const admin = createServiceClient();
    const rooms = await listDealRoomsForUser(admin, auth.user.id, auth.user.email);
    return NextResponse.json({ data: { rooms }, error: null });
  } catch {
    return NextResponse.json({ error: 'Unable to list deal rooms' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user?.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    title?: string;
    summary?: string;
    kind?: DealRoomKind;
    amount_paise?: number;
    partner_application_id?: string;
    quote_id?: string;
    reseller_id?: string;
    invite_emails?: string[];
    seed_claims?: boolean;
  };

  if (!body.title?.trim()) {
    return NextResponse.json({ error: 'title required' }, { status: 400 });
  }

  try {
    const admin = createServiceClient();
    const room = await createDealRoom(admin, {
      title: body.title,
      summary: body.summary,
      kind: body.kind || 'general',
      ownerUserId: auth.user.id,
      ownerEmail: auth.user.email,
      partnerApplicationId: body.partner_application_id || null,
      quoteId: body.quote_id || null,
      resellerId: body.reseller_id || null,
      amountPaise: body.amount_paise != null ? Number(body.amount_paise) : null,
      inviteEmails: (body.invite_emails || [])
        .map((e) => String(e).trim())
        .filter(Boolean)
        .map((email) => ({ email, role: 'viewer' as const })),
    });

    if (body.seed_claims || body.kind === 'investor') {
      const { seedClaimsPack } = await import('@/lib/deal-room');
      await seedClaimsPack(admin, room.id, auth.user.id);
    }

    return NextResponse.json({ data: { room }, error: null });
  } catch (e: unknown) {
    console.error('[deal-room]', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'Unable to create deal room' }, { status: 500 });
  }
}
