export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { partnerHasOpenDesk } from '@/lib/partners/desk-access';
import { programById, type PartnerProgramId } from '@/lib/partners/programs';
import {

  emptyPartnerProfile,
  PARTNER_PROFILE_SELECT,
  validatePartnerProfile,
} from '@/lib/partners/profile';
import { withDeskEvents } from '@/lib/bus/wrapDesk';

function asProgram(value: unknown): PartnerProgramId {
  return programById(String(value || 'infra'))?.id || 'infra';
}

function missingTable(message: string | undefined): boolean {
  return /partner_program_profiles|schema cache|does not exist/i.test(message || '');
}

async function deskGet(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const program = asProgram(new URL(request.url).searchParams.get('program'));
  const { data, error: loadErr } = await supabase
    .from('partner_program_profiles')
    .select(PARTNER_PROFILE_SELECT)
    .eq('user_id', auth.user.id)
    .eq('program', program)
    .maybeSingle();
  if (loadErr && missingTable(loadErr.message)) {
    return NextResponse.json({ error: 'Partner profile desk is not migrated yet' }, { status: 503 });
  }
  if (loadErr) {
    return NextResponse.json({ error: 'Unable to load partner profile' }, { status: 503 });
  }
  return NextResponse.json({
    data: { profile: data || emptyPartnerProfile(auth.user.id, program) },
    error: null,
  });
}

async function deskPut(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const program = asProgram(body.program);
  if (!(await partnerHasOpenDesk(supabase, auth.user.id, program))) {
    return NextResponse.json(
      { error: 'Staff must approve this program before the profile desk opens' },
      { status: 403 }
    );
  }
  const parsed = validatePartnerProfile(program, body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const { data: openApp } = await supabase
    .from('partner_applications')
    .select('id')
    .eq('program', program)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const row = {
    user_id: auth.user.id,
    application_id: openApp?.id || parsed.value.application_id || null,
    program,
    regions: parsed.value.regions,
    capacity_summary: parsed.value.capacity_summary,
    facilities_note: parsed.value.facilities_note,
    noc_contact: parsed.value.noc_contact,
    named_leads: parsed.value.named_leads,
    security_contact: parsed.value.security_contact,
    delivery_scope: parsed.value.delivery_scope,
    escalation_email: parsed.value.escalation_email,
    timezone: parsed.value.timezone,
    updated_at: new Date().toISOString(),
  };

  const { data, error: saveErr } = await supabase
    .from('partner_program_profiles')
    .upsert(row, { onConflict: 'user_id,program' })
    .select(PARTNER_PROFILE_SELECT)
    .maybeSingle();
  if (saveErr && missingTable(saveErr.message)) {
    return NextResponse.json({ error: 'Partner profile desk is not migrated yet' }, { status: 503 });
  }
  if (saveErr || !data) {
    return NextResponse.json({ error: 'Unable to save partner profile' }, { status: 503 });
  }
  return NextResponse.json({ data: { profile: data }, error: null });
}

const handlers = withDeskEvents('portal.catalog', { GET: deskGet, PUT: deskPut });
export const GET = handlers.GET;
export const PUT = handlers.PUT;
