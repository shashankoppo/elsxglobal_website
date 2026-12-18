export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient, createServiceClient } from '@/lib/supabase/server';
import {
  getDealRoom,
  userCanAccessRoom,
  updateDealRoomStatus,
  listParticipants,
  listDocuments,
  listDealActivity,
  inviteParticipant,
  acceptInvite,
  addDocument,
} from '@/lib/deal-room';
import { bindDealRoomToOss, listRoomBindings } from '@/lib/opensource';
import type { DealRoomStatus, DocKind, ParticipantRole } from '@/lib/deal-room';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // W1.3: user-scoped read path (access check + RLS)
    const room = await getDealRoom(supabase, id);
    if (!room) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const ok = await userCanAccessRoom(supabase, room, auth.user.id, auth.user.email);
    if (!ok) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const [participants, documents, activity, ossBindings] = await Promise.all([
      listParticipants(supabase, room.id),
      listDocuments(supabase, room.id),
      listDealActivity(supabase, room.id),
      listRoomBindings(supabase, room.id),
    ]);

    return NextResponse.json({
      data: { room, participants, documents, activity, ossBindings },
      error: null,
    });
  } catch {
    return NextResponse.json({ error: 'Unable to load deal room' }, { status: 500 });
  }
}

export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user?.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    status?: DealRoomStatus;
    email?: string;
    role?: ParticipantRole;
    title?: string;
    doc_kind?: DocKind;
    document_body?: string;
    external_url?: string;
    accept_nda?: boolean;
  };

  try {
    const admin = createServiceClient();
    const room = await getDealRoom(admin, id);
    if (!room) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const action = String(body.action || '');

    if (action === 'accept_invite') {
      const part = await acceptInvite(admin, {
        roomId: room.id,
        userId: auth.user.id,
        email: auth.user.email,
        acceptNda: body.accept_nda !== false,
      });
      return NextResponse.json({ data: { participant: part }, error: null });
    }

    const ok = await userCanAccessRoom(admin, room, auth.user.id, auth.user.email);
    const isOwner = room.owner_user_id === auth.user.id;
    if (!ok && !isOwner) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (action === 'set_status') {
      if (!isOwner) return NextResponse.json({ error: 'Owner only' }, { status: 403 });
      const status = body.status;
      if (!status) return NextResponse.json({ error: 'status required' }, { status: 400 });
      const updated = await updateDealRoomStatus(admin, room.id, status, auth.user.id);
      return NextResponse.json({ data: { room: updated }, error: null });
    }

    if (action === 'invite') {
      if (!isOwner) return NextResponse.json({ error: 'Owner only' }, { status: 403 });
      const part = await inviteParticipant(admin, {
        roomId: room.id,
        email: String(body.email || ''),
        role: body.role || 'viewer',
        invitedBy: auth.user.id,
      });
      return NextResponse.json({ data: { participant: part }, error: null });
    }

    if (action === 'add_document') {
      const doc = await addDocument(admin, {
        roomId: room.id,
        title: String(body.title || ''),
        docKind: body.doc_kind || 'note',
        body: body.document_body,
        externalUrl: body.external_url,
        uploadedBy: auth.user.id,
      });
      return NextResponse.json({ data: { document: doc }, error: null });
    }

    if (action === 'bind_oss') {
      if (!isOwner) return NextResponse.json({ error: 'Owner only' }, { status: 403 });
      const binding = await bindDealRoomToOss(admin, {
        roomId: room.id,
        title: room.title,
        summary: room.summary || undefined,
        actorUserId: auth.user.id,
        provider: String((body as { provider?: string }).provider || 'coneshare'),
        watermark: true,
        ndaGate: room.nda_required,
        downloadAllowed: false,
      });
      return NextResponse.json({ data: { binding }, error: null });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Failed';
    console.error('[deal-room/:id]', msg);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
