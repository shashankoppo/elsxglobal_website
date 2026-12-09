import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';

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

  const { data: notes, error: queryError } = await session
    .from('credit_notes')
    .select('id, order_id, invoice_id, amount, reason, refund_reference, created_at')
    .eq('user_id', data.user.id)
    .order('created_at', { ascending: false });

  if (queryError) {
    console.error('[portal/credit-notes]', queryError.message);
    return NextResponse.json({ error: 'Credit notes could not be loaded.' }, { status: 503 });
  }

  return NextResponse.json({ creditNotes: notes || [] });
}
