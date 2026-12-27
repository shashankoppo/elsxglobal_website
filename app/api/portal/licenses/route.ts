import { createUserScopedClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';

export const dynamic = 'force-dynamic';

export async function GET() {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return err('UNAUTHORIZED', 'Sign in required', { status: 401 });
  }

  try {
    const { withPgClient } = await import('@/lib/db/pgFallback');
    const rows = await withPgClient(async (client) => {
      const reseller = await client.query(
        `SELECT id::text AS id FROM public.resellers WHERE user_id = $1 LIMIT 1`,
        [auth.user.id]
      );
      const resellerId = reseller.rows?.[0]?.id as string | undefined;
      const seats = await client.query(
        `SELECT entity_id::text AS entity_id
           FROM public.iam_bindings
          WHERE user_id = $1
            AND entity_type = 'customer'
            AND COALESCE(status, 'active') = 'active'`,
        [auth.user.id]
      );
      const holderIds = Array.from(
        new Set([
          auth.user.id,
          ...((seats.rows || []) as Array<{ entity_id?: string }>)
            .map((row) => String(row.entity_id || ''))
            .filter(Boolean),
        ])
      );
      const licenses = await client.query(
        `SELECT id::text AS id, product_id, holder_type, holder_id, tier, status,
                expires_at, grace_until, seats, sku_id, white_label_enabled, hide_platform_brand
           FROM public.module_licenses
          WHERE (holder_type = 'user' AND holder_id::text = ANY($1::text[]))
             OR ($2::text IS NOT NULL AND holder_type = 'reseller' AND holder_id = $2)
          ORDER BY expires_at ASC`,
        [holderIds, resellerId || null]
      );
      return licenses.rows || [];
    });
    return ok({ licenses: rows });
  } catch {
    return err('UNAVAILABLE', 'License inventory unavailable', { status: 503 });
  }
}
