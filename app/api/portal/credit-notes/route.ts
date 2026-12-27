import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { listBillingOwnerIds } from '@/lib/portal/serviceAccess';

export const dynamic = 'force-dynamic';

/**
 * Customer read of credit_notes for the signed-in user.
 * Amount is the integer stored on the row (INR rupees from the refunded order total).
 */
export async function GET() {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const ownerIds = await listBillingOwnerIds(session, data.user.id);
  const { data: notes, error: queryError } = await session
    .from('credit_notes')
    .select('id, order_id, invoice_id, amount, reason, refund_reference, created_at')
    .in('user_id', ownerIds)
    .order('created_at', { ascending: false });

  if (queryError) {
    console.error('[portal/credit-notes]', queryError.message);
    return NextResponse.json({ error: 'Credit notes could not be loaded.' }, { status: 503 });
  }

  return NextResponse.json({ creditNotes: notes || [] });
}
