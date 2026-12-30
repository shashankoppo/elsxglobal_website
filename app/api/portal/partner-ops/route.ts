export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { loadPartnerDeskAccess } from '@/lib/partners/desk-access';
import {

  partnerMaySetOpsStatus,
  partnerOpsDeskOpen,
  validatePartnerOpsCreate,
} from '@/lib/partners/ops';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

/**
 * Signed-in partner operations desk. Auth is getUser() only.
 * Rows stay on the caller's user_id. No service-role client.
 */

function missingTable(message: string | undefined): boolean {
  return /partner_ops_items|schema cache|does not exist/i.test(message || '');
}

async function deskGet() {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const [access, itemsRes] = await Promise.all([
      loadPartnerDeskAccess(supabase, auth.user.id),
      supabase
        .from('partner_ops_items')
        .select('id, application_id, program, kind, title, body, region, status, staff_note, created_at, updated_at')
        .eq('user_id', auth.user.id)
        .order('created_at', { ascending: false }),
    ]);

    if (itemsRes.error && missingTable(itemsRes.error.message)) {
      return NextResponse.json({ error: 'Partner operations desk is not migrated yet' }, { status: 503 });
    }
    if (itemsRes.error) {
      return NextResponse.json({ error: 'Unable to load work items' }, { status: 503 });
    }

    return NextResponse.json({
      data: {
        desks: access.applications,
        items: itemsRes.data || [],
        resellerStatus: access.resellerStatus,
        openPrograms: access.openPrograms,
      },
      error: null,
    });
  } catch {
    return NextResponse.json({ error: 'Unable to load partner desk' }, { status: 503 });
  }
}

async function deskPost(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const parsed = validatePartnerOpsCreate({
    program: String(body.program || ''),
    kind: String(body.kind || ''),
    title: String(body.title || ''),
    body: String(body.body || ''),
    region: body.region != null ? String(body.region) : undefined,
  });
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const [{ data: applications }, { data: reseller }] = await Promise.all([
      supabase
        .from('partner_applications')
        .select('id, program, status')
        .eq('program', parsed.value.program)
        .order('created_at', { ascending: false }),
      supabase.from('resellers').select('status').eq('user_id', auth.user.id).maybeSingle(),
    ]);

    const resellerStatus = (reseller as { status?: string } | null)?.status || null;
    const openApp = (applications || []).find((row) =>
      partnerOpsDeskOpen({
        program: String(row.program || ''),
        status: String(row.status || ''),
        resellerStatus,
      })
    );
    if (!openApp) {
      return NextResponse.json(
        { error: 'Staff must approve this program before the operations desk opens' },
        { status: 403 }
      );
    }

    const { data, error: insertErr } = await supabase
      .from('partner_ops_items')
      .insert({
        user_id: auth.user.id,
        application_id: openApp.id,
        program: parsed.value.program,
        kind: parsed.value.kind,
        title: parsed.value.title,
        body: parsed.value.body,
        region: parsed.value.region,
        status: 'open',
      })
      .select('id, application_id, program, kind, title, body, region, status, staff_note, created_at, updated_at')
      .maybeSingle();

    if (insertErr && missingTable(insertErr.message)) {
      return NextResponse.json({ error: 'Partner operations desk is not migrated yet' }, { status: 503 });
    }
    if (insertErr || !data) {
      return NextResponse.json({ error: 'Unable to open the work item' }, { status: 503 });
    }
    return NextResponse.json({ data: { item: data }, error: null });
  } catch {
    return NextResponse.json({ error: 'Unable to open the work item' }, { status: 503 });
  }
}

async function deskPatch(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const id = String(body.id || '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Valid work-item id is required' }, { status: 400 });
  }

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.title != null) {
    const title = String(body.title).trim();
    if (title.length < 4 || title.length > 120) {
      return NextResponse.json({ error: 'Title must be 4–120 characters' }, { status: 400 });
    }
    patch.title = title;
  }
  if (body.body != null) {
    const details = String(body.body).trim();
    if (details.length < 12 || details.length > 4000) {
      return NextResponse.json({ error: 'Details must be 12–4000 characters' }, { status: 400 });
    }
    patch.body = details;
  }
  if (body.region != null) {
    const region = String(body.region).trim();
    if (region.length > 80) {
      return NextResponse.json({ error: 'Region is too long' }, { status: 400 });
    }
    patch.region = region || null;
  }
  if (body.status != null) {
    const status = String(body.status);
    if (!partnerMaySetOpsStatus(status)) {
      return NextResponse.json({ error: 'Partners can mark items open, waiting, or closed' }, { status: 400 });
    }
    patch.status = status;
  }
  if (Object.keys(patch).length <= 1) {
    return NextResponse.json({ error: 'No updatable fields provided' }, { status: 400 });
  }

  const { data, error: updErr } = await supabase
    .from('partner_ops_items')
    .update(patch)
    .eq('id', id)
    .eq('user_id', auth.user.id)
    .select('id, application_id, program, kind, title, body, region, status, staff_note, created_at, updated_at')
    .maybeSingle();

  if (updErr && missingTable(updErr.message)) {
    return NextResponse.json({ error: 'Partner operations desk is not migrated yet' }, { status: 503 });
  }
  if (updErr || !data) {
    return NextResponse.json({ error: 'Unable to update the work item' }, { status: 503 });
  }
  return NextResponse.json({ data: { item: data }, error: null });
}

async function deskDelete(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(request.url);
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const id = String(body.id || url.searchParams.get('id') || '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Valid work-item id is required' }, { status: 400 });
  }

  const { error: delErr } = await supabase
    .from('partner_ops_items')
    .delete()
    .eq('id', id)
    .eq('user_id', auth.user.id);

  if (delErr && missingTable(delErr.message)) {
    return NextResponse.json({ error: 'Partner operations desk is not migrated yet' }, { status: 503 });
  }
  if (delErr) {
    return NextResponse.json({ error: 'Unable to delete the work item' }, { status: 503 });
  }
  return NextResponse.json({ data: { deleted: true, id }, error: null });
}

const handlers = withDeskEvents('portal.catalog', { GET: deskGet, POST: deskPost, PATCH: deskPatch, DELETE: deskDelete });
export const GET = handlers.GET;
export const POST = handlers.POST;
export const PATCH = handlers.PATCH;
export const DELETE = handlers.DELETE;
