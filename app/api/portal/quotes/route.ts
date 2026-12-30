import { createUserScopedClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';
import { listAccessibleOwnerIds } from '@/lib/portal/serviceAccess';

export const dynamic = 'force-dynamic';

const QUOTE_SELECT =
  'id, quote_number, user_id, status, plan_id, billing_cycle, amount_paise, tax_paise, total_paise, currency, valid_until, notes, checkout_order_id, created_at, updated_at';

export async function GET() {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return err('UNAUTHORIZED', 'Sign in required', { status: 401 });
  }

  try {
    const ownerIds = await listAccessibleOwnerIds(supabase, auth.user.id);
    const { data, error: listErr } = await supabase
      .from('sales_quotes')
      .select(QUOTE_SELECT)
      .in('user_id', ownerIds)
      .in('status', ['sent', 'accepted', 'declined', 'expired', 'converted'])
      .order('created_at', { ascending: false })
      .limit(200);

    if (listErr) {
      return err('QUOTES_LOAD_FAILED', 'Quotes could not be loaded', { status: 500 });
    }

    const quotes = data || [];
    const ids = quotes.map((row) => String(row.id)).filter(Boolean);
    let lines: Array<Record<string, unknown>> = [];
    if (ids.length) {
      const listed = await supabase
        .from('sales_quote_lines')
        .select('id, quote_id, sort_order, description, quantity, unit_paise, amount_paise')
        .in('quote_id', ids)
        .order('sort_order', { ascending: true });
      if (!listed.error) lines = (listed.data || []) as Array<Record<string, unknown>>;
    }

    return ok({
      quotes: quotes.map((quote) => ({
        ...quote,
        lines: lines.filter((line) => String(line.quote_id) === String(quote.id)),
      })),
    });
  } catch {
    return err('QUOTES_LOAD_FAILED', 'Quotes could not be loaded', { status: 500 });
  }
}
