import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { resilientFetch } from '@/lib/http/resilientFetch';

/** Drop-in createClient for server code: no session state, retried idempotent reads. */
export const createClient = ((url, key, options) =>
  createSupabaseClient(url, key, {
    ...options,
    auth: { persistSession: false, autoRefreshToken: false, ...options?.auth },
    global: { fetch: resilientFetch, ...options?.global },
  })) as typeof createSupabaseClient;
