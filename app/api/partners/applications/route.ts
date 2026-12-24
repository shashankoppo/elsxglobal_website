import { NextResponse } from 'next/server';
import { presentApplyDeskRow } from '@/lib/modules/partner-apply/states';
import type { PartnerApplicationRecord, PartnerResellerLink } from '@/lib/modules/partner-apply/types';
import { createUserScopedClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const APPLICATION_SELECT =
  'id, program, company_name, contact_name, contact_email, jurisdiction, tax_id, status, user_id, review_note, reseller_id, authorized_at, created_at, updated_at';

/**
 * Signed-in apply desk. Auth is getUser() only. Rows stay on the caller's
 * user_id or unbound contact email via RLS. No service-role client.
 */
export async function GET() {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const [{ data: applications, error: appErr }, { data: reseller }] = await Promise.all([
      supabase.from('partner_applications').select(APPLICATION_SELECT).order('created_at', { ascending: false }),
      supabase
        .from('resellers')
        .select('id, status, jurisdiction, gst_number, tax_id')
        .eq('user_id', auth.user.id)
        .maybeSingle(),
    ]);

    let rowsRaw = (applications || []) as PartnerApplicationRecord[];
    if (appErr && /reseller_id|authorized_at/i.test(appErr.message || '')) {
      const retry = await supabase
        .from('partner_applications')
        .select(
          'id, program, company_name, contact_name, contact_email, jurisdiction, tax_id, status, user_id, review_note, created_at, updated_at'
        )
        .order('created_at', { ascending: false });
      if (retry.error) {
        return NextResponse.json({ error: 'Unable to load applications' }, { status: 503 });
      }
      rowsRaw = (retry.data || []) as PartnerApplicationRecord[];
    } else if (appErr) {
      return NextResponse.json({ error: 'Unable to load applications' }, { status: 503 });
    }

    const link = (reseller as PartnerResellerLink | null) || null;
    const rows = rowsRaw.map((row) => presentApplyDeskRow(row, link));

    return NextResponse.json({
      data: {
        email: String(auth.user.email || ''),
        reseller: link,
        applications: rows,
      },
      error: null,
    });
  } catch {
    return NextResponse.json({ error: 'Unable to load applications' }, { status: 503 });
  }
}
