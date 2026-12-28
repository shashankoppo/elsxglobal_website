/**
 * Partner collaboration notify flags become real mail when orders, payouts,
 * or deal-room activity happen. Settings stay on partner_collaboration_settings.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { getCollaborationSettings } from '@/lib/partners/collaborationSettings';
import type { PartnerProgramId } from '@/lib/partners/programs';

export async function notifyPartnerIfEnabled(
  admin: SupabaseClient,
  opts: {
    userId: string;
    program?: PartnerProgramId;
    kind: 'orders' | 'payouts' | 'deal_rooms';
    subject: string;
    message: string;
  }
): Promise<void> {
  const userId = String(opts.userId || '').trim();
  if (!userId) return;
  try {
    const settings = await getCollaborationSettings(admin, userId, opts.program || 'reseller');
    const enabled =
      opts.kind === 'orders'
        ? settings.notify_orders
        : opts.kind === 'payouts'
          ? settings.notify_payouts
          : settings.notify_deal_rooms;
    if (!enabled) return;
    let to = String(settings.support_email || settings.escalation_email || '').trim().toLowerCase();
    if (!to.includes('@')) {
      const { data } = await admin.auth.admin.getUserById(userId);
      to = String(data?.user?.email || '').trim().toLowerCase();
    }
    if (!to.includes('@')) return;
    const { emitStaffNotice } = await import('@/lib/mail');
    await emitStaffNotice({ to, subject: opts.subject, message: opts.message });
  } catch {
    /* mail is best-effort; the originating write already persisted */
  }
}

export async function notifyResellerById(
  admin: SupabaseClient,
  resellerId: string,
  kind: 'orders' | 'payouts',
  subject: string,
  message: string
): Promise<void> {
  const { data } = await admin.from('resellers').select('user_id').eq('id', resellerId).maybeSingle();
  if (!data?.user_id) return;
  await notifyPartnerIfEnabled(admin, {
    userId: String(data.user_id),
    program: 'reseller',
    kind,
    subject,
    message,
  });
}
