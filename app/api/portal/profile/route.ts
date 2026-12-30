import { requireAuth } from '@/lib/supabase/auth-helpers';
import { err, ok } from '@/lib/core/api-response';
import { withPgClient } from '@/lib/db/pgFallback';
import { normalizeGstin, validateGstin } from '@/lib/billing/gstin';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


export const dynamic = 'force-dynamic';

const COLUMNS = 'display_name, phone, country, company, gstin';

type ProfileFields = { display_name: string; phone: string; country: string; company: string; gstin: string };

function field(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
}

async function deskGet() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { data, error } = await auth.supabase
    .from('user_profiles')
    .select(COLUMNS)
    .eq('user_id', auth.userId)
    .maybeSingle();
  if (!error) return ok({ profile: data || null });
  try {
    const profile = await withPgClient(async (client) => {
      const res = await client.query(`SELECT ${COLUMNS} FROM public.user_profiles WHERE user_id::text = $1 LIMIT 1`, [auth.userId]);
      return res.rows[0] || null;
    });
    return ok({ profile });
  } catch {
    return err('UNAVAILABLE', 'Profile details could not be loaded.', { status: 503 });
  }
}

async function deskPut(request: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') return err('BAD_REQUEST', 'Profile details are required.', { status: 400 });

  const profile: ProfileFields = {
    display_name: field(body.display_name, 120),
    phone: field(body.phone, 32),
    country: field(body.country, 80),
    company: field(body.company, 160),
    gstin: normalizeGstin(field(body.gstin, 15)),
  };
  if (profile.gstin) {
    const gstinCheck = validateGstin(profile.gstin);
    if (!gstinCheck.ok) {
      return err('BAD_REQUEST', 'Enter a valid 15-character GSTIN, or leave it blank.', { status: 400 });
    }
    profile.gstin = gstinCheck.gstin;
  }
  if (profile.phone && !/^\+?[0-9 ()\-.]{6,32}$/.test(profile.phone)) {
    return err('BAD_REQUEST', 'Enter a phone number using digits, spaces, or a leading +.', { status: 400 });
  }

  const { error } = await auth.supabase
    .from('user_profiles')
    .upsert({ user_id: auth.userId, ...profile, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) {
    try {
      await withPgClient((client) =>
        client.query(
          `INSERT INTO public.user_profiles (user_id, display_name, phone, country, company, gstin, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, now())
           ON CONFLICT (user_id) DO UPDATE SET display_name = EXCLUDED.display_name, phone = EXCLUDED.phone,
             country = EXCLUDED.country, company = EXCLUDED.company, gstin = EXCLUDED.gstin, updated_at = now()`,
          [auth.userId, profile.display_name, profile.phone, profile.country, profile.company, profile.gstin],
        ),
      );
    } catch {
      return err('UNAVAILABLE', 'Profile details could not be saved. Try again shortly.', { status: 503 });
    }
  }

  const meta = await auth.supabase.auth.updateUser({ data: profile });
  if (meta.error) {
    return err('PARTIAL', 'Profile details were saved, but the account record did not refresh. Try again.', { status: 502 });
  }
  return ok({ profile });
}

const handlers = withDeskEvents('desk.profile', { GET: deskGet, PUT: deskPut });
export const GET = handlers.GET;
export const PUT = handlers.PUT;
