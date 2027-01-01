export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient, createServiceClient } from '@/lib/supabase/server';
import {
  getDealRoom,
  userCanAccessRoom,
  getViewerMembership,
  updateDealRoomStatus,
  listParticipants,
  listDocuments,
  listDealActivity,
  inviteParticipant,
  acceptInvite,
  addDocument,
} from '@/lib/modules/deal-room';
import { bindDealRoomToOss, listRoomBindings } from '@/lib/opensource';
import type { DealRoomStatus, DocKind, ParticipantRole } from '@/lib/modules/deal-room';
import { DEAL_ROOM_GATE_ERROR, dealRoomOwnerMayAct } from '@/lib/partners/deal-room-access';
import { publishedSiteOrigin } from '@/lib/platform/publicSite';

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
    const viewer = await getViewerMembership(supabase, room.id, auth.user.id, auth.user.email);
    const pending = room.owner_user_id !== auth.user.id && viewer?.invite_status === 'pending';
    const ndaBlocked =
      room.owner_user_id !== auth.user.id &&
      Boolean(room.nda_required) &&
      !viewer?.nda_accepted_at;
    const hideBodies = pending || ndaBlocked;

    const aclClient = hideBodies ? supabase : (await import('@/lib/supabase/service-role')).getServiceRoleClient();
    const [participants, documents, activity, ossBindings] = await Promise.all([
      pending ? Promise.resolve(viewer ? [viewer] : []) : listParticipants(supabase, room.id),
      hideBodies
        ? Promise.resolve([])
        : listDocuments(aclClient, room.id, auth.user.email, {
            isOwner: room.owner_user_id === auth.user.id,
            isStaff: viewer?.role === 'staff',
          }),
      hideBodies ? Promise.resolve([]) : listDealActivity(supabase, room.id),
      hideBodies ? Promise.resolve([]) : listRoomBindings(supabase, room.id),
    ]);

    return NextResponse.json({
      data: {
        room,
        participants,
        documents,
        activity,
        ossBindings,
        viewer: {
          role: room.owner_user_id === auth.user.id ? 'owner' : viewer?.role || 'viewer',
          invite_status: room.owner_user_id === auth.user.id ? 'accepted' : viewer?.invite_status || 'accepted',
          nda_accepted_at: viewer?.nda_accepted_at || null,
          nda_required: Boolean(room.nda_required),
          documents_blocked: hideBodies,
        },
      },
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
    file_name?: string;
    content_type?: string;
    content_base64?: string;
    accept_nda?: boolean;
    invite_token?: string;
  };

  try {
    const admin = createServiceClient();
    const room = await getDealRoom(admin, id);
    if (!room) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const action = String(body.action || '');
    if (room.owner_user_id === auth.user.id && !(await dealRoomOwnerMayAct(supabase, auth.user))) {
      return NextResponse.json({ error: DEAL_ROOM_GATE_ERROR }, { status: 403 });
    }

    if (action === 'accept_invite') {
      if (room.nda_required && body.accept_nda !== true) {
        return NextResponse.json({ error: 'NDA acceptance is required' }, { status: 400 });
      }
      const part = await acceptInvite(admin, {
        roomId: room.id,
        userId: auth.user.id,
        email: auth.user.email,
        acceptNda: body.accept_nda === true || !room.nda_required,
        inviteToken: body.invite_token ? String(body.invite_token) : undefined,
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
      const { invite_token, invite_token_hash, ...safe } = part as Record<string, unknown>;
      const { emitMailEvent } = await import('@/lib/mail');
      const site = publishedSiteOrigin();
      const token = String(invite_token || '');
      await emitMailEvent('deal_room_invite', {
        to: String(part.email || body.email || ''),
        subject: `Invite: ${room.title}`,
        message: `You were invited to the deal room “${room.title}”. Sign in with this email and open the invite link. The token is shown once to the owner and is not stored in the mail log.`,
        href: `${site}/portal/deal-room/${room.id}/?invite=${encodeURIComponent(token)}`,
      }).catch(() => null);
      const { notifyPartnerIfEnabled } = await import('@/lib/partners/notifyPartner');
      void notifyPartnerIfEnabled(admin, {
        userId: auth.user.id,
        kind: 'deal_rooms',
        subject: `Deal room invite sent: ${room.title}`,
        message: `You invited ${String(part.email || body.email || 'a participant')} to ${room.title}.`,
      });
      return NextResponse.json({
        data: { participant: safe, invite_token: token || null },
        error: null,
      });
    }

    if (action === 'add_document') {
      const membership = await getViewerMembership(admin, room.id, auth.user.id, auth.user.email);
      if (!isOwner && membership?.invite_status !== 'accepted') {
        return NextResponse.json({ error: 'Accept the invite before adding documents' }, { status: 403 });
      }
      if (!isOwner && room.nda_required && !membership?.nda_accepted_at) {
        return NextResponse.json({ error: 'NDA acceptance is required' }, { status: 403 });
      }
      let storagePath: string | undefined;
      if (body.content_base64) {
        const bytes = Buffer.from(String(body.content_base64), 'base64');
        if (!bytes.length || bytes.length > 5 * 1024 * 1024) {
          return NextResponse.json({ error: 'File must be between 1 byte and 5 MB' }, { status: 400 });
        }
        const objectKey = `${room.id}/${Date.now()}-${String(body.file_name || body.title || 'document')
          .replace(/[^a-zA-Z0-9._-]+/g, '_')
          .slice(0, 80)}`;
        const { putStoredObject } = await import('@/lib/storage/objectStore');
        const stored = await putStoredObject({
          supabase: admin as never,
          tenantId: room.owner_user_id,
          bucketName: 'deal-room-docs',
          objectKey,
          body: bytes,
          contentType: String(body.content_type || 'application/octet-stream'),
        });
        if (!stored.ok) return NextResponse.json({ error: stored.message }, { status: 503 });
        storagePath = objectKey;
      }
      const doc = await addDocument(admin, {
        roomId: room.id,
        title: String(body.title || body.file_name || ''),
        docKind: body.doc_kind || (storagePath ? 'other' : 'note'),
        body: body.document_body,
        externalUrl: body.external_url,
        storagePath,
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
    console.error('[deal-room/:id]', e instanceof Error ? e.message : 'Failed');
    return NextResponse.json({ error: 'Unable to update deal room' }, { status: 400 });
  }
}
