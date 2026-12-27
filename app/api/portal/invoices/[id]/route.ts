import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import {
  CUSTOMER_INVOICE_SELECT,
  CUSTOMER_ORDER_SELECT,
  customerSafeInvoice,
  customerSafeOrder,
} from '@/lib/portal/customerPurchases';
import { listBillingOwnerIds } from '@/lib/portal/serviceAccess';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const invoiceId = String(params.id || '').trim();
  if (!invoiceId) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });

  const ownerIds = await listBillingOwnerIds(session, data.user.id);
  const { data: invoice } = await session
    .from('hosting_invoices')
    .select(CUSTOMER_INVOICE_SELECT)
    .eq('id', invoiceId)
    .in('user_id', ownerIds)
    .maybeSingle();

  let row = invoice;
  if (!row) {
    const { data: orgInvoice } = await session
      .from('hosting_invoices')
      .select(CUSTOMER_INVOICE_SELECT)
      .eq('id', invoiceId)
      .maybeSingle();
    row = orgInvoice;
  }
  if (!row) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });

  let order = null;
  if (row.order_id) {
    const { data: orderRow } = await session
      .from('hosting_orders')
      .select(`${CUSTOMER_ORDER_SELECT}, notes`)
      .eq('id', row.order_id)
      .maybeSingle();
    order = customerSafeOrder(orderRow as Record<string, unknown> | null);
  }

  return NextResponse.json({
    invoice: {
      ...customerSafeInvoice(row as Record<string, unknown>),
      hosting_orders: order,
    },
  });
}
