export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import { err, ok } from '@/lib/core/api-response';
import { pgFindOneByColumn } from '@/lib/db/pgFallback';
import { createServerClient } from '@/lib/supabase/server';

type CouponRow = {
  code?: string;
  discount_type?: string;
  discount_value?: number;
  max_uses?: number | null;
  current_uses?: number | null;
  valid_until?: string | null;
  is_active?: boolean | null;
};

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { code?: string } | null;
  const code = String(body?.code || '')
    .trim()
    .toUpperCase();
  if (!code) return err('BAD_REQUEST', 'Enter a coupon code.', { status: 400 });

  try {
    let row: CouponRow | null = null;
    try {
      const supabase = createServerClient();
      const { data } = await supabase
        .from('hosting_coupons')
        .select('code, discount_type, discount_value, max_uses, current_uses, valid_until, is_active')
        .eq('code', code)
        .eq('is_active', true)
        .maybeSingle();
      if (data) row = data as CouponRow;
    } catch {
      row = null;
    }
    if (!row) {
      const fallback = (await pgFindOneByColumn('hosting_coupons', 'code', code).catch(() => null)) as CouponRow | null;
      if (fallback?.is_active) row = fallback;
    }
    if (!row) return err('NOT_FOUND', 'Invalid or expired coupon code.', { status: 404 });
    const now = new Date().toISOString();
    if (row.valid_until && String(row.valid_until) < now) {
      return err('BAD_REQUEST', 'This coupon has expired.', { status: 400 });
    }
    if (row.max_uses && Number(row.current_uses || 0) >= Number(row.max_uses)) {
      return err('BAD_REQUEST', 'This coupon has reached its usage limit.', { status: 400 });
    }
    return ok({
      code: row.code,
      discount_type: row.discount_type,
      discount_value: row.discount_value,
    });
  } catch {
    return err('UNAVAILABLE', 'Coupon could not be checked. Try again shortly.', { status: 503 });
  }
}
