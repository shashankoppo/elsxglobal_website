/**
 * Statutory invoice numbering from public.invoice_series.
 * Falls back to a timestamp suffix only when the series function is unavailable.
 */

type SeriesClient = {
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
  from: (table: string) => any; /* PostgREST builder — TODO: generate types */
};

export type InvoiceSeriesRow = {
  prefix: string;
  fy: string;
  next_seq: number;
};

export async function allocateInvoiceNumber(
  admin: SeriesClient,
  fallbackPrefix = 'INV'
): Promise<string> {
  try {
    const { data, error } = await admin.rpc('next_invoice_number');
    if (!error && typeof data === 'string' && data.trim()) return data.trim();
  } catch {
    /* migration may not be applied yet */
  }
  return `${fallbackPrefix}-${Date.now().toString().slice(-8)}`;
}

export async function readInvoiceSeries(admin: SeriesClient): Promise<InvoiceSeriesRow> {
  const { data } = await admin
    .from('invoice_series')
    .select('prefix, fy, next_seq')
    .eq('id', 'default')
    .maybeSingle();
  return {
    prefix: String(data?.prefix || 'VH'),
    fy: String(data?.fy || '2026-27'),
    next_seq: Number(data?.next_seq || 1),
  };
}

export async function saveInvoiceSeries(
  admin: SeriesClient,
  input: { prefix?: string; nextSeq?: number }
): Promise<InvoiceSeriesRow> {
  const prefix = String(input.prefix || 'VH')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 12) || 'VH';
  const nextSeq = Math.max(1, Math.round(Number(input.nextSeq) || 1));
  const { data, error } = await admin
    .from('invoice_series')
    .upsert(
      {
        id: 'default',
        prefix,
        next_seq: nextSeq,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
    .select('prefix, fy, next_seq')
    .maybeSingle();
  if (error || !data) throw new Error(error?.message || 'Invoice series could not be saved');
  return {
    prefix: String(data.prefix || prefix),
    fy: String(data.fy || '2026-27'),
    next_seq: Number(data.next_seq || nextSeq),
  };
}
