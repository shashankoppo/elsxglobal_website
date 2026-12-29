import { createClient } from '@/lib/supabase/resilientClient';
import { type SupabaseClient } from '@supabase/supabase-js';

export function mailAdminClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || key.includes('placeholder')) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
