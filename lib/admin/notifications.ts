/**
 * Staff notification collector. Events are derived from live tables, then
 * upserted per admin user. This is not a static bell.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { computeSlaClock } from '@/lib/support/sla';

export type AdminNotificationDraft = {
  event_key: string;
  category: 'billing' | 'security' | 'system' | 'ops';
  type: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  href: string;
};

type AdminClient = Pick<SupabaseClient, 'from' | 'auth'>;

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export async function collectAdminNotificationDrafts(admin: AdminClient): Promise<AdminNotificationDraft[]> {
  const tasks: Promise<AdminNotificationDraft[]>[] = [];

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: failedOrders } = await admin
      .from('hosting_orders')
      .select('id, user_email, plan_name, status, updated_at')
      .eq('status', 'payment_failed')
      .order('updated_at', { ascending: false })
      .limit(20);
    for (const row of failedOrders || []) {
      drafts.push({
        event_key: `billing.payment_failed.${row.id}`,
        category: 'billing',
        type: 'payment_failed',
        title: 'Payment failed',
        message: `${text(row.user_email) || 'Customer'} · ${text(row.plan_name) || 'order'} needs collection.`,
        severity: 'critical',
        href: `/admin/orders/?q=${encodeURIComponent(String(row.id))}`,
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: pastDue } = await admin
      .from('hosting_subscriptions')
      .select('id, user_id, plan_name, status, auto_renew, current_period_end')
      .in('status', ['past_due', 'paused'])
      .limit(20);
    for (const row of pastDue || []) {
      drafts.push({
        event_key: `billing.subscription.${row.status}.${row.id}`,
        category: 'billing',
        type: 'subscription_state',
        title: row.status === 'past_due' ? 'Subscription past due' : 'Subscription paused',
        message: `${text(row.plan_name) || 'Subscription'} · auto-renew ${row.auto_renew === false ? 'off' : 'on'}`,
        severity: row.status === 'past_due' ? 'critical' : 'warning',
        href: '/admin/billing/',
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: unpaid } = await admin
      .from('hosting_invoices')
      .select('id, invoice_number, status, due_date, payment_method')
      .in('status', ['pending', 'unpaid', 'overdue'])
      .order('due_date', { ascending: true })
      .limit(20);
    const now = Date.now();
    for (const row of unpaid || []) {
      const due = row.due_date ? new Date(String(row.due_date)).getTime() : NaN;
      const overdue = Number.isFinite(due) && due < now;
      drafts.push({
        event_key: `billing.invoice.${overdue ? 'dunning' : 'open'}.${row.id}`,
        category: 'billing',
        type: overdue ? 'dunning' : 'invoice_open',
        title: overdue ? 'Invoice overdue — dunning' : 'Unpaid invoice',
        message: `${text(row.invoice_number) || row.id} · ${text(row.payment_method) || 'awaiting collection'}`,
        severity: overdue ? 'critical' : 'warning',
        href: '/admin/invoices/',
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: walletFails } = await admin
      .from('hosting_invoices')
      .select('id, invoice_number, payment_method, status')
      .eq('payment_method', 'wallet_auto')
      .in('status', ['pending', 'unpaid', 'overdue'])
      .limit(10);
    for (const row of walletFails || []) {
      drafts.push({
        event_key: `billing.autopay.${row.id}`,
        category: 'billing',
        type: 'autopay_issue',
        title: 'Wallet auto-pay did not clear',
        message: `${text(row.invoice_number) || row.id} is still unpaid after a wallet collection attempt.`,
        severity: 'warning',
        href: '/admin/billing/',
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: logins } = await admin
      .from('staff_login_events')
      .select('id, email, success, created_at')
      .eq('success', false)
      .order('created_at', { ascending: false })
      .limit(15);
    for (const row of logins || []) {
      drafts.push({
        event_key: `security.login_failed.${row.id}`,
        category: 'security',
        type: 'login_failed',
        title: 'Failed staff login',
        message: `${text(row.email) || 'unknown'} failed to sign in.`,
        severity: 'warning',
        href: '/admin/activity/',
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: privilege } = await admin
      .from('admin_activity_log')
      .select('id, type, description, created_at')
      .in('type', ['admin_role_assign', 'admin_role_revoke', 'pam_issue', 'pam_revoke', 'user_identity_correct'])
      .order('created_at', { ascending: false })
      .limit(15);
    for (const row of privilege || []) {
      drafts.push({
        event_key: `security.privilege.${row.id}`,
        category: 'security',
        type: text(row.type) || 'privilege',
        title: 'Privilege change',
        message: text(row.description) || 'A staff privilege changed.',
        severity: 'warning',
        href: '/admin/staff/',
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: services } = await admin
      .from('hosting_services')
      .select('id, plan_name, hostname, status')
      .in('status', ['failed', 'error', 'provision_failed'])
      .limit(15);
    for (const row of services || []) {
      drafts.push({
        event_key: `system.provision.${row.id}`,
        category: 'system',
        type: 'provisioning_error',
        title: 'Provisioning error',
        message: `${text(row.plan_name) || 'Service'} ${text(row.hostname)} is ${text(row.status)}.`,
        severity: 'critical',
        href: `/admin/services/?q=${encodeURIComponent(String(row.id))}`,
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: nodes } = await admin
      .from('infrastructure_nodes')
      .select('id, name, status')
      .in('status', ['offline', 'error', 'unreachable'])
      .limit(10);
    for (const row of nodes || []) {
      drafts.push({
        event_key: `system.node.${row.id}`,
        category: 'system',
        type: 'node_offline',
        title: 'Infrastructure node issue',
        message: `${text(row.name) || row.id} is ${text(row.status)}.`,
        severity: 'critical',
        href: '/admin/settings-nodes/',
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const settings = await admin.from('payment_settings').select('razorpay_enabled, razorpay_key_id').eq('id', 1).maybeSingle();
    const row = settings.data as { razorpay_enabled?: boolean; razorpay_key_id?: string } | null;
    if (row && row.razorpay_enabled && !text(row.razorpay_key_id)) {
      drafts.push({
        event_key: 'system.payments.razorpay_missing_key',
        category: 'system',
        type: 'integration_failure',
        title: 'Razorpay key missing',
        message: 'Payments are enabled but the public key is empty.',
        severity: 'critical',
        href: '/admin/settings-payment/',
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: tickets } = await admin
      .from('support_tickets')
      .select('id, subject, priority, status, created_at, first_response_at, resolved_at')
      .in('status', ['open', 'pending', 'in_progress'])
      .limit(40);
    for (const row of tickets || []) {
      const sla = computeSlaClock({
        priority: text(row.priority),
        created_at: text(row.created_at),
        first_response_at: row.first_response_at ? String(row.first_response_at) : null,
        resolved_at: row.resolved_at ? String(row.resolved_at) : null,
      });
      if (!sla.firstResponseBreached) continue;
      drafts.push({
        event_key: `ops.sla.${row.id}`,
        category: 'ops',
        type: 'sla_breach',
        title: 'Ticket SLA breach',
        message: `${text(row.subject) || row.id} is past first-response time.`,
        severity: 'critical',
        href: `/admin/tickets/?q=${encodeURIComponent(String(row.subject || row.id))}`,
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: licenses } = await admin
      .from('module_licenses')
      .select('id, product_id, holder_type, holder_id, status, seats, expires_at')
      .eq('status', 'active')
      .limit(30);
    const analyticsHolders = (licenses || [])
      .filter((row) => row.product_id === 'analytics' && row.holder_type === 'user' && row.holder_id)
      .map((row) => String(row.holder_id));
    const siteCounts = new Map<string, number>();
    if (analyticsHolders.length) {
      const { data: sites } = await admin.from('analytics_sites').select('user_id').in('user_id', analyticsHolders).limit(2000);
      for (const site of sites || []) {
        const key = String(site.user_id);
        siteCounts.set(key, (siteCounts.get(key) || 0) + 1);
      }
    }
    for (const row of licenses || []) {
      const seats = Number(row.seats || 0);
      const used = row.product_id === 'analytics' ? siteCounts.get(String(row.holder_id)) || 0 : 0;
      if (seats > 0 && used >= seats) {
        drafts.push({
          event_key: `ops.seats.${row.id}`,
          category: 'ops',
          type: 'seat_limit',
          title: 'License seat limit reached',
          message: `${text(row.product_id) || 'Module'} is using ${used}/${seats} seats.`,
          severity: 'warning',
          href: '/admin/licenses/',
        });
      }
      if (row.expires_at) {
        const exp = new Date(String(row.expires_at)).getTime();
        if (Number.isFinite(exp) && exp - Date.now() < 7 * 86_400_000) {
          drafts.push({
            event_key: `ops.license_expiry.${row.id}`,
            category: 'ops',
            type: 'license_expiry',
            title: 'License expiring',
            message: `${text(row.product_id) || 'Module'} expires ${String(row.expires_at).slice(0, 10)}.`,
            severity: 'warning',
            href: '/admin/licenses/',
          });
        }
      }
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: quotes } = await admin
      .from('sales_quotes')
      .select('id, quote_number, status, customer_email, valid_until')
      .in('status', ['draft', 'sent'])
      .limit(20);
    const now = Date.now();
    for (const row of quotes || []) {
      const until = row.valid_until ? new Date(String(row.valid_until)).getTime() : NaN;
      const expired = Number.isFinite(until) && until < now;
      if (!expired && row.status !== 'sent') continue;
      drafts.push({
        event_key: `billing.quote.${expired ? 'expired' : 'open'}.${row.id}`,
        category: 'billing',
        type: expired ? 'quote_expired' : 'quote_open',
        title: expired ? 'Quote expired' : 'Quote awaiting customer',
        message: `${text(row.quote_number) || row.id} · ${text(row.customer_email) || 'no customer email'}`,
        severity: expired ? 'warning' : 'info',
        href: `/admin/quotes/?q=${encodeURIComponent(String(row.quote_number || row.id))}`,
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: allocations } = await admin
      .from('resource_allocations')
      .select('id, recipient_user_id, resource_kind, remaining, status')
      .in('status', ['exhausted', 'expired'])
      .limit(15);
    for (const row of allocations || []) {
      drafts.push({
        event_key: `ops.allocation.${row.status}.${row.id}`,
        category: 'ops',
        type: 'allocation_exhausted',
        title: row.status === 'expired' ? 'Allocation expired' : 'Allocation exhausted',
        message: `${text(row.resource_kind) || 'resource'} for ${String(row.recipient_user_id || '').slice(0, 8)} is ${text(row.status)}.`,
        severity: 'warning',
        href: '/admin/allocations/',
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: proofs } = await admin
      .from('hosting_orders')
      .select('id, user_email, plan_name, status, payment_proof_url, updated_at')
      .eq('status', 'pending_verification')
      .order('updated_at', { ascending: false })
      .limit(20);
    for (const row of proofs || []) {
      if (!String(row.payment_proof_url || '').trim()) continue;
      drafts.push({
        event_key: `billing.proof.${row.id}`,
        category: 'billing',
        type: 'payment_proof',
        title: 'Payment proof waiting',
        message: `${text(row.user_email) || 'Customer'} · ${text(row.plan_name) || 'order'} needs verification.`,
        severity: 'warning',
        href: `/admin/orders/?q=${encodeURIComponent(String(row.id))}`,
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: waiting } = await admin
      .from('hosting_orders')
      .select('id, user_email, plan_name, status, payment_status, updated_at')
      .in('status', ['provisioning', 'paid'])
      .order('updated_at', { ascending: false })
      .limit(20);
    for (const row of waiting || []) {
      drafts.push({
        event_key: `billing.paid_waiting.${row.id}`,
        category: 'billing',
        type: 'paid_waiting',
        title: 'Paid order waiting on setup',
        message: `${text(row.user_email) || 'Customer'} · ${text(row.plan_name) || 'order'} is ${text(row.status)}.`,
        severity: 'warning',
        href: `/admin/orders/?q=${encodeURIComponent(String(row.id))}`,
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: pendingSetup } = await admin
      .from('hosting_services')
      .select('id, plan_name, hostname, status, setup_status')
      .in('status', ['pending_provisioning', 'provisioning'])
      .limit(20);
    for (const row of pendingSetup || []) {
      drafts.push({
        event_key: `ops.credentials.${row.id}`,
        category: 'ops',
        type: 'pending_credentials',
        title: 'Service waiting on credentials',
        message: `${text(row.plan_name) || 'Service'} ${text(row.hostname)} is ${text(row.setup_status) || text(row.status)}.`,
        severity: 'warning',
        href: `/admin/services/?q=${encodeURIComponent(String(row.id))}`,
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: freshTickets } = await admin
      .from('support_tickets')
      .select('id, subject, status, created_at, first_response_at')
      .in('status', ['open', 'pending'])
      .order('created_at', { ascending: false })
      .limit(20);
    for (const row of freshTickets || []) {
      if (row.first_response_at) continue;
      drafts.push({
        event_key: `ops.ticket_new.${row.id}`,
        category: 'ops',
        type: 'ticket_new',
        title: 'New support ticket',
        message: `${text(row.subject) || row.id} is waiting for a first reply.`,
        severity: 'warning',
        href: `/admin/tickets/?q=${encodeURIComponent(String(row.subject || row.id))}`,
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: queued } = await admin
      .from('mail_outbox')
      .select('id, recipient, subject, status, created_at')
      .in('status', ['queued', 'failed'])
      .order('created_at', { ascending: false })
      .limit(15);
    for (const row of queued || []) {
      drafts.push({
        event_key: `system.outbox.${row.id}`,
        category: 'system',
        type: 'mail_queued',
        title: row.status === 'failed' ? 'Mail outbox failed' : 'Mail waiting in outbox',
        message: `${text(row.recipient) || 'unknown'} · ${text(row.subject) || 'transactional mail'}`,
        severity: row.status === 'failed' ? 'warning' : 'info',
        href: '/admin/emails/',
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  tasks.push((async () => {
  const drafts: AdminNotificationDraft[] = [];
  try {
    const { data: mailFails } = await admin
      .from('email_log')
      .select('id, recipient, subject, status, created_at')
      .in('status', ['failed', 'error'])
      .order('created_at', { ascending: false })
      .limit(15);
    for (const row of mailFails || []) {
      drafts.push({
        event_key: `system.mail.${row.id}`,
        category: 'system',
        type: 'mail_failed',
        title: 'Mail delivery failed',
        message: `${text(row.recipient) || 'unknown'} · ${text(row.subject) || 'transactional mail'}`,
        severity: 'warning',
        href: '/admin/emails/',
      });
    }
  } catch {
    /* optional source */
  }
  return drafts;
  })());

  return (await Promise.all(tasks)).flat();
}

