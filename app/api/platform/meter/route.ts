export const dynamic = 'force-dynamic';

/**
 * POST /api/platform/meter
 * Internal / admin metering writer (A-03). Auth: session staff or x-admin-secret (middleware).
 * Writes usage_records via orchestration usageMeter — never invents fleet telemetry.
 */

import { createClient } from '@/lib/supabase/resilientClient';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { ok, err } from '@/lib/core/api-response';
import {
  isStaffAdminFromAppMetadata,
} from '@/lib/billing/adminPrivilege';
import {
  recordUsage,
  recordWorkerInvocations,
  recordStorageGbHours,
  recordTunnelHours,
  type MeterProductType,
  type MeterSupabase,
  type MeterUnit,
} from '@/lib/orchestration/usageMeter';
import crypto from 'crypto';

function timingSafeSecret(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function authorizeMeter(request: Request): Promise<
  | { ok: true; supabaseAdmin: MeterSupabase }
  | { ok: false; response: Response }
> {
  const supabaseUrl =
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    'http://api-gw:8000';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !serviceKey || !anonKey) {
    return { ok: false, response: err('CONFIG', 'Server configuration error', { status: 500 }) };
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  }) as unknown as MeterSupabase;

  if (timingSafeSecret(request.headers.get('x-admin-secret'), process.env.ADMIN_SECRET)) {
    return { ok: true, supabaseAdmin };
  }

  const cookieStore = cookies();
  const supabase = createServerClient(supabaseUrl, anonKey, {
    cookieOptions: { name: 'elsxglobal-auth-token' },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
    },
  });

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { ok: false, response: err('UNAUTHORIZED', 'Authentication required', { status: 401 }) };
  }
  if (!isStaffAdminFromAppMetadata(data.user)) {
    return { ok: false, response: err('FORBIDDEN', 'Staff admin required', { status: 403 }) };
  }
  return { ok: true, supabaseAdmin };
}

export async function POST(request: Request) {
  const auth = await authorizeMeter(request);
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return err('BAD_REQUEST', 'Invalid JSON body', { status: 400 });
  }

  const productType = String(body.productType || body.product_type || '') as MeterProductType;
  const userId = String(body.userId || body.user_id || '');
  const quantity = Number(body.quantity ?? 0);
  const unit = String(body.unit || 'units') as MeterUnit;
  const unitPricePaise = body.unitPricePaise ?? body.unit_price_paise;
  const serviceId = (body.serviceId || body.service_id || null) as string | null;

  if (!userId || !productType) {
    return err('BAD_REQUEST', 'userId and productType are required', { status: 400 });
  }

  // Convenience shortcuts for the three P0 product verticals
  if (productType === 'workers' && body.shortcut !== false) {
    const result = await recordWorkerInvocations(auth.supabaseAdmin, {
      userId,
      requestCount: quantity,
      serviceId,
      unitPricePaise:
        unitPricePaise !== undefined ? Math.round(Number(unitPricePaise)) : undefined,
    });
    if (!result.success) {
      return err('METER_WRITE_FAILED', result.error || 'Meter write failed', { status: 400 });
    }
    return ok({ record: result.record, skipped: result.skipped }, { status: result.skipped ? 200 : 201 });
  }

  if (productType === 'storage' && body.shortcut !== false) {
    const result = await recordStorageGbHours(auth.supabaseAdmin, {
      userId,
      gbHours: quantity,
      serviceId,
      unitPricePaise:
        unitPricePaise !== undefined ? Math.round(Number(unitPricePaise)) : undefined,
    });
    if (!result.success) {
      return err('METER_WRITE_FAILED', result.error || 'Meter write failed', { status: 400 });
    }
    return ok({ record: result.record, skipped: result.skipped }, { status: result.skipped ? 200 : 201 });
  }

  if (productType === 'tunnels' && body.shortcut !== false) {
    const result = await recordTunnelHours(auth.supabaseAdmin, {
      userId,
      hours: quantity,
      serviceId,
      unitPricePaise:
        unitPricePaise !== undefined ? Math.round(Number(unitPricePaise)) : undefined,
    });
    if (!result.success) {
      return err('METER_WRITE_FAILED', result.error || 'Meter write failed', { status: 400 });
    }
    return ok({ record: result.record, skipped: result.skipped }, { status: result.skipped ? 200 : 201 });
  }

  if (unitPricePaise === undefined) {
    return err('BAD_REQUEST', 'unitPricePaise required for generic meter writes', { status: 400 });
  }

  const result = await recordUsage(auth.supabaseAdmin, {
    userId,
    productType,
    quantity,
    unit,
    unitPricePaise: Math.round(Number(unitPricePaise)),
    serviceId,
  });

  if (!result.success) {
    return err('METER_WRITE_FAILED', result.error || 'Meter write failed', { status: 400 });
  }
  return ok({ record: result.record, skipped: result.skipped }, { status: result.skipped ? 200 : 201 });
}
