import { NextResponse } from 'next/server';
import { programById } from '@/lib/partners/programs';
import { validatePartnerTax } from '@/lib/partners/taxIdentity';
import { PUBLIC_APPLY_INVALID, PUBLIC_APPLY_UNAVAILABLE } from '@/lib/modules/partner-apply/public-errors';
import { createServiceClient, createUserScopedClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: PUBLIC_APPLY_INVALID }, { status: 400 });
  }

  const program = programById(String(body.program || ''));
  if (!program) {
    return NextResponse.json({ error: PUBLIC_APPLY_INVALID }, { status: 400 });
  }

  const company = String(body.company_name || '').trim();
  const email = String(body.contact_email || '').trim().toLowerCase();
  const contactName = String(body.contact_name || '').trim();
  if (company.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: PUBLIC_APPLY_INVALID }, { status: 400 });
  }

  const tax = validatePartnerTax({
    jurisdiction: String(body.jurisdiction || 'IN'),
    taxId: String(body.tax_id || ''),
  });
  if (!tax.ok) return NextResponse.json({ error: PUBLIC_APPLY_INVALID }, { status: 400 });

  let userId: string | null = null;
  try {
    const session = createUserScopedClient();
    const { data, error } = await session.auth.getUser();
    if (!error && data.user) {
      userId = data.user.id;
      const sessionEmail = String(data.user.email || '')
        .trim()
        .toLowerCase();
      if (sessionEmail && sessionEmail !== email) {
        return NextResponse.json({ error: PUBLIC_APPLY_INVALID }, { status: 400 });
      }
    }
  } catch {
    userId = null;
  }

  const row = {
    program: program.id,
    company_name: company,
    contact_name: contactName || null,
    contact_email: email,
    jurisdiction: tax.jurisdiction,
    tax_id: tax.taxId,
    website: String(body.website || '').trim().slice(0, 300) || null,
    regions: String(body.regions || '').trim().slice(0, 300) || null,
    capacity_summary: String(body.capacity_summary || '').trim().slice(0, 2000) || null,
    message: String(body.message || '').trim().slice(0, 4000) || null,
    status: 'pending',
    user_id: userId,
  };

  try {
    const admin = createServiceClient();
    const { data, error } = await admin.from('partner_applications').insert(row).select('id').maybeSingle();
    if (error) {
      return NextResponse.json({ error: PUBLIC_APPLY_UNAVAILABLE }, { status: 503 });
    }
    return NextResponse.json({ ok: true, id: data?.id, program: program.name });
  } catch {
    return NextResponse.json({ error: PUBLIC_APPLY_UNAVAILABLE }, { status: 503 });
  }
}
