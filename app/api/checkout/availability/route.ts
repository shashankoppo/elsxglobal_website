import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/resilientClient';
import { createUserScopedClient, createServiceClient } from '@/lib/supabase/server';
import { newCustomerPurchaseBlock } from '@/lib/billing/onboarding';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json({ open: true, signedIn: false });
  }
  let admin: { from: (table: string) => any };
  try {
    admin = createServiceClient();
  } catch {
    const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://api-gw:8000';
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
    admin = createClient(url, key, { auth: { persistSession: false } });
  }
  const message = await newCustomerPurchaseBlock(admin, data.user.id);
  if (message) {
    return NextResponse.json({ open: false, signedIn: true, message });
  }
  return NextResponse.json({ open: true, signedIn: true });
}
