/**
 * Append-only audit hash chain for VDR and deal-room events.
 * Hosting staff can see that a room exists; contents stay on participant APIs.
 */

import crypto from 'crypto';

export function hashAuditEvent(prevHash: string, payload: Record<string, unknown>): string {
  const canonical = JSON.stringify(payload, Object.keys(payload).sort());
  return crypto.createHash('sha256').update(`${prevHash}|${canonical}`).digest('hex');
}

export async function appendModuleAuditEvent(opts: {
  productId: string;
  roomId: string;
  eventType: string;
  payload?: Record<string, unknown>;
}): Promise<{ eventHash: string } | null> {
  try {
    const { withPgClient } = await import('@/lib/db/pgFallback');
    return await withPgClient(async (client) => {
      const prev = await client.query(
        `SELECT event_hash FROM public.module_audit_chain
          WHERE product_id = $1 AND room_id = $2
          ORDER BY created_at DESC
          LIMIT 1`,
        [opts.productId, opts.roomId]
      );
      const prevHash = String(prev.rows?.[0]?.event_hash || '');
      const body = {
        product_id: opts.productId,
        room_id: opts.roomId,
        event_type: opts.eventType,
        ...(opts.payload || {}),
        at: new Date().toISOString(),
      };
      const eventHash = hashAuditEvent(prevHash, body);
      await client.query(
        `INSERT INTO public.module_audit_chain
           (product_id, room_id, event_type, payload, prev_hash, event_hash)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6)`,
        [opts.productId, opts.roomId, opts.eventType, JSON.stringify(body), prevHash, eventHash]
      );
      return { eventHash };
    });
  } catch {
    return null;
  }
}
