/**
 * Customer-facing panel and database errors must not include internal hosts,
 * secrets, or raw Postgres text.
 */
export function publicPanelError(raw: unknown, fallback: string): string {
  const text = raw instanceof Error ? raw.message : String(raw ?? '');
  if (
    /service_role|api-gw|supabase-db|postgres|sqlstate|relation ["']|column ["']|password|secret|https?:\/\/|localhost|127\.0\.0\.1/i.test(
      text
    )
  ) {
    return fallback;
  }
  const cleaned = text.replace(/\s+/g, ' ').trim().slice(0, 180);
  return cleaned || fallback;
}
