/**
 * User-scoped hosting_services reads with an issued_at fallback.
 * A stale PostgREST schema must not empty the portal or 500 Manage System.
 */

type QueryResult = { data: unknown; error: unknown };

export async function selectCustomerServiceById(
  supabase: { from: (table: string) => any /* PostgREST builder — TODO: generate types */ },
  id: string,
  select: string,
  fallback: string,
): Promise<QueryResult> {
  const primary = await supabase.from('hosting_services').select(select).eq('id', id).maybeSingle();
  if (!primary.error) return primary;
  return supabase.from('hosting_services').select(fallback).eq('id', id).maybeSingle();
}