async function staffUserIds(admin: AdminClient): Promise<string[]> {
  const ids = new Set<string>();
  try {
    const { data } = await admin.from('admin_users').select('user_id, is_active');
    for (const row of data || []) {
      if (row.is_active === false) continue;
      if (row.user_id) ids.add(String(row.user_id));
    }
  } catch {
    /* optional */
  }
  return [...ids];
}

export async function syncAdminNotifications(admin: AdminClient, currentUserId: string): Promise<AdminNotificationDraft[]> {
  const [drafts, staff] = await Promise.all([collectAdminNotificationDrafts(admin), staffUserIds(admin)]);
  if (!staff.includes(currentUserId)) staff.push(currentUserId);
  if (!drafts.length || !staff.length) return drafts;

  const rows = staff.flatMap((userId) =>
    drafts.map((draft) => ({
      user_id: userId,
      event_key: draft.event_key,
      category: draft.category,
      type: draft.type,
      title: draft.title,
      message: draft.message,
      severity: draft.severity,
      href: draft.href,
    }))
  );

  try {
    await admin.from('admin_notifications').upsert(rows, { onConflict: 'user_id,event_key', ignoreDuplicates: true });
  } catch {
    /* table may not exist until migration runs */
  }
  return drafts;
}

const SYNC_INTERVAL_MS = 60_000;
const syncState = new Map<string, { at: number; run: Promise<AdminNotificationDraft[]> }>();

/** Collects live events at most once a minute per admin; concurrent callers share the run. */
export function syncAdminNotificationsThrottled(
  admin: AdminClient,
  currentUserId: string,
  afterSync: (drafts: AdminNotificationDraft[]) => Promise<void>,
): Promise<AdminNotificationDraft[]> {
  const prev = syncState.get(currentUserId);
  if (prev && Date.now() - prev.at < SYNC_INTERVAL_MS) return prev.run;
  const run = syncAdminNotifications(admin, currentUserId)
    .then(async (drafts) => {
      await afterSync(drafts).catch(() => undefined);
      return drafts;
    })
    .catch(() => [] as AdminNotificationDraft[]);
  syncState.set(currentUserId, { at: Date.now(), run });
  return run;
}
