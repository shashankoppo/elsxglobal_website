export const dynamic = 'force-dynamic';

/**
 * GET /api/portal/usage/explorer — Cost Explorer style rollup of usage_records for the signed-in user.
 */

import { NextResponse } from 'next/server';
import { createUserScopedClient, createServiceClient } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(request.url);
  const days = Math.min(Math.max(Number(url.searchParams.get('days') || 30), 1), 90);
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - days);

  try {
    const admin = createServiceClient();
    const { data: rows, error: qErr } = await admin
      .from('usage_records')
      .select('id, product_type, amount_paise, quantity, unit, invoiced, created_at, billing_period_start')
      .eq('user_id', auth.user.id)
      .gte('created_at', since.toISOString())
      .order('created_at', { ascending: false })
      .limit(2000);

    if (qErr) {
      return NextResponse.json({ error: 'Unable to load usage' }, { status: 500 });
    }

    const byProduct: Record<string, { paise: number; quantity: number; rows: number }> = {};
    let totalPaise = 0;
    let uninvoicedPaise = 0;

    for (const r of rows || []) {
      const product = String(r.product_type || 'other');
      const paise = Number(r.amount_paise || 0);
      totalPaise += paise;
      if (!r.invoiced) uninvoicedPaise += paise;
      if (!byProduct[product]) byProduct[product] = { paise: 0, quantity: 0, rows: 0 };
      byProduct[product].paise += paise;
      byProduct[product].quantity += Number(r.quantity || 0);
      byProduct[product].rows += 1;
    }

    const products = Object.entries(byProduct)
      .map(([product_type, v]) => ({
        product_type,
        amount_paise: v.paise,
        amount_inr: Math.round((v.paise / 100) * 100) / 100,
        quantity: v.quantity,
        records: v.rows,
      }))
      .sort((a, b) => b.amount_paise - a.amount_paise);

    return NextResponse.json({
      data: {
        days,
        since: since.toISOString(),
        total_paise: totalPaise,
        total_inr: Math.round((totalPaise / 100) * 100) / 100,
        uninvoiced_paise: uninvoicedPaise,
        uninvoiced_inr: Math.round((uninvoicedPaise / 100) * 100) / 100,
        products,
        record_count: (rows || []).length,
      },
      error: null,
    });
  } catch {
    return NextResponse.json({ error: 'Unable to load usage' }, { status: 500 });
  }
}
