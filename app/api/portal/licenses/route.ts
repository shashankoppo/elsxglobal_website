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
      const licenses = await client.query(
        `SELECT id::text AS id, product_id, holder_type, holder_id, tier, status,
                expires_at, grace_until, seats, sku_id, white_label_enabled, hide_platform_brand
           FROM public.module_licenses
          WHERE (holder_type = 'user' AND holder_id = $1)
             OR ($2::text IS NOT NULL AND holder_type = 'reseller' AND holder_id = $2)
          ORDER BY expires_at ASC`,
        [auth.user.id, resellerId || null]
      );
      return licenses.rows || [];
    });
    return ok({ licenses: rows });
  } catch {
    return err('UNAVAILABLE', 'License inventory unavailable', { status: 503 });
  }
}
