export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import {
  getCollaborationSettings,
  publicCollaborationSettings,
  upsertCollaborationSettings,
} from '@/lib/partners/collaborationSettings';
import { partnerHasOpenDesk } from '@/lib/partners/desk-access';
import { programById, type PartnerProgramId } from '@/lib/partners/programs';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


/**
 * Signed-in partner collaboration settings use getUser() and the user-scoped
 * client. Queries always filter user_id to the caller; RLS keeps rows on
 * that account. Reseller brand mirror is limited to the owner's row.
 */
function asProgram(value: unknown): PartnerProgramId {
  return programById(String(value || 'reseller'))?.id || 'reseller';
}

async function deskGet(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const program = asProgram(new URL(request.url).searchParams.get('program'));
  if (!(await partnerHasOpenDesk(supabase, auth.user.id, program))) {
    return NextResponse.json(
      { error: 'Staff must approve this program before collaboration settings open' },
      { status: 403 }
    );
  }
  try {
    const settings = publicCollaborationSettings(
      await getCollaborationSettings(supabase, auth.user.id, program),
    );
    return NextResponse.json({ data: { settings }, error: null });
  } catch {
    return NextResponse.json({ error: 'Unable to load settings' }, { status: 500 });
  }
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
      { error: 'Staff must approve this program before collaboration settings open' },
      { status: 403 }
    );
  }
  try {
    const settings = publicCollaborationSettings(
      await upsertCollaborationSettings(supabase, auth.user.id, {
        program,
        display_name: body.display_name != null ? String(body.display_name) : undefined,
        support_email: body.support_email != null ? String(body.support_email) : undefined,
        escalation_email:
          body.escalation_email != null ? String(body.escalation_email) : undefined,
        timezone: body.timezone != null ? String(body.timezone) : undefined,
        preferred_locale:
          body.preferred_locale != null ? String(body.preferred_locale) : undefined,
        notify_orders: body.notify_orders != null ? Boolean(body.notify_orders) : undefined,
        notify_payouts: body.notify_payouts != null ? Boolean(body.notify_payouts) : undefined,
        notify_deal_rooms:
          body.notify_deal_rooms != null ? Boolean(body.notify_deal_rooms) : undefined,
        allow_customer_invites:
          body.allow_customer_invites != null
            ? Boolean(body.allow_customer_invites)
            : undefined,
        allow_api_keys: body.allow_api_keys != null ? Boolean(body.allow_api_keys) : undefined,
        brand_logo_url: body.brand_logo_url != null ? String(body.brand_logo_url) : undefined,
        brand_primary_color:
          body.brand_primary_color != null ? String(body.brand_primary_color) : undefined,
        brand_tagline: body.brand_tagline != null ? String(body.brand_tagline) : undefined,
        brand_website_url:
          body.brand_website_url != null ? String(body.brand_website_url) : undefined,
        notes: body.notes != null ? String(body.notes) : undefined,
      }),
    );
    return NextResponse.json({ data: { settings }, error: null });
  } catch {
    return NextResponse.json({ error: 'Unable to save settings' }, { status: 500 });
  }
}

const handlers = withDeskEvents('portal.catalog', { GET: deskGet, PUT: deskPut });
export const GET = handlers.GET;
export const PUT = handlers.PUT;
