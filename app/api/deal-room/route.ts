export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { createDealRoom, listDealRoomsForUser } from '@/lib/modules/deal-room';
import type { DealRoomKind } from '@/lib/modules/deal-room';
import { moduleLicenseBlocks } from '@/lib/licensing/gate';

export async function GET() {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    // W1.3: user-scoped listing (RLS + owner/email filters inside helper)
    const rooms = await listDealRoomsForUser(supabase, auth.user.id, auth.user.email);
    const email = String(auth.user.email || '').toLowerCase();
    const { data: memberships } = await supabase
      .from('deal_room_participants')
      .select('room_id, invite_status, role')
      .or(email ? `user_id.eq.${auth.user.id},email.eq.${email}` : `user_id.eq.${auth.user.id}`);
    const membershipMap = new Map(
      (memberships || []).map((row: { room_id: string; invite_status: string; role: string }) => [
        String(row.room_id),
        row,
      ])
    );
    return NextResponse.json({
      data: {
        rooms: rooms.map((room) => ({
          ...room,
          viewer_invite_status:
            room.owner_user_id === auth.user.id
              ? 'accepted'
              : membershipMap.get(room.id)?.invite_status || 'accepted',
          viewer_role:
            room.owner_user_id === auth.user.id ? 'owner' : membershipMap.get(room.id)?.role || 'viewer',
        })),
      },
      error: null,
    });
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

  const { blockUnpaidCloudCreate } = await import('@/lib/billing/entitlement');
  const blocked = await blockUnpaidCloudCreate(auth.user, { category: 'marketplace' });
  if (blocked) return blocked;
  if (await moduleLicenseBlocks({ productId: 'deal_room', holderType: 'user', holderId: auth.user.id })) {
    return NextResponse.json({ error: 'Deal room license is not active' }, { status: 403 });
  }

  try {
    const room = await createDealRoom(supabase, {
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
      const { seedClaimsPack } = await import('@/lib/modules/deal-room');
      await seedClaimsPack(supabase, room.id, auth.user.id);
    }

    const inviteEmails = (body.invite_emails || []).map((e) => String(e).trim().toLowerCase()).filter((e) => e.includes('@'));
    if (inviteEmails.length) {
      const { emitMailEvent } = await import('@/lib/mail');
      const site = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '') || '';
      for (const to of inviteEmails) {
        await emitMailEvent('deal_room_invite', {
          to,
          subject: `Invite: ${room.title}`,
          message: `You were invited to the deal room “${room.title}”. Sign in with this email to accept and open it.`,
          href: `${site}/portal/deal-room/${room.id}/`,
        }).catch(() => null);
      }
    }

    return NextResponse.json({ data: { room }, error: null });
  } catch (e: unknown) {
    console.error('[deal-room]', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'Unable to create deal room' }, { status: 500 });
  }
}
