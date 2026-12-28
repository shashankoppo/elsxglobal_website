export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { listUserRetainerLedgers } from '@/lib/billing/retainerHours';

/**
 * Customer retainer hour ledgers use getUser() and the user-scoped client.
 * listUserRetainerLedgers always filters user_id to the signed-in caller;
 * RLS on retainer_hour_ledgers keeps rows on that account.
 */
export async function GET() {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const { listAccessibleOwnerIds } = await import('@/lib/portal/serviceAccess');
    const ownerIds = await listAccessibleOwnerIds(supabase, auth.user.id);
    const ledgers = await listUserRetainerLedgers(supabase, auth.user.id, ownerIds);
    const ledgerIds = ledgers.map((l) => String(l.id)).filter(Boolean);
    let entries: Array<Record<string, unknown>> = [];
    if (ledgerIds.length) {
      const listed = await supabase
        .from('retainer_hour_entries')
        .select('id, ledger_id, hours, note, created_at')
        .in('ledger_id', ledgerIds)
        .order('created_at', { ascending: false })
        .limit(80);
      if (!listed.error) entries = (listed.data || []) as Array<Record<string, unknown>>;
    }
    return NextResponse.json({
      data: ledgers.map((l) => ({
        id: l.id,
        plan_id: l.plan_id,
        period_start: l.period_start,
        period_end: l.period_end,
        hours_included: l.hours_included,
        hours_used: l.hours_used,
        status: l.status,
        service_id: l.service_id,
        remaining: Math.max(0, Number(l.hours_included) - Number(l.hours_used)),
        entries: entries.filter((row) => String(row.ledger_id) === String(l.id)),
      })),
      error: null,
    });
  } catch {
    return NextResponse.json({ error: 'Unable to load retainer hours' }, { status: 500 });
  }
}
