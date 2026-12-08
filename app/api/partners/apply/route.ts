import { NextResponse } from 'next/server';
import { programById } from '@/lib/partners/programs';
import { validatePartnerTax } from '@/lib/partners/taxIdentity';
import { createServiceClient, createUserScopedClient } from '@/lib/supabase/server';
import { captureServerEvent } from '@/lib/posthog-server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const program = programById(String(body.program || ''));
  if (!program) {
    return NextResponse.json({ error: 'Choose a partner program' }, { status: 400 });
  }

  const company = String(body.company_name || '').trim();
  const email = String(body.contact_email || '').trim().toLowerCase();
  const contactName = String(body.contact_name || '').trim();
  if (company.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Company name and a valid email are required' }, { status: 400 });
  }

  const tax = validatePartnerTax({
    jurisdiction: String(body.jurisdiction || 'IN'),
    taxId: String(body.tax_id || ''),
  });
  if (!tax.ok) return NextResponse.json({ error: tax.error }, { status: 400 });

  let userId: string | null = null;
  try {
    const session = createUserScopedClient();
    const { data } = await session.auth.getUser();
    userId = data.user?.id || null;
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
      return NextResponse.json(
        { error: 'Could not save the application. Retry after the platform redeploys.' },
        { status: 503 }
      );
    }
    await captureServerEvent({
      distinctId: userId,
      event: 'partner_application_submitted',
      properties: { program: program.id, jurisdiction: tax.jurisdiction, application_id: data?.id },
    });
    return NextResponse.json({ ok: true, id: data?.id, program: program.name });
  } catch {
    return NextResponse.json({ error: 'Partner applications are not available yet' }, { status: 503 });
  }
}
