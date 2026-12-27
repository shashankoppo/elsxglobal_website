export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { getDealRoom, userCanAccessRoom, getViewerMembership } from '@/lib/modules/deal-room';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const documentId = new URL(req.url).searchParams.get('document_id') || '';
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const room = await getDealRoom(supabase, id);
  if (!room) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const ok = await userCanAccessRoom(supabase, room, auth.user.id, auth.user.email);
  if (!ok) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const viewer = await getViewerMembership(supabase, room.id, auth.user.id, auth.user.email);
  const ndaBlocked =
    room.owner_user_id !== auth.user.id && Boolean(room.nda_required) && !viewer?.nda_accepted_at;
  if (ndaBlocked) return NextResponse.json({ error: 'NDA acceptance is required' }, { status: 403 });

  const { data: document } = await supabase
    .from('deal_room_documents')
    .select('id, title, storage_path, room_id, visibility')
    .eq('id', documentId)
    .eq('room_id', room.id)
    .maybeSingle();
  if (!document?.storage_path) return NextResponse.json({ error: 'File not found' }, { status: 404 });
  const isOwner = room.owner_user_id === auth.user.id;
  const isStaff = viewer?.role === 'staff';
  if (String(document.visibility || '') === 'staff_only' && !isOwner && !isStaff) {
    return NextResponse.json({ error: 'File not found' }, { status: 404 });
  }
  const { listDocuments } = await import('@/lib/modules/deal-room');
  const visible = await listDocuments(supabase, room.id, auth.user.email, { isOwner, isStaff });
  if (!visible.some((row: { id?: string }) => String(row.id) === documentId)) {
    return NextResponse.json({ error: 'File not found' }, { status: 404 });
  }

  const { getStoredObject } = await import('@/lib/storage/objectStore');
  const stored = await getStoredObject({
    supabase: supabase as never,
    tenantId: room.owner_user_id,
    bucketName: 'deal-room-docs',
    objectKey: String(document.storage_path),
  });
  if (!stored.ok) return NextResponse.json({ error: stored.message }, { status: 503 });
  return new Response(new Uint8Array(stored.body), {
    headers: {
      'Content-Type': stored.contentType || 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${String(document.title || 'document').replace(/"/g, '')}"`,
    },
  });
}
