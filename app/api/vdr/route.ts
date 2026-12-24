import { NextRequest } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';
import { DomainError, problemFromDomainError } from '@/lib/modules/errors';
import { addVdrDocument, createVdrRoom, listVdrRooms, mintVdrShareLink } from '@/lib/modules/vdr';

export const dynamic = 'force-dynamic';

async function requireUser() {
  const supabase = createUserScopedClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { error: err('UNAUTHORIZED', 'Sign in required', { status: 401 }) };
  return { supabase, user: data.user };
}

export async function GET() {
  const ctx = await requireUser();
  if ('error' in ctx && ctx.error) return ctx.error;
  const rooms = await listVdrRooms(ctx.supabase, ctx.user.id);
  return ok({ rooms, product: 'vdr', first_party: true });
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireUser();
    if ('error' in ctx && ctx.error) return ctx.error;
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'create_room');
    if (action === 'create_room') {
      const room = await createVdrRoom(ctx.supabase, {
        ownerUserId: ctx.user.id,
        title: String(body.title || ''),
        ndaRequired: body.nda_required !== false,
        watermark: body.watermark !== false,
      });
      return ok({ room });
    }
    if (action === 'add_document') {
      const document = await addVdrDocument(ctx.supabase, {
        roomId: String(body.room_id || ''),
        ownerUserId: ctx.user.id,
        title: String(body.title || ''),
        storageKey: body.storage_key ? String(body.storage_key) : undefined,
      });
      return ok({ document });
    }
    if (action === 'share') {
      const link = await mintVdrShareLink(ctx.supabase, {
        roomId: String(body.room_id || ''),
        ownerUserId: ctx.user.id,
        expiresHours: Number(body.expires_hours || 72),
      });
      return ok({ share: link });
    }
    return err('VALIDATION', 'Unknown VDR action', { status: 400 });
  } catch (e) {
    if (e instanceof DomainError) {
      const p = problemFromDomainError(e);
      return err(p.code.toUpperCase(), p.detail, { status: e.status });
    }
    return err('INTERNAL', 'VDR request failed', { status: 500 });
  }
}
