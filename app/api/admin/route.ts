export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { z } from 'zod';
import crypto from 'crypto';
import { fulfillOrder } from '@/lib/billing/orderFulfillment';
import {
  ADMIN_ACTION_PERMISSIONS,
  canPerformAdminAction,
  hasAdminPermission,
  isMasterAdminFromAppMetadata,
  resolveAdminRoleFromAppMetadata,
  type AdminRole,
} from '@/lib/billing/adminPrivilege';
import {
  parseAssignableStaffRole,
  syncStaffAdminRole,
} from '@/lib/billing/adminRoleSync';
import { buildGstExportRows, gstRowsToCsv, summarizeGstRows } from '@/lib/billing/gstExport';
import {
  getOrchestrationPlaneSummary,
  resolveFulfillmentMode,
} from '@/lib/orchestration';
import { runHourlyMeterCollectors } from '@/lib/orchestration/meterCollectors';
import { createRazorpayRefund } from '@/lib/billing/razorpayRefund';
import {
  maskPaymentSettingsForAdmin,
  mergePaymentSettingsForSave,
  resolveRazorpayCredentials,
} from '@/lib/billing/paymentSettings';
import { ProvisioningEngine } from '@/lib/provisioning/ProvisioningEngine';
import { CORE_HOSTING_PLANS } from '@/lib/data/all-plans';
import { CLOUD_PRICING } from '@/lib/data/cloud-pricing';
import { PLAN_MAP } from '@/lib/platform/plan-registry';
import { checkoutReturnOrigin, publishedSiteOrigin } from '@/lib/platform/publicSite';
import { getAnnualPricing } from '@/lib/billing/pricingMath';
import { ok, err } from '@/lib/core/api-response';
import { createUserScopedClient, createServiceClient } from '@/lib/supabase/server';
import {
  ONION_ADMIN_SELECT,
  ONION_ADMIN_SELECT_CORE,
  applyOnionOutboxMailFallback,
  mapAdminOnionRequest,
  planStaffOnionUpdate,
} from '@/lib/onion/fulfillment';
import {
  notifyAfterStaffOnionWrite,
  onionMailStatusPersistPatch,
  onionNoticePersistPatch,
  planOnionCustomerNotice,
  resendOnionCustomerMail,
  resolveOnionNoticeForResend,
  staffOnionNoticeCopy,
  staffOnionResendCopy,
} from '@/lib/onion/notify';
import { isUuid } from '@/lib/onion/inventory';
import {
  isPostgrestUnavailable,
  getPgFallbackAllowedTables,
  pgFindOneByColumn,
  healPostgrestSchema,
  ensurePaymentSettingsTable,
  ensureSiteSettingsTable,
  pgGetSingleRow,
  pgListTable,
  pgUpsertRow,
  pgInsertRow,
  pgUpdateWhere,
  pgDeleteById,
  withPgClient,
  publicDbErrorMessage,
} from '@/lib/db/pgFallback';
import { dispatchSlicedAdminAction } from '@/lib/admin/actions/dispatch';

const OPS_ACTION_PATTERN = /daily-ops|ops-task|ops-incident|record-ops|record-note|notify-customers|set-purchases-open|saved-view|search-audit-log|dashboard-analytics|platform-logs/;

function isMissingRelationError(err: unknown): boolean {
  const msg = String((err as { message?: string })?.message || err || '');
  const code = String((err as { code?: string })?.code || '');
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    /Could not find the table|schema cache|relation .* does not exist|undefined_table/i.test(msg)
  );
}

function isMissingOnionNoticeColumn(err: unknown): boolean {
  const msg = String((err as { message?: string })?.message || err || '');
  return /last_customer_/i.test(msg) || /column .* does not exist/i.test(msg);
}

function isMissingColumnError(err: unknown): boolean {
  const msg = String((err as { message?: string })?.message || err || '');
  const code = String((err as { code?: string })?.code || '');
  return (
    code === 'PGRST204' ||
    code === '42703' ||
    /Could not find the '.*' column|column .* does not exist/i.test(msg)
  );
}

function isDeskReadError(err: unknown): boolean {
  return isPostgrestUnavailable(err) || isMissingRelationError(err) || isMissingColumnError(err);
}

async function pgRowsOrEmpty(table: string, limit: number): Promise<Record<string, unknown>[]> {
  try {
    const rows = ((await pgListTable(table, 'created_at', false)) || []) as Record<string, unknown>[];
    return rows.slice(0, limit);
  } catch {
    return [];
  }
}


async function ensureSettingTable(table: string): Promise<void> {
  if (table === 'payment_settings') {
    const ensured = await ensurePaymentSettingsTable();
    if (!ensured.ok) {
      throw new Error(ensured.detail || 'Failed to ensure payment_settings table');
    }
    return;
  }
  if (table === 'site_settings') {
    const ensured = await ensureSiteSettingsTable();
    if (!ensured.ok) {
      throw new Error(ensured.detail || 'Failed to ensure site_settings table');
    }
    return;
  }
  await healPostgrestSchema();
}

async function resilientSingleSetting(supabaseAdmin: any, table: string) {
  let lastError: any = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const { data, error } = await supabaseAdmin.from(table).select('*').eq('id', 1).maybeSingle();
    if (!error) return data || {};
    lastError = error;
    if (!isPostgrestUnavailable(error) && !isMissingRelationError(error)) return data || {};
    if (attempt < 2) await new Promise((r) => setTimeout(r, 150));
  }
  if (isMissingRelationError(lastError) || isPostgrestUnavailable(lastError)) {
    await ensureSettingTable(table);
  } else {
    healPostgrestSchema().catch(() => {});
  }
  try {
    return (await pgGetSingleRow(table, 1)) || {};
  } catch (pgErr) {
    if (isMissingRelationError(pgErr)) {
      await ensureSettingTable(table);
      return (await pgGetSingleRow(table, 1)) || {};
    }
    throw lastError || pgErr;
  }
}

async function resilientUpsertSetting(supabaseAdmin: any, table: string, settings: Record<string, any>) {
  const row = { id: 1, ...(settings || {}), updated_at: new Date().toISOString() };
  let lastError: any = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const { error } = await supabaseAdmin.from(table).upsert(row, { onConflict: 'id' });
    if (!error) return;
    lastError = error;
    if (!isPostgrestUnavailable(error) && !isMissingRelationError(error)) throw error;
    if (attempt < 2) await new Promise((r) => setTimeout(r, 150));
  }

  if (isMissingRelationError(lastError) || isPostgrestUnavailable(lastError)) {
    await ensureSettingTable(table);
  } else {
    healPostgrestSchema().catch(() => {});
  }

  // Prefer direct PG after ensure; then retry PostgREST once schema reload lands.
  try {
    await pgUpsertRow(table, row, 'id');
    return;
  } catch (pgErr) {
    if (isMissingRelationError(pgErr)) {
      await ensureSettingTable(table);
      await pgUpsertRow(table, row, 'id');
      return;
    }
  }

  const { error: retryError } = await supabaseAdmin.from(table).upsert(row, { onConflict: 'id' });
  if (retryError) throw retryError || lastError;
}

async function resilientList(supabaseAdmin: any, table: string, orderCol = 'created_at', ascending = false, limit?: number) {
  let query = supabaseAdmin.from(table).select('*').order(orderCol, { ascending });
  if (limit) query = query.limit(limit);
  const { data, error, status } = await query;
  if (!error) return data || [];
  if (isPostgrestUnavailable(error) || isPostgrestUnavailable({ status })) {
    if (/PGRST/.test(String(error.code || ''))) healPostgrestSchema().catch(() => {});
    const rows = await pgListTable(table, orderCol, ascending);
    return limit ? rows.slice(0, limit) : rows;
  }
  if (getPgFallbackAllowedTables().has(table)) {
    try {
      const rows = await pgListTable(table, orderCol, ascending);
      return limit ? rows.slice(0, limit) : rows;
    } catch (pgErr) {
      if (!isMissingRelationError((pgErr as { cause?: unknown }).cause || pgErr)) throw error;
    }
  }
  return data || [];
}

const planSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  tier: z.string().min(1),
  price_monthly: z.coerce.number().min(0),
  price_annual: z.coerce.number().min(0).default(0),
  cpu: z.string().optional().nullable(),
  ram: z.string().optional().nullable(),
  storage: z.string().optional().nullable(),
  bandwidth: z.string().optional().nullable(),
  short_description: z.string().optional().nullable(),
  features: z.array(z.string()).optional(),
  sort_order: z.coerce.number().optional(),
  is_popular: z.boolean().optional(),
  is_active: z.boolean().optional(),
}).passthrough();

const addonSchema = z.object({
  id: z.string().min(1).optional(),
  slug: z.string().min(1).optional(),
  name: z.string().min(1),
  category: z.string().optional().default('general'),
  price_monthly: z.coerce.number().min(0),
  price_annual: z.coerce.number().min(0).optional(),
  description: z.string().optional().nullable(),
  is_active: z.boolean().optional(),
}).passthrough();

const couponSchema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().min(1),
  discount_type: z.enum(['percentage', 'fixed']),
  discount_value: z.number().min(0),
  max_uses: z.number().nullable().optional(),
  valid_until: z.string().nullable().optional(),
  is_active: z.boolean().optional(),
}).passthrough();

const refundOrderSchema = z.object({
  orderId: z.string().uuid(),
  refundReason: z.string().min(12, 'Exception justification must be at least 12 characters'),
}).passthrough();

const updateServiceSchema = z.object({
  serviceId: z.string().uuid(),
}).passthrough(); // allows other dynamic updates

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const { action } = payload;

    // Server-side clients MUST use internal SUPABASE_URL (api-gw), never the public
    // NEXT_PUBLIC hairpin — that path flakes and forces a direct-PG fallback to supabase-db.
    let supabase;
    let supabaseAdmin;
    try {
      supabase = createUserScopedClient();
      supabaseAdmin = createServiceClient();
    } catch {
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    // Auth decisions use getUser() ONLY — never unsigned JWT payload decode (AGENTS.md 2.1).
    const { data: authData, error: authError } = await supabase.auth.getUser();
    const user = !authError && authData?.user ? authData.user : null;

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // D-05: privilege ONLY from app_metadata (GoTrue admin API). Never admin_users.role alone.
    const isMasterAdmin = isMasterAdminFromAppMetadata(user);
    let staffRole: AdminRole = resolveAdminRoleFromAppMetadata(user);

    if (staffRole === 'none') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (isMasterAdmin) {
      staffRole = 'master';
    }

    // A-01: action-level RBAC (master bypasses; scoped roles need mapped permission)
    if (typeof action === 'string' && !canPerformAdminAction(staffRole, action)) {
      return NextResponse.json(
        { error: 'Forbidden: insufficient admin role for this action' },
        { status: 403 }
      );
    }

    // PAM: non-master staff need a live grant for destructive actions. Master is standing privilege and is audited.
    if (typeof action === 'string' && staffRole !== 'master') {
      const { PAM_REQUIRED_ACTIONS } = await import('@/lib/iam/catalog');
      const { pamGrantAllows } = await import('@/lib/iam/evaluate');
      if (PAM_REQUIRED_ACTIONS.has(action)) {
        const { data: grants } = await supabaseAdmin
          .from('pam_grants')
          .select('action, status, expires_at')
          .eq('user_id', user.id)
          .eq('action', action)
          .eq('status', 'active');
        const live = (grants || []).map((g: { action: string; status: string; expires_at: string }) => ({
          action: g.action,
          status: g.status,
          expiresAt: g.expires_at,
        }));
        if (!pamGrantAllows(live, action)) {
          return NextResponse.json(
            { error: 'Privileged access required. Ask a master admin for a time-boxed PAM grant for this action.' },
            { status: 403 }
          );
        }
      }
    }

    const logActivity = async (
      type: string,
      description: string,
      metadata: Record<string, unknown> = {}
    ) => {
      try {
        await supabaseAdmin.from('admin_activity_log').insert({
          admin_email: user.email,
          admin_user_id: user.id,
          type,
          description,
          metadata,
          created_at: new Date().toISOString(),
        });
      } catch (auditErr) {
        console.error('[admin] activity log insert failed', auditErr instanceof Error ? auditErr.message : auditErr);
      }
    };

    // --- HANDLE ACTIONS ---
    // W1.4: auth + RBAC above; sliced reporting reads dispatch next (auth-before-dispatch).
    {
      const sliced = await dispatchSlicedAdminAction(String(action || ''), {
        supabaseAdmin,
        user,
        payload,
        resilientList,
        isPostgrestUnavailable,
        healPostgrestSchema,
      });
      if (sliced) return sliced;
    }

    if (typeof action === 'string' && ADMIN_ACTION_PERMISSIONS[action] && OPS_ACTION_PATTERN.test(action)) {
      const { OPS_ACTIONS, dispatchOpsAction } = await import('@/lib/admin/operations');
      if (OPS_ACTIONS.has(action)) {
        const out = await dispatchOpsAction({ action, payload, user, role: staffRole, log: logActivity });
        return NextResponse.json(out.body, { status: out.status });
      }
    }

    if (action === 'stats') {
      const { loadAdminStats } = await import('@/lib/admin/overviewData');
      try {
        return NextResponse.json(await loadAdminStats());
      } catch {
        return NextResponse.json({ error: 'Overview stats could not be loaded' }, { status: 503 });
      }
    }

    // Orders & Tickets & Invoices
    if (action === 'get-orders') {
      const { parseListQuery, haystackMatch } = await import('@/lib/admin/listQuery');
      const { isUuidLike } = await import('@/lib/admin/ops-search');
      const query = parseListQuery(payload, { limit: 2000 });
      let data: Record<string, unknown>[] = [];
      try {
        const { ilikeOr } = await import('@/lib/admin/listQuery');
        let db = supabaseAdmin.from('hosting_orders').select('*').order('created_at', { ascending: false }).limit(query.q || query.status !== 'all' ? 2000 : 2000);
        if (query.status !== 'all' && query.status !== 'paid') db = db.eq('status', query.status);
        if (query.status === 'paid') db = db.or('status.eq.paid,status.eq.provisioning,status.eq.active,status.eq.completed,payment_status.eq.paid');
        if (query.q && isUuidLike(query.q)) db = db.or(`id.eq.${query.q},user_id.eq.${query.q}`);
        else if (query.q) db = db.or(ilikeOr(['plan_name', 'user_email', 'domain', 'status', 'razorpay_order_id'], query.q));
        const listed = await db;
        if (listed.error) throw listed.error;
        data = (listed.data || []) as Record<string, unknown>[];
      } catch (orderErr) {
        if (isDeskReadError(orderErr)) healPostgrestSchema().catch(() => {});
        try {
          data = (await pgListTable('hosting_orders', 'created_at', false)) as Record<string, unknown>[];
        } catch {
          return NextResponse.json({ error: 'Orders could not be loaded.' }, { status: 503 });
        }
      }
      if (query.q && !isUuidLike(query.q)) {
        data = data.filter((row) => haystackMatch(row, query.q, ['id', 'plan_name', 'user_email', 'customer_email', 'domain', 'status', 'razorpay_order_id', 'user_id']));
      }
      if (query.status === 'paid') {
        data = data.filter((row) => {
          const status = String(row.status || '');
          const payment = String(row.payment_status || '');
          return status === 'paid' || payment === 'paid' || ['provisioning', 'active', 'completed', 'fulfilled'].includes(status);
        });
      } else if (query.status !== 'all') {
        data = data.filter((row) => String(row.status || '') === query.status);
      }
      const missingOrderUsers = [
        ...new Set(
          data
            .filter((row) => !String(row.user_email || '').includes('@'))
            .map((row) => String(row.user_id || ''))
            .filter(Boolean),
        ),
      ];
      if (missingOrderUsers.length) {
        const { loadAuthEmailsByUserId, normalizeCustomerEmail } = await import('@/lib/admin/serviceCustomer');
        const authEmails = await loadAuthEmailsByUserId(supabaseAdmin, missingOrderUsers);
        data = data.map((row) => {
          const email = normalizeCustomerEmail(row.user_email) || authEmails.get(String(row.user_id || '')) || '';
          return email ? { ...row, user_email: email, customer_email: email } : row;
        });
      }
      return NextResponse.json({ data, meta: { q: query.q, status: query.status, count: data.length } });
    }
    
    if (action === 'order-detail') {
      const { orderId } = payload;
      const { SERVICES_STAFF_SELECT, staffSafeServiceRows } = await import('@/lib/admin/servicesDesk');
      const [{ data: order, error }, { data: services }, { data: invoices }, { data: attempts }] = await Promise.all([
        supabaseAdmin.from('hosting_orders').select('*').eq('id', orderId).single(),
        supabaseAdmin.from('hosting_services').select(SERVICES_STAFF_SELECT).eq('order_id', orderId),
        supabaseAdmin.from('hosting_invoices').select('*').eq('order_id', orderId),
        supabaseAdmin
          .from('transactions')
          .select('id, gateway, status, amount, metadata, created_at')
          .eq('order_id', orderId)
          .order('created_at', { ascending: false })
          .limit(20),
      ]);
      if (error) throw error;
      return NextResponse.json({
        order,
        services: staffSafeServiceRows(services),
        transactions: invoices || [],
        attempts: attempts || [],
      });
    }

    if (action === 'get-ticket-replies') {
      const ticketId = String(payload.ticketId || payload.ticket_id || '');
      if (!ticketId) return NextResponse.json({ error: 'ticketId required' }, { status: 400 });
      const { data, error } = await supabaseAdmin
        .from('ticket_replies')
        .select('*')
        .eq('ticket_id', ticketId)
        .order('created_at', { ascending: true });
      if (error) return NextResponse.json({ error: 'Unable to load ticket replies' }, { status: 500 });
      const { normalizeReply } = await import('@/lib/support/tickets');
      return NextResponse.json({
        data: (data || []).map((row: Record<string, unknown>) => normalizeReply(row)),
      });
    }

    if (action === 'get-ticket-attachments') {
      const ticketId = String(payload.ticketId || payload.ticket_id || '');
      if (!ticketId) return NextResponse.json({ error: 'ticketId required' }, { status: 400 });
      const { data, error } = await supabaseAdmin
        .from('ticket_attachments')
        .select('id, file_name, content_type, byte_size, created_at, user_id, storage_path')
        .eq('ticket_id', ticketId)
        .order('created_at', { ascending: false })
        .limit(40);
      if (error) return NextResponse.json({ error: 'Unable to load ticket attachments' }, { status: 500 });
      return NextResponse.json({
        data: (data || []).map((row: Record<string, unknown>) => ({
          id: row.id,
          file_name: row.file_name,
          content_type: row.content_type,
          byte_size: row.byte_size,
          created_at: row.created_at,
        })),
      });
    }

    if (action === 'download-ticket-attachment') {
      const ticketId = String(payload.ticketId || payload.ticket_id || '');
      const attachmentId = String(payload.attachmentId || payload.attachment_id || '');
      if (!ticketId || !attachmentId) {
        return NextResponse.json({ error: 'ticketId and attachmentId required' }, { status: 400 });
      }
      const { data: attachment } = await supabaseAdmin
        .from('ticket_attachments')
        .select('id, file_name, content_type, storage_path, user_id')
        .eq('id', attachmentId)
        .eq('ticket_id', ticketId)
        .maybeSingle();
      if (!attachment?.storage_path) return NextResponse.json({ error: 'Attachment not found' }, { status: 404 });
      const { getStoredObject } = await import('@/lib/storage/objectStore');
      const stored = await getStoredObject({
        supabase: supabaseAdmin as never,
        tenantId: String(attachment.user_id || ''),
        bucketName: 'support-attachments',
        objectKey: String(attachment.storage_path),
      });
      if (!stored.ok) return NextResponse.json({ error: stored.message }, { status: 503 });
      return NextResponse.json({
        file_name: attachment.file_name,
        content_type: attachment.content_type || stored.contentType,
        content_base64: stored.body.toString('base64'),
      });
    }

    if (action === 'reply-ticket') {
      const { ticketId, message, adminEmail } = payload;
      const replyText = String(message || '').trim();
      if (!ticketId || replyText.length < 2) {
        return NextResponse.json({ error: 'ticketId and message required' }, { status: 400 });
      }
      const { insertTicketReply, ticketTitle } = await import('@/lib/support/tickets');
      const inserted = await insertTicketReply(supabaseAdmin, {
        ticketId: String(ticketId),
        userId: user.id,
        message: replyText,
        senderType: 'admin',
        senderEmail: adminEmail || user.email || null,
      });
      if (inserted.failed) {
        return NextResponse.json({ error: 'Unable to save ticket reply' }, { status: 500 });
      }
      const now = new Date().toISOString();
      const { data: existingTicket } = await supabaseAdmin
        .from('support_tickets')
        .select('*')
        .eq('id', ticketId)
        .maybeSingle();
      const ticketUpdate: Record<string, unknown> = { status: 'answered', updated_at: now };
      if (!existingTicket?.first_response_at) ticketUpdate.first_response_at = now;
      const { data: ticketRow, error } = await supabaseAdmin
        .from('support_tickets')
        .update(ticketUpdate)
        .eq('id', ticketId)
        .select('*')
        .maybeSingle();
      if (error) return NextResponse.json({ error: 'Reply saved but ticket status could not be updated' }, { status: 500 });
      const customerEmail = ticketRow?.user_email;
      let to = typeof customerEmail === 'string' ? customerEmail : '';
      if (!to && ticketRow?.user_id) {
        const { data: owner } = await supabaseAdmin.auth.admin.getUserById(String(ticketRow.user_id));
        to = owner?.user?.email || '';
      }
      if (to) {
        const { emitMailEvent } = await import('@/lib/mail');
        void emitMailEvent('ticket_replied', {
          to,
          ticketId: String(ticketId),
          subject: ticketTitle(ticketRow || {}),
          replyPreview: replyText.slice(0, 400),
        });
      }
      if (ticketRow?.user_id) {
        const { notifyUser } = await import('@/lib/notifications');
        const ownerId = String(ticketRow.user_id);
        const notifyIds = new Set<string>([ownerId]);
        const { data: seats } = await supabaseAdmin
          .from('iam_bindings')
          .select('user_id, status')
          .eq('entity_type', 'customer')
          .eq('entity_id', ownerId)
          .eq('role', 'operator');
        for (const seat of seats || []) {
          const status = String(seat.status || 'active').toLowerCase();
          if (status === 'active' && seat.user_id) notifyIds.add(String(seat.user_id));
        }
        for (const notifyId of notifyIds) {
          void notifyUser({
            userId: notifyId,
            type: 'support',
            title: 'Support reply',
            message: ticketTitle(ticketRow || {}),
            severity: 'info',
            href: `/portal/support/${ticketId}`,
            relatedType: 'ticket',
            relatedId: String(ticketId),
          });
        }
      }
      await logActivity('ticket_reply', `Replied to ticket ${ticketId}`, { ticketId });
      return NextResponse.json({ ok: true, reply: inserted.reply });
    }

    if (action === 'update-ticket') {
      const { ticketId, status, priority, assigned_to, internal_notes, category } = payload;
      if (!ticketId) return NextResponse.json({ error: 'ticketId required' }, { status: 400 });
      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
      let justResolved = false;
      if (typeof status === 'string' && status.trim()) {
        updates.status = status.trim();
        const st = status.trim().toLowerCase();
        if (['resolved', 'closed'].includes(st)) {
          updates.resolved_at = new Date().toISOString();
          updates.csat_requested_at = new Date().toISOString();
          justResolved = true;
        }
        if (['open', 'pending', 'answered'].includes(st)) {
          updates.resolved_at = null;
        }
      }
      if (typeof priority === 'string' && priority.trim()) updates.priority = priority.trim();
      if (typeof assigned_to === 'string') updates.assigned_to = assigned_to.trim() || null;
      if (typeof internal_notes === 'string') updates.internal_notes = internal_notes;
      if (typeof category === 'string') updates.category = category.trim() || null;
      const { data, error } = await supabaseAdmin
        .from('support_tickets')
        .update(updates)
        .eq('id', ticketId)
        .select('*')
        .maybeSingle();
      if (error) return NextResponse.json({ error: 'Unable to update ticket' }, { status: 500 });
      if (justResolved && data?.user_id) {
        const { data: owner } = await supabaseAdmin.auth.admin.getUserById(String(data.user_id));
        const to = data.user_email || owner?.user?.email;
        if (to) {
          const { emitMailEvent } = await import('@/lib/mail');
          void emitMailEvent('ticket_csat', {
            to: String(to),
            ticketId: String(ticketId),
            subject: String(data.title || data.subject || 'Support ticket'),
          });
        }
        const { notifyUser } = await import('@/lib/notifications');
        void notifyUser({
          userId: String(data.user_id),
          type: 'support',
          title: 'Rate your support experience',
          message: 'Your ticket was resolved. A quick score helps us keep quality honest.',
          href: `/portal/support/${ticketId}`,
          relatedType: 'ticket',
          relatedId: String(ticketId),
          severity: 'info',
        });
      }
      return NextResponse.json({ ok: true, data });
    }

    if (action === 'save-support-macro') {
      const { upsertSupportMacro } = await import('@/lib/support/macros');
      const macro = await upsertSupportMacro(supabaseAdmin, {
        id: payload.id ? String(payload.id) : undefined,
        title: String(payload.title || ''),
        body: String(payload.body || ''),
        category: payload.category ? String(payload.category) : null,
        active: payload.active !== false,
        createdBy: user?.id || null,
      });
      return NextResponse.json({ ok: true, macro });
    }

    if (action === 'get-invoice-series') {
      const { readInvoiceSeries } = await import('@/lib/billing/invoiceSeries');
      const series = await readInvoiceSeries(supabaseAdmin);
      return NextResponse.json({ ok: true, series });
    }

    if (action === 'save-invoice-series') {
      const { saveInvoiceSeries } = await import('@/lib/billing/invoiceSeries');
      try {
        const series = await saveInvoiceSeries(supabaseAdmin, {
          prefix: payload.prefix || payload.seriesPrefix,
          nextSeq: payload.nextSeq || payload.next_seq,
        });
        await logActivity('invoice_series_saved', `Series ${series.prefix} next ${series.next_seq}`, series);
        return NextResponse.json({ ok: true, series });
      } catch (seriesErr) {
        const message = seriesErr instanceof Error ? seriesErr.message : 'Invoice series could not be saved';
        return NextResponse.json({ error: message }, { status: 400 });
      }
    }

    if (action === 'get-invoices') {
      const { parseListQuery, haystackMatch } = await import('@/lib/admin/listQuery');
      const query = parseListQuery(payload, { limit: 500 });
      const invoices = await resilientList(supabaseAdmin, 'hosting_invoices', 'created_at', false, query.q ? 800 : 500);
      const orderIds = [...new Set((invoices || []).map((row: { order_id?: string }) => row.order_id).filter(Boolean))];
      let orders: Record<string, unknown>[] = [];
      if (orderIds.length) {
        const { data, error } = await supabaseAdmin.from('hosting_orders').select('*').in('id', orderIds);
        if (!error) orders = data || [];
      }
      const orderMap = new Map(orders.map((o) => [String(o.id), o]));
      const { enrichInvoice, summarizeInvoices } = await import('@/lib/admin/invoiceDesk');
      let data = (invoices || []).map((inv: Record<string, unknown>) => {
        const order = orderMap.get(String(inv.order_id || '')) || null;
        return {
          ...enrichInvoice(inv, order),
          order_tax_amount: order?.tax_amount ?? null,
          order_tax_profile: order?.tax_profile ?? null,
          order_billing_country: order?.billing_country ?? null,
          order_buyer_gstin: order?.buyer_gstin ?? null,
        };
      });
      const missingInvoiceUsers = [
        ...new Set(
          data
            .filter((row: Record<string, unknown>) => !String(row.customer_email || '').includes('@'))
            .map((row: Record<string, unknown>) => String(row.user_id || ''))
            .filter((id: string) => Boolean(id)),
        ),
      ] as string[];
      if (missingInvoiceUsers.length) {
        const { loadAuthEmailsByUserId } = await import('@/lib/admin/serviceCustomer');
        const authEmails = await loadAuthEmailsByUserId(supabaseAdmin, missingInvoiceUsers);
        data = data.map((row: Record<string, unknown>) => ({
          ...row,
          customer_email: String(row.customer_email || '') || authEmails.get(String(row.user_id || '')) || null,
        }));
      }
      if (query.q) {
        data = data.filter((row: Record<string, unknown>) =>
          haystackMatch(row, query.q, ['id', 'invoice_number', 'order_id', 'customer_email', 'plan_name', 'buyer_gstin', 'user_id', 'status'])
        );
      }
      if (query.status !== 'all') {
        data = data.filter((row: Record<string, unknown>) => String(row.status || '') === query.status);
      }
      return NextResponse.json({ data, summary: summarizeInvoices(data), meta: { q: query.q, status: query.status, count: data.length } });
    }

    if (action === 'invoice-detail') {
      const invoiceId = String(payload.invoiceId || payload.invoice_id || '');
      if (!invoiceId) return NextResponse.json({ error: 'invoiceId required' }, { status: 400 });
      const { data: invoice, error } = await supabaseAdmin.from('hosting_invoices').select('*').eq('id', invoiceId).maybeSingle();
      if (error || !invoice) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
      let order = null;
      if (invoice.order_id) {
        const { data } = await supabaseAdmin.from('hosting_orders').select('*').eq('id', invoice.order_id).maybeSingle();
        order = data;
      }
      let creditNotes: Record<string, unknown>[] = [];
      const { data: notesByInvoice, error: creditErr } = await supabaseAdmin
        .from('credit_notes')
        .select('*')
        .eq('invoice_id', invoiceId)
        .limit(20);
      if (creditErr) {
        console.warn('[admin] credit_notes lookup skipped', creditErr.message);
      } else {
        creditNotes = notesByInvoice || [];
      }
      if (invoice.order_id) {
        const { data: notesByOrder } = await supabaseAdmin
          .from('credit_notes')
          .select('*')
          .eq('order_id', invoice.order_id)
          .limit(20);
        const seen = new Set(creditNotes.map((note) => String(note.id)));
        for (const note of notesByOrder || []) {
          if (!seen.has(String(note.id))) creditNotes.push(note);
        }
      }
      const { enrichInvoice } = await import('@/lib/admin/invoiceDesk');
      return NextResponse.json({
        invoice: enrichInvoice(invoice, order),
        order,
        creditNotes: creditNotes || [],
      });
    }

    if (action === 'repair-invoice-tax') {
      const invoiceId = String(payload.invoiceId || payload.invoice_id || '');
      if (!invoiceId) return NextResponse.json({ error: 'invoiceId required' }, { status: 400 });
      const { data: invoice } = await supabaseAdmin.from('hosting_invoices').select('*').eq('id', invoiceId).maybeSingle();
      if (!invoice) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
      const { data: order } = invoice.order_id
        ? await supabaseAdmin.from('hosting_orders').select('*').eq('id', invoice.order_id).maybeSingle()
        : { data: null };
      const { reconstructInvoiceGst } = await import('@/lib/admin/invoiceDesk');
      const gst = reconstructInvoiceGst(invoice, order);
      if (!gst) return NextResponse.json({ error: 'Stored tax is missing on this invoice and the linked order. Tax was not invented from amount and total.' }, { status: 400 });
      const patch: Record<string, unknown> = {
        amount: gst.amount,
        tax_amount: gst.tax,
        total: gst.total,
        currency: 'INR',
        updated_at: new Date().toISOString(),
      };
      if (gst.taxProfile) patch.tax_profile = gst.taxProfile;
      if (gst.billingCountry) patch.billing_country = gst.billingCountry;
      const { error } = await supabaseAdmin
        .from('hosting_invoices')
        .update(patch)
        .eq('id', invoiceId);
      if (error) throw error;
      await logActivity('invoice_tax_repair', `Repaired GST on ${invoice.invoice_number}`, { invoiceId, tax: gst.tax, source: gst.source });
      const { writeTaxRecordForInvoice } = await import('@/lib/billing/taxRecords');
      await writeTaxRecordForInvoice(supabaseAdmin, invoiceId).catch(() => false);
      return NextResponse.json({
        ok: true,
        message: `GST set to ₹${gst.tax.toLocaleString('en-IN')} from ${gst.source}. Settlement stays INR.`,
      });
    }

    if (action === 'send-invoice-copy') {
      const invoiceId = String(payload.invoiceId || payload.invoice_id || '');
      if (!invoiceId) return NextResponse.json({ error: 'invoiceId required' }, { status: 400 });
      const { data: invoice } = await supabaseAdmin.from('hosting_invoices').select('*').eq('id', invoiceId).maybeSingle();
      if (!invoice) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
      let to = '';
      let planName = 'VaultHost';
      if (invoice.order_id) {
        const { data: order } = await supabaseAdmin.from('hosting_orders').select('user_email, plan_name').eq('id', invoice.order_id).maybeSingle();
        to = String(order?.user_email || '');
        planName = String(order?.plan_name || planName);
      }
      if (!to && invoice.user_id) {
        const { data: userRes } = await supabaseAdmin.auth.admin.getUserById(String(invoice.user_id));
        to = String(userRes.user?.email || '');
      }
      if (!to.includes('@')) return NextResponse.json({ error: 'No customer email on this invoice' }, { status: 400 });
      const { emitMailEvent } = await import('@/lib/mail');
      const result = await emitMailEvent('invoice_issued', {
        to,
        orderId: invoice.order_id || invoiceId,
        invoiceId,
        planName,
      });
      await logActivity('invoice_email', `Invoice copy ${invoice.invoice_number} to ${to}`, { invoiceId, sent: result.sent });
      if (!result.sent) {
        return NextResponse.json({ error: result.error || 'Invoice email was not sent', ...result }, { status: 400 });
      }
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === 'update-invoice-status') {
      const { invoiceId, status } = payload;
      if (!invoiceId || !status) {
        return NextResponse.json({ error: 'invoiceId and status required' }, { status: 400 });
      }
      const allowed = ['draft', 'unpaid', 'pending', 'paid', 'void', 'overdue', 'cancelled'];
      if (!allowed.includes(status)) {
        return NextResponse.json({ error: 'Invalid invoice status' }, { status: 400 });
      }
      const updates: Record<string, unknown> = {
        status,
        updated_at: new Date().toISOString(),
      };
      if (status === 'paid') updates.paid_at = new Date().toISOString();
      if (status === 'paid') updates.payment_method = 'staff_recorded';
      const staffTxn = String(payload.transactionId || payload.transaction_id || '').trim();
      if (status === 'paid' && staffTxn) updates.transaction_id = staffTxn.slice(0, 80);
      if (status === 'paid') {
        const { data: invoice } = await supabaseAdmin
          .from('hosting_invoices')
          .select('id, user_id, subscription_id, order_id, total, status')
          .eq('id', invoiceId)
          .maybeSingle();
        if (invoice?.order_id && !invoice.subscription_id && String(invoice.status || '') !== 'paid') {
          const { data: linkedOrder } = await supabaseAdmin
            .from('hosting_orders')
            .select('id, status, payment_proof_url, payment_status')
            .eq('id', invoice.order_id)
            .maybeSingle();
          const orderStatus = String(linkedOrder?.status || '');
          const alreadyLive = ['provisioning', 'active', 'approved', 'completed'].includes(orderStatus);
          if (linkedOrder && !alreadyLive) {
            const paidAlready = ['paid', 'provisioning', 'active', 'approved'].includes(orderStatus)
              || String(linkedOrder.payment_status || '') === 'paid';
            const proofReady = orderStatus === 'pending_verification' && Boolean(String(linkedOrder.payment_proof_url || '').trim());
            if (!paidAlready && !proofReady) {
              return NextResponse.json(
                { error: 'Mark the invoice paid only after Razorpay capture or a submitted UPI/bank proof. Unpaid orders stay unpaid.' },
                { status: 409 },
              );
            }
            const fulfilled = await fulfillOrder(String(invoice.order_id), 'staff_invoice', staffTxn || `staff-${invoiceId}`);
            if (!fulfilled.success) {
              return NextResponse.json({ error: fulfilled.error || 'Order fulfillment failed' }, { status: 409 });
            }
          }
        }
        if (invoice?.subscription_id && String(invoice.status || '') !== 'paid') {
          const { data: sub } = await supabaseAdmin
            .from('hosting_subscriptions')
            .select('service_id, plan_name, billing_cycle')
            .eq('id', invoice.subscription_id)
            .maybeSingle();
          if (sub?.service_id) {
            const { extendPaidRenewal } = await import('@/lib/billing/subscriptionLifecycle');
            const extended = await extendPaidRenewal(supabaseAdmin, {
              order: {
                id: invoice.order_id || invoice.id,
                user_id: invoice.user_id,
                plan_name: sub.plan_name,
                billing_cycle: sub.billing_cycle || 'monthly',
                term_months: 1,
                total: invoice.total,
              },
              serviceId: String(sub.service_id),
              paymentMethod: 'staff_recorded',
              transactionId: staffTxn || `staff-${invoiceId}`,
              settleInvoiceId: invoiceId,
            });
            if (!extended.success) {
              return NextResponse.json({ error: extended.error || 'Renewal period could not be extended' }, { status: 409 });
            }
            const { announcePaidCapture, restorePaidService } = await import('@/lib/billing/lifecycleNotify');
            await restorePaidService(supabaseAdmin, String(sub.service_id));
            await announcePaidCapture(supabaseAdmin, {
              userId: invoice.user_id ? String(invoice.user_id) : null,
              orderId: invoice.order_id ? String(invoice.order_id) : null,
              invoiceId: String(invoiceId),
              serviceId: String(sub.service_id),
              planName: sub.plan_name ? String(sub.plan_name) : null,
              amountInr: Number(invoice.total || 0),
              gateway: 'staff_recorded',
              transactionId: staffTxn || `staff-${invoiceId}`,
              href: `/portal/service/${sub.service_id}`,
              title: 'Renewal paid',
              message: `${sub.plan_name || 'Your plan'} was renewed.`,
              renewal: true,
            });
          }
        }
      }
      const { data, error } = await supabaseAdmin
        .from('hosting_invoices')
        .update(updates)
        .eq('id', invoiceId)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      if (status === 'paid') {
        const { writeTaxRecordForInvoice } = await import('@/lib/billing/taxRecords');
        await writeTaxRecordForInvoice(supabaseAdmin, String(invoiceId)).catch(() => false);
        const paidInvoice = data as { user_id?: string; order_id?: string; total?: number; subscription_id?: string } | null;
        const { announcePaidCapture } = await import('@/lib/billing/lifecycleNotify');
        await announcePaidCapture(supabaseAdmin, {
          userId: paidInvoice?.user_id ? String(paidInvoice.user_id) : null,
          orderId: paidInvoice?.order_id ? String(paidInvoice.order_id) : null,
          invoiceId: String(invoiceId),
          amountInr: Number(paidInvoice?.total || 0),
          gateway: 'staff_recorded',
          transactionId: staffTxn || `staff-${invoiceId}`,
          href: '/portal/billing',
          title: 'Invoice paid',
          message: 'Your invoice is marked paid.',
          renewal: Boolean(paidInvoice?.subscription_id),
        }).catch(() => undefined);
      }
      await logActivity('invoice_status', `Set invoice ${invoiceId} to ${status}`, { invoiceId, status });
      return NextResponse.json({ ok: true, data });
    }

    if (action === 'collect-invoice') {
      const invoiceId = String(payload.invoiceId || payload.invoice_id || '').trim();
      if (!invoiceId) {
        return NextResponse.json({ error: 'invoiceId required' }, { status: 400 });
      }
      const { data: invoice, error: invoiceErr } = await supabaseAdmin
        .from('hosting_invoices')
        .select('id, user_id, total, status, order_id')
        .eq('id', invoiceId)
        .maybeSingle();
      if (invoiceErr || !invoice) {
        return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
      }
      let userEmail: string | null = null;
      if (invoice.order_id) {
        const { data: order } = await supabaseAdmin
          .from('hosting_orders')
          .select('user_email')
          .eq('id', invoice.order_id)
          .maybeSingle();
        userEmail = order?.user_email ? String(order.user_email) : null;
      }
      const { collectPendingInvoice } = await import('@/lib/billing/collectInvoice');
      const collected = await collectPendingInvoice(supabaseAdmin, {
        id: String(invoice.id),
        user_id: String(invoice.user_id),
        total: invoice.total,
        user_email: userEmail,
      });
      await logActivity('collect_invoice', `Collect invoice ${invoiceId}: ${collected.method}`, {
        invoiceId,
        method: collected.method,
        collected: collected.collected,
      });
      return NextResponse.json({
        ok: true,
        collected: collected.collected,
        method: collected.method,
        shortUrl: collected.shortUrl || null,
        walletAppliedPaise: collected.walletAppliedPaise || 0,
        remainderPaise: collected.remainderPaise || 0,
        message: collected.collected
          ? 'Invoice collected from the wallet.'
          : collected.method === 'wallet_partial' && collected.shortUrl
            ? 'Wallet covered part of this invoice. A Razorpay payment link is ready for the remainder.'
            : collected.shortUrl
              ? 'Wallet did not cover this invoice. A Razorpay payment link is ready.'
              : collected.method === 'wallet_partial'
                ? 'Wallet covered part of this invoice. The remainder still needs a payment method.'
                : 'Invoice was not collected. Check wallet balance and Razorpay settings.',
      });
    }

    if (action === 'list-users') {
      type AuthUserRow = {
        id: string;
        email?: string;
        email_confirmed_at?: string | null;
        created_at?: string;
        last_sign_in_at?: string | null;
        banned_until?: string | null;
        app_metadata?: Record<string, unknown>;
        user_metadata?: Record<string, unknown>;
      };

      let authUsers: AuthUserRow[] = [];
      let listSource: 'gotrue' | 'postgres' = 'gotrue';
      let listWarning: string | null = null;

      try {
        // GoTrue defaults to a small first page — paginate until exhausted (cap 20 pages).
        for (let page = 1; page <= 20; page++) {
          const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.listUsers({
            page,
            perPage: 200,
          });
          if (authErr) throw authErr;
          const batch = (authData?.users || []) as AuthUserRow[];
          authUsers = authUsers.concat(batch);
          if (batch.length < 200) break;
        }
      } catch (listErr) {
        listSource = 'postgres';
        listWarning =
          listErr instanceof Error
            ? `GoTrue admin listUsers failed (${listErr.message}); using auth.users via Postgres`
            : 'GoTrue admin listUsers failed; using auth.users via Postgres';
        try {
          const { withPgClient } = await import('@/lib/db/pgFallback');
          const rows = await withPgClient(async (client) => {
            const res = await client.query(
              `SELECT id::text AS id, email, email_confirmed_at, created_at, last_sign_in_at,
                      banned_until, raw_app_meta_data, raw_user_meta_data
               FROM auth.users
               ORDER BY created_at DESC NULLS LAST
               LIMIT 2000`
            );
            return res.rows || [];
          });
          authUsers = (rows as Array<Record<string, unknown>>).map((r) => ({
            id: String(r.id),
            email: r.email ? String(r.email) : undefined,
            email_confirmed_at: (r.email_confirmed_at as string) || null,
            created_at: r.created_at ? String(r.created_at) : undefined,
            last_sign_in_at: r.last_sign_in_at ? String(r.last_sign_in_at) : null,
            banned_until: r.banned_until ? String(r.banned_until) : null,
            app_metadata:
              typeof r.raw_app_meta_data === 'object' && r.raw_app_meta_data
                ? (r.raw_app_meta_data as Record<string, unknown>)
                : {},
            user_metadata:
              typeof r.raw_user_meta_data === 'object' && r.raw_user_meta_data
                ? (r.raw_user_meta_data as Record<string, unknown>)
                : {},
          }));
        } catch (pgErr) {
          return NextResponse.json(
            {
              error: 'Unable to list users from GoTrue or Postgres',
              detail: pgErr instanceof Error ? pgErr.message : 'unknown',
              users: [],
            },
            { status: 503 }
          );
        }
      }

      const { data: orders } = await supabaseAdmin.from('hosting_orders').select('user_id, user_email, total, status');
      const { data: tickets } = await supabaseAdmin.from('support_tickets').select('user_id, user_email, status');
      const { data: servicesList } = await supabaseAdmin.from('hosting_services').select('user_id, status');

      const enrichedUsers = authUsers.map((u) => {
        const userOrders = (orders || []).filter((o: any) => o.user_id === u.id || o.user_email === u.email);
        const userTickets = (tickets || []).filter(
          (t: any) => (t.user_id === u.id || t.user_email === u.email) && (t.status === 'open' || t.status === 'pending')
        );
        const userServices = (servicesList || []).filter((s: any) => s.user_id === u.id);
        const totalSpent = userOrders.reduce((sum: number, o: any) => sum + (Number(o.total) || 0), 0);
        const bannedUntil = u.banned_until;
        const isBanned = Boolean(bannedUntil && new Date(bannedUntil).getTime() > Date.now());
        const isSuspended =
          u.app_metadata?.suspended === true ||
          u.app_metadata?.suspended === 'true' ||
          isBanned;

        return {
          user_id: u.id,
          email: u.email,
          full_name: String(u.user_metadata?.full_name || ''),
          phone: String(u.user_metadata?.phone || ''),
          email_confirmed_at: u.email_confirmed_at,
          created_at: u.created_at,
          last_sign_in_at: u.last_sign_in_at,
          orders: userOrders.length,
          services: userServices.length,
          active_services: userServices.filter((s: any) => s.status === 'active').length,
          total_spent: totalSpent,
          open_tickets: userTickets.length,
          is_suspended: isSuspended,
          banned_until: bannedUntil || null,
        };
      });

      const { parseListQuery, haystackMatch } = await import('@/lib/admin/listQuery');
      const query = parseListQuery(payload, { limit: 500 });
      let users = enrichedUsers;
      if (query.q) {
        users = users.filter((row) => haystackMatch(row as unknown as Record<string, unknown>, query.q, ['email', 'user_id', 'full_name', 'phone']));
      }
      if (query.status === 'suspended') users = users.filter((row) => row.is_suspended);
      if (query.status === 'unverified') users = users.filter((row) => !row.email_confirmed_at);
      if (query.status === 'active') users = users.filter((row) => !row.is_suspended);

      return NextResponse.json({
        users,
        meta: { source: listSource, count: users.length, warning: listWarning, q: query.q, status: query.status },
      });
    }

    // D-05: staff registry + GoTrue app_metadata mirror
    if (action === 'list-admins') {
      const { data, error } = await supabaseAdmin
        .from('admin_users')
        .select('id, user_id, email, role, is_active, created_at, updated_at')
        .order('created_at', { ascending: false });
      if (error) {
        if (isPostgrestUnavailable(error)) {
          const rows = await pgListTable('admin_users', 'created_at', false);
          return NextResponse.json({ data: rows });
        }
        throw error;
      }
      const { resolveAdminRoleFromAppMetadata, normalizeAdminUsersRole } = await import('@/lib/billing/adminPrivilege');
      const enriched = [];
      for (const row of data || []) {
        let liveRole = normalizeAdminUsersRole(String(row.role || ''));
        if (row.user_id) {
          const live = await supabaseAdmin.auth.admin.getUserById(String(row.user_id));
          if (live.data?.user) {
            liveRole = resolveAdminRoleFromAppMetadata({
              email: live.data.user.email,
              app_metadata: (live.data.user.app_metadata || {}) as Record<string, unknown>,
            });
          }
        }
        enriched.push({
          ...row,
          role: liveRole === 'master' ? 'admin' : liveRole === 'none' ? row.role : liveRole,
          live_role: liveRole,
        });
      }
      return NextResponse.json({ data: enriched });
    }

    if (action === 'set-admin-role') {
      if (staffRole !== 'master') {
        return NextResponse.json({ error: 'Forbidden: master admin required' }, { status: 403 });
      }
      const role = parseAssignableStaffRole(String(payload.role || ''));
      if (!role) {
        return NextResponse.json(
          { error: 'Invalid role. Use admin|billing_admin|support_admin|ops_admin|readonly_admin' },
          { status: 400 }
        );
      }
      try {
        const result = await syncStaffAdminRole(supabaseAdmin as never, {
          userId: payload.userId || payload.user_id,
          email: payload.email,
          role,
          actorEmail: user.email,
        });
        if (!result.ok) {
          return NextResponse.json({ error: result.error }, { status: 400 });
        }
        await logActivity('admin_role_assign', `Assigned ${role} to ${result.userId}`, {
          target_user_id: result.userId,
          role,
        });
        const { publishBusEvent } = await import('@/lib/bus/eventBus');
        await publishBusEvent(supabaseAdmin, {
          channel: 'res.users',
          eventType: 'staff.role_assigned',
          modelId: 'res.users',
          recordId: result.userId,
          actorUserId: user.id,
          payload: { role },
        });
        return NextResponse.json({ ok: true, userId: result.userId, role: result.role });
      } catch {
        return NextResponse.json(
          { error: 'Staff role update failed. Use the account email and retry.' },
          { status: 400 }
        );
      }
    }

    if (action === 'revoke-admin') {
      if (staffRole !== 'master') {
        return NextResponse.json({ error: 'Forbidden: master admin required' }, { status: 403 });
      }
      const targetId = String(payload.userId || payload.user_id || '');
      if (targetId && targetId === user.id) {
        return NextResponse.json({ error: 'Cannot revoke your own admin role' }, { status: 400 });
      }
      const result = await syncStaffAdminRole(supabaseAdmin as never, {
        userId: targetId || undefined,
        email: payload.email,
        role: 'none',
        actorEmail: user.email,
      });
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
      await logActivity('admin_role_revoke', `Revoked admin for ${result.userId}`, {
        target_user_id: result.userId,
      });
      const { publishBusEvent } = await import('@/lib/bus/eventBus');
      await publishBusEvent(supabaseAdmin, {
        channel: 'res.users',
        eventType: 'staff.role_revoked',
        modelId: 'res.users',
        recordId: result.userId,
        actorUserId: user.id,
      });
      return NextResponse.json({ ok: true, userId: result.userId, role: 'none' });
    }

    if (action === 'iam-list') {
      const { parseListQuery, haystackMatch } = await import('@/lib/admin/listQuery');
      const query = parseListQuery(payload, { limit: 300 });
      const [bindings, grants] = await Promise.all([
        resilientList(supabaseAdmin, 'iam_bindings', 'created_at', false, query.q ? 800 : 300),
        resilientList(supabaseAdmin, 'pam_grants', 'created_at', false, query.q ? 800 : 300),
      ]);
      const bindingRows = ((bindings || []) as Record<string, unknown>[]).filter((row) =>
        haystackMatch(row, query.q, ['user_id', 'entity_type', 'entity_id', 'role', 'status']),
      );
      const grantRows = ((grants || []) as Record<string, unknown>[]).filter((row) =>
        haystackMatch(row, query.q, ['user_id', 'action', 'status', 'reason']),
      );
      return NextResponse.json({ bindings: bindingRows, grants: grantRows, meta: { q: query.q } });
    }

    if (action === 'iam-bind') {
      if (staffRole !== 'master') {
        return NextResponse.json({ error: 'Only a master admin can grant entity access' }, { status: 403 });
      }
      const entityType = String(payload.entity_type || '');
      const entityId = String(payload.entity_id || '').trim();
      const role = String(payload.role || '');
      const subjectId = String(payload.user_id || '').trim();
      if (!['customer', 'partner', 'reseller', 'service', 'organization'].includes(entityType)) {
        return NextResponse.json({ error: 'Invalid entity type' }, { status: 400 });
      }
      if (!['owner', 'operator', 'billing', 'viewer'].includes(role) || !entityId || !subjectId) {
        return NextResponse.json({ error: 'user_id, entity_id, and role are required' }, { status: 400 });
      }
      if (payload.unbind === true) {
        const { error: unbindErr } = await supabaseAdmin
          .from('iam_bindings')
          .delete()
          .eq('user_id', subjectId)
          .eq('entity_type', entityType)
          .eq('entity_id', entityId)
          .eq('role', role);
        if (unbindErr) throw unbindErr;
        await logActivity('iam_unbind', `Unbound ${subjectId} as ${role} on ${entityType}:${entityId}`, {
          user_id: subjectId,
          entity_type: entityType,
          entity_id: entityId,
          role,
        });
        return NextResponse.json({ ok: true, unbound: true });
      }
      const row = {
        user_id: subjectId,
        entity_type: entityType,
        entity_id: entityId,
        role,
        granted_by: user.id,
      };
      const { error: bindErr } = await supabaseAdmin.from('iam_bindings').upsert(row, {
        onConflict: 'user_id,entity_type,entity_id,role',
      });
      if (bindErr) throw bindErr;
      await logActivity('iam_bind', `Bound ${subjectId} as ${role} on ${entityType}:${entityId}`, row);
      return NextResponse.json({ ok: true });
    }

    if (action === 'pam-issue') {
      if (staffRole !== 'master') {
        return NextResponse.json({ error: 'Only a master admin can issue PAM grants' }, { status: 403 });
      }
      const subjectId = String(payload.user_id || '').trim();
      const pamAction = String(payload.pam_action || payload.action_name || '').trim();
      const reason = String(payload.reason || '').trim();
      const { PAM_REQUIRED_ACTIONS, PAM_GRANT_MINUTES } = await import('@/lib/iam/catalog');
      if (!subjectId || !PAM_REQUIRED_ACTIONS.has(pamAction) || reason.length < 8) {
        return NextResponse.json(
          { error: 'user_id, a privileged action, and a reason of at least 8 characters are required' },
          { status: 400 }
        );
      }
      const { data: staffUser, error: staffErr } = await supabaseAdmin.auth.admin.getUserById(subjectId);
      const { resolveAdminRoleFromAppMetadata } = await import('@/lib/billing/adminPrivilege');
      if (staffErr || !staffUser?.user || resolveAdminRoleFromAppMetadata(staffUser.user) === 'none') {
        return NextResponse.json({ error: 'PAM grants can only be issued to a current staff account' }, { status: 400 });
      }
      const expires = new Date(Date.now() + PAM_GRANT_MINUTES * 60_000).toISOString();
      const { error: pamErr } = await supabaseAdmin.from('pam_grants').insert({
        user_id: subjectId,
        action: pamAction,
        reason,
        status: 'active',
        expires_at: expires,
        approved_by: user.id,
      });
      if (pamErr) throw pamErr;
      await logActivity('pam_issue', `PAM ${pamAction} for ${subjectId} until ${expires}`, {
        subjectId,
        pamAction,
        expires,
      });
      return NextResponse.json({ ok: true, expires_at: expires });
    }

    if (action === 'pam-revoke') {
      if (staffRole !== 'master') {
        return NextResponse.json({ error: 'Only a master admin can revoke PAM grants' }, { status: 403 });
      }
      const id = String(payload.id || '');
      if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });
      const { error: revErr } = await supabaseAdmin
        .from('pam_grants')
        .update({ status: 'revoked' })
        .eq('id', id);
      if (revErr) throw revErr;
      await logActivity('pam_revoke', `Revoked PAM grant ${id}`, { id });
      return NextResponse.json({ ok: true });
    }

    if (action === 'list-resellers') {
      const rows = await resilientList(supabaseAdmin, 'resellers', 'created_at', false);
      return NextResponse.json({ resellers: rows || [] });
    }

    if (action === 'update-reseller') {
      const id = String(payload.id || payload.resellerId || '');
      if (!/^[0-9a-f-]{36}$/i.test(id)) {
        return NextResponse.json({ error: 'Valid reseller id is required' }, { status: 400 });
      }
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (payload.margin_percent != null || payload.marginPercent != null) {
        const marginPercent = Number(payload.margin_percent ?? payload.marginPercent);
        if (!Number.isFinite(marginPercent) || marginPercent < 0 || marginPercent > 80) {
          return NextResponse.json({ error: 'margin_percent must be between 0 and 80' }, { status: 400 });
        }
        patch.margin_percent = marginPercent;
      }
      if (payload.credit_limit_inr != null || payload.creditLimitInr != null) {
        const creditInr = Number(payload.credit_limit_inr ?? payload.creditLimitInr);
        if (!Number.isFinite(creditInr) || creditInr < 0) {
          return NextResponse.json({ error: 'credit_limit_inr must be a non-negative number' }, { status: 400 });
        }
        patch.credit_limit_paise = Math.round(creditInr * 100);
      } else if (payload.credit_limit_paise != null || payload.creditLimitPaise != null) {
        const credit = Number(payload.credit_limit_paise ?? payload.creditLimitPaise);
        if (!Number.isInteger(credit) || credit < 0) {
          return NextResponse.json({ error: 'credit_limit_paise must be a non-negative integer' }, { status: 400 });
        }
        patch.credit_limit_paise = credit;
      }
      if (payload.status != null) {
        const status = String(payload.status);
        if (!['active', 'suspended', 'pending'].includes(status)) {
          return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
        }
        patch.status = status;
      }
      if (payload.settlement_mode != null || payload.settlementMode != null) {
        const mode = String(payload.settlement_mode ?? payload.settlementMode);
        if (!['commission_payout', 'wholesale_invoice'].includes(mode)) {
          return NextResponse.json({ error: 'Invalid settlement_mode' }, { status: 400 });
        }
        patch.settlement_mode = mode;
      }
      if (Object.keys(patch).length <= 1) {
        return NextResponse.json({ error: 'No updatable fields provided' }, { status: 400 });
      }
      const { data, error: updErr } = await supabaseAdmin
        .from('resellers')
        .update(patch)
        .eq('id', id)
        .select('*')
        .maybeSingle();
      if (updErr) {
        return NextResponse.json({ error: 'Reseller update failed' }, { status: 503 });
      }
      await logActivity('reseller_update', `Updated reseller ${id}`, patch);
      return NextResponse.json({ ok: true, reseller: data });
    }

    if (action === 'create-reseller') {
      const { validatePartnerTax } = await import('@/lib/partners/taxIdentity');
      const companyName = String(payload.company_name || payload.companyName || '').trim();
      const contactEmail = String(payload.contact_email || payload.contactEmail || '')
        .trim()
        .toLowerCase();
      const marginPercent = Number(payload.margin_percent ?? payload.marginPercent ?? 20);
      const creditLimitInr = Number(payload.credit_limit_inr ?? payload.creditLimitInr ?? 10000);
      const gstCheck = validatePartnerTax({
        jurisdiction: String(payload.jurisdiction || payload.country || 'IN'),
        taxId: String(payload.gst_number ?? payload.gstNumber ?? payload.tax_id ?? ''),
      });

      if (!companyName || !contactEmail) {
        return NextResponse.json(
          { error: 'company_name and contact_email are required' },
          { status: 400 }
        );
      }
      if (!gstCheck.ok) {
        return NextResponse.json({ error: gstCheck.error }, { status: 400 });
      }
      if (!Number.isFinite(marginPercent) || marginPercent < 0 || marginPercent > 80) {
        return NextResponse.json({ error: 'margin_percent must be between 0 and 80' }, { status: 400 });
      }
      if (!Number.isFinite(creditLimitInr) || creditLimitInr < 0) {
        return NextResponse.json({ error: 'credit_limit_inr must be >= 0' }, { status: 400 });
      }

      // Partner contact must already be a registered portal user (auth.users).
      let userId: string | null = null;
      try {
        const { withPgClient: pg } = await import('@/lib/db/pgFallback');
        const found = await pg(async (client: { query: Function }) => {
          const res = await client.query(
            `SELECT id::text AS id FROM auth.users WHERE lower(email) = lower($1) LIMIT 1`,
            [contactEmail]
          );
          return res.rows?.[0]?.id || null;
        });
        userId = found;
      } catch {
        try {
          const { data: listed } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
          const match = (listed?.users || []).find(
            (u: { email?: string | null }) => (u.email || '').toLowerCase() === contactEmail
          );
          userId = match?.id || null;
        } catch {
          /* continue */
        }
      }
      if (!userId) {
        return NextResponse.json(
          {
            error:
              'Contact email must already be a registered portal user before authorizing as reseller/partner',
          },
          { status: 400 }
        );
      }

      const row = {
        user_id: userId,
        company_name: companyName,
        contact_email: contactEmail,
        margin_percent: marginPercent,
        credit_limit_paise: Math.round(creditLimitInr * 100),
        credit_used_paise: 0,
        commission_payable_paise: 0,
        balance_paise: 0,
        settlement_mode: 'commission_payout',
        allow_commission_offset: false,
        status: 'active',
        program: 'reseller',
        jurisdiction: gstCheck.jurisdiction,
        tax_id: gstCheck.taxId,
        gst_number: gstCheck.gstNumber,
      };

      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from('resellers')
        .upsert(row, { onConflict: 'user_id' })
        .select('*')
        .maybeSingle();

      if (insertErr) {
        if (isPostgrestUnavailable(insertErr) || isMissingRelationError(insertErr)) {
          healPostgrestSchema().catch(() => {});
          const { pgUpsertRow: upsert } = await import('@/lib/db/pgFallback');
          const saved = await upsert('resellers', { id: crypto.randomUUID(), ...row }, 'user_id');
          const fallbackId = (saved as { id?: string } | null)?.id;
          if (fallbackId) {
            const { issueResellerPanelLicense } = await import('@/lib/licensing/store');
            await issueResellerPanelLicense(supabaseAdmin, {
              resellerId: fallbackId,
              tier: String(payload.license_tier || payload.licenseTier || 'starter'),
            });
          }
          await logActivity('reseller_create', `Authorized reseller ${companyName}`, {
            tax_id: gstCheck.taxId,
            jurisdiction: gstCheck.jurisdiction,
          });
          return NextResponse.json({ ok: true, reseller: saved || row });
        }
        throw insertErr;
      }

      const resellerId = inserted?.id as string | undefined;
      if (resellerId && userId) {
        try {
          const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(userId);
          const prev = (authUser?.user?.app_metadata || {}) as Record<string, unknown>;
          await supabaseAdmin.auth.admin.updateUserById(userId, {
            app_metadata: { ...prev, reseller_id: resellerId },
          });
        } catch (metaErr) {
          console.warn('[create-reseller] app_metadata.reseller_id mirror failed:', metaErr);
        }
      }
      if (resellerId) {
        const { issueResellerPanelLicense } = await import('@/lib/licensing/store');
        await issueResellerPanelLicense(supabaseAdmin, {
          resellerId,
          tier: String(payload.license_tier || payload.licenseTier || 'starter'),
        });
      }

      await logActivity('reseller_create', `Authorized reseller ${companyName}`, {
        tax_id: gstCheck.taxId,
        jurisdiction: gstCheck.jurisdiction,
        reseller_id: resellerId,
      });
      return NextResponse.json({ ok: true, reseller: inserted || row });
    }

    if (action === 'list-partner-applications') {
      const rows = await resilientList(supabaseAdmin, 'partner_applications', 'created_at', false);
      return NextResponse.json({ applications: rows || [] });
    }

    if (action === 'review-partner-application') {
      const id = String(payload.id || '');
      const status = String(payload.status || '');
      const note = String(payload.review_note || payload.note || '').slice(0, 2000);
      if (!id || !['review', 'approved', 'rejected', 'pending'].includes(status)) {
        return NextResponse.json({ error: 'id and a valid review status are required' }, { status: 400 });
      }
      const patch = {
        status,
        review_note: note,
        updated_at: new Date().toISOString(),
      };
      const { error: updErr } = await supabaseAdmin.from('partner_applications').update(patch).eq('id', id);
      if (updErr) {
        if (isPostgrestUnavailable(updErr) || isMissingRelationError(updErr)) {
          const { pgUpdateWhere } = await import('@/lib/db/pgFallback');
          await pgUpdateWhere('partner_applications', patch, 'id', id);
        } else {
          throw updErr;
        }
      }
      await logActivity('partner_review', `Partner application ${id} → ${status}`, { id, status });
      return NextResponse.json({ ok: true });
    }

    if (action === 'authorize-partner-application') {
      const { authorizePartnerApplication } = await import('@/lib/modules/partner-apply/authorize');
      const result = await authorizePartnerApplication(supabaseAdmin, {
        applicationId: String(payload.id || payload.application_id || ''),
        marginPercent: payload.margin_percent != null ? Number(payload.margin_percent) : undefined,
        creditLimitInr: payload.credit_limit_inr != null ? Number(payload.credit_limit_inr) : undefined,
      });
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      await logActivity('partner_authorize', `Authorized partner application ${result.applicationId}`, {
        application_id: result.applicationId,
        reseller_id: result.reseller?.id,
      });
      return NextResponse.json({ ok: true, reseller: result.reseller });
    }

    if (action === 'get-reseller-detail') {
      const id = String(payload.id || payload.resellerId || '');
      if (!/^[0-9a-f-]{36}$/i.test(id)) {
        return NextResponse.json({ error: 'Valid reseller id is required' }, { status: 400 });
      }
      const { data: reseller, error: loadErr } = await supabaseAdmin
        .from('resellers')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (loadErr || !reseller) {
        return NextResponse.json({ error: 'Reseller not found' }, { status: 404 });
      }
      const [{ data: links }, { data: orders }, { data: payouts }, { data: services }, { data: invites }, { data: ledger }, { data: keys }] =
        await Promise.all([
          supabaseAdmin
            .from('reseller_customers')
            .select('id, customer_user_id, created_at')
            .eq('reseller_id', id),
          supabaseAdmin
            .from('hosting_orders')
            .select('id, user_id, plan_name, status, total, created_at')
            .eq('reseller_id', id)
            .order('created_at', { ascending: false })
            .limit(40),
          supabaseAdmin
            .from('reseller_payouts')
            .select('id, amount_paise, gross_paise, tds_paise, gst_paise, net_paid_paise, bank_utr, status, note, created_at')
            .eq('reseller_id', id)
            .order('created_at', { ascending: false })
            .limit(20),
          supabaseAdmin
            .from('hosting_services')
            .select('id, user_id, order_id, plan_name, status, hostname, domain, location, renewal_date, created_at')
            .eq('reseller_id', id)
            .order('created_at', { ascending: false })
            .limit(40),
          supabaseAdmin
            .from('reseller_invites')
            .select('id, email, expires_at, accepted_user_id, created_at')
            .eq('reseller_id', id)
            .order('created_at', { ascending: false })
            .limit(20),
          supabaseAdmin
            .from('reseller_ledger_entries')
            .select('id, account_type, entry_type, amount_paise, reference_type, reference_id, created_at')
            .eq('reseller_id', id)
            .order('created_at', { ascending: false })
            .limit(30),
          supabaseAdmin
            .from('api_keys')
            .select('id, name, key_prefix, key_kind, is_active, created_at')
            .eq('reseller_id', id)
            .order('created_at', { ascending: false })
            .limit(20),
        ]);
      const customerIds = (links || []).map((l: { customer_user_id: string }) => String(l.customer_user_id));
      const emailById = new Map<string, string>();
      if (customerIds.length) {
        try {
          const { withPgClient } = await import('@/lib/db/pgFallback');
          const rows = await withPgClient(async (client) => {
            const res = await client.query(
              `SELECT id::text AS id, email FROM auth.users WHERE id = ANY($1::uuid[])`,
              [customerIds]
            );
            return res.rows || [];
          });
          for (const row of rows as Array<{ id: string; email?: string }>) {
            if (row.email) emailById.set(row.id, String(row.email));
          }
        } catch {
          /* emails optional */
        }
      }
      let license: Record<string, unknown> | null = null;
      try {
        const { getLicenseForHolder } = await import('@/lib/licensing/store');
        const { evaluateLicense } = await import('@/lib/licensing/evaluate');
        const loaded = await getLicenseForHolder(supabaseAdmin, {
          productId: 'reseller_panel',
          holderType: 'reseller',
          holderId: id,
        });
        if (loaded.tableReady) {
          const evaluation = evaluateLicense(loaded.license);
          license = {
            allowed: evaluation.allowed,
            status: evaluation.status,
            reason: evaluation.reason,
            expires_at: evaluation.expiresAt,
            tier: evaluation.tier,
          };
        }
      } catch {
        license = null;
      }
      const slug = typeof reseller.storefront_slug === 'string' ? reseller.storefront_slug : null;
      return NextResponse.json({
        reseller,
        customers: (links || []).map((l: { id: string; customer_user_id: string; created_at: string }) => ({
          ...l,
          email: emailById.get(String(l.customer_user_id)) || null,
        })),
        orders: orders || [],
        payouts: payouts || [],
        services: services || [],
        invites: invites || [],
        ledger: ledger || [],
        keys: keys || [],
        license,
        storefront: {
          slug,
          href: slug ? `/r/${slug}/` : null,
        },
      });
    }

    if (action === 'list-partner-ops') {
      const [rows, profiles] = await Promise.all([
        resilientList(supabaseAdmin, 'partner_ops_items', 'created_at', false),
        resilientList(supabaseAdmin, 'partner_program_profiles', 'updated_at', false),
      ]);
      return NextResponse.json({ items: rows || [], profiles: profiles || [] });
    }

    if (action === 'update-partner-ops') {
      const { isPartnerOpsStatus } = await import('@/lib/partners/ops');
      const id = String(payload.id || '');
      const status = payload.status != null ? String(payload.status) : '';
      const staffNote = payload.staff_note != null ? String(payload.staff_note).slice(0, 2000) : undefined;
      if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });
      if (status && !isPartnerOpsStatus(status)) {
        return NextResponse.json({ error: 'Invalid work-item status' }, { status: 400 });
      }
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (status) patch.status = status;
      if (staffNote !== undefined) patch.staff_note = staffNote;
      if (Object.keys(patch).length <= 1) {
        return NextResponse.json({ error: 'No updatable fields provided' }, { status: 400 });
      }
      const { data, error: updErr } = await supabaseAdmin
        .from('partner_ops_items')
        .update(patch)
        .eq('id', id)
        .select('*')
        .maybeSingle();
      if (updErr) {
        return NextResponse.json({ error: 'Work-item update failed' }, { status: 503 });
      }
      await logActivity('partner_ops_update', `Updated partner work item ${id}`, { id, status });
      return NextResponse.json({ ok: true, item: data });
    }

    if (action === 'record-reseller-payout') {
      const { recordStaffPayout } = await import('@/lib/modules/reseller/service');
      try {
        const result = await recordStaffPayout(supabaseAdmin, {
          resellerId: String(payload.resellerId || payload.id || ''),
          grossPaise: Number(payload.grossPaise ?? payload.amountPaise),
          tdsPaise: payload.tdsPaise != null ? Number(payload.tdsPaise) : 0,
          gstPaise: payload.gstPaise != null ? Number(payload.gstPaise) : 0,
          resellerInvoiceNo: payload.resellerInvoiceNo ? String(payload.resellerInvoiceNo) : undefined,
          bankUtr: payload.bankUtr ? String(payload.bankUtr) : undefined,
          note: String(payload.note || ''),
          recordedBy: user.id,
        });
        await logActivity('reseller_payout', `Recorded payout for reseller ${payload.resellerId || payload.id}`, {
          payout_id: result.payoutId,
        });
        return NextResponse.json({
          ok: true,
          payoutId: result.payoutId,
          message: 'Payout recorded with GST/TDS fields. No bank transfer was sent.',
        });
      } catch (payoutErr) {
        const message = payoutErr instanceof Error ? payoutErr.message : 'Payout was not recorded';
        return NextResponse.json({ error: message }, { status: 400 });
      }
    }

    if (action === 'record-reseller-repayment') {
      const { recordStaffRepayment } = await import('@/lib/modules/reseller/service');
      try {
        const result = await recordStaffRepayment(supabaseAdmin, {
          resellerId: String(payload.resellerId || payload.id || ''),
          amountPaise: Number(payload.amountPaise ?? payload.amount_paise),
          bankUtr: payload.bankUtr ? String(payload.bankUtr) : undefined,
          note: String(payload.note || ''),
          recordedBy: user.id,
        });
        await logActivity('reseller_repayment', `Recorded wholesale repayment for reseller ${payload.resellerId || payload.id}`, {
          resellerId: payload.resellerId || payload.id,
          amountPaise: Number(payload.amountPaise ?? payload.amount_paise),
        });
        return NextResponse.json({
          ok: true,
          ledgerId: result.ledger.id,
          message: 'Wholesale repayment recorded. Credit used was reduced. No bank transfer was sent.',
        });
      } catch (repayErr) {
        const message = repayErr instanceof Error ? repayErr.message : 'Repayment was not recorded';
        return NextResponse.json({ error: message }, { status: 400 });
      }
    }

    if (action === 'export-gstr1') {
      const taxPeriod = String(payload.taxPeriod || payload.tax_period || '').slice(0, 7);
      const seriesPrefix = String(payload.seriesPrefix || payload.series_prefix || 'VH');
      const invoices = await resilientList(supabaseAdmin, 'hosting_invoices', 'created_at', false);
      let taxMap = new Map<string, Record<string, unknown>>();
      try {
        const taxRows = await resilientList(supabaseAdmin, 'tax_records', 'created_at', false);
        taxMap = new Map(
          (taxRows || [])
            .filter((r: Record<string, unknown>) => r.invoice_id)
            .map((r: Record<string, unknown>) => [String(r.invoice_id), r])
        );
      } catch {
        /* optional */
      }
      const rows = buildGstExportRows(invoices as never[], {
        taxPeriod: taxPeriod || undefined,
        seriesPrefix,
        taxRecordsByInvoiceId: taxMap as never,
      });

      // Export stored tax only. Do not invent CGST/SGST/IGST from place of supply
      // and do not write guessed tax_records during export.

      const summary = summarizeGstRows(rows);
      const csv = gstRowsToCsv(rows);
      await logActivity('gst_export', `GSTR-1 export ${taxPeriod || 'all'} (${rows.length} rows)`, {
        tax_period: taxPeriod,
        count: rows.length,
      });
      return NextResponse.json({
        ok: true,
        taxPeriod: taxPeriod || null,
        summary,
        csv,
        rows,
        // Honest empty — never fabricate sample GST rows
        message:
          rows.length === 0
            ? 'No paid invoices in period — export is empty (not demo data)'
            : undefined,
      });
    }

    if (action === 'get-fulfillment-plane') {
      const mode = resolveFulfillmentMode();
      let activeNodes = 0;
      let onlineNodes = 0;
      try {
        const { INFRA_NODE_STATUS_SELECT } = await import('@/lib/admin/nodesDesk');
        const listed = await supabaseAdmin
          .from('infrastructure_nodes')
          .select(INFRA_NODE_STATUS_SELECT);
        let nodes = listed.data || [];
        if (listed.error && (isPostgrestUnavailable(listed.error) || isMissingRelationError(listed.error))) {
          healPostgrestSchema().catch(() => {});
          try {
            nodes = await withPgClient(async (client) => {
              const res = await client.query('SELECT id, status FROM public.infrastructure_nodes');
              return res.rows || [];
            });
          } catch {
            nodes = [];
          }
        }
        activeNodes = (nodes || []).filter((n: { status?: string }) =>
          ['active', 'online'].includes(String(n.status || '').toLowerCase())
        ).length;
        onlineNodes = (nodes || []).filter(
          (n: { status?: string }) => String(n.status || '').toLowerCase() === 'online'
        ).length;
      } catch {
        /* empty fleet */
      }
      const effectiveMode =
        mode === 'auto' && activeNodes > 0 ? 'auto' : 'manual';
      const plane = getOrchestrationPlaneSummary();
      return NextResponse.json({
        data: {
          configuredMode: mode,
          effectiveMode,
          activeNodes,
          onlineNodes,
          autoEligible: mode === 'auto' && activeNodes > 0,
          banner:
            effectiveMode === 'auto'
              ? `AUTO fulfillment armed (${activeNodes} active node(s))`
              : mode === 'auto' && activeNodes === 0
                ? 'FULFILLMENT_MODE=auto but no active infrastructure_nodes — operating MANUAL'
                : 'MANUAL fulfillment (default) — deliver credentials via admin console',
          plane,
        },
      });
    }

    if (action === 'invoice-unbilled-usage') {
      const { invoiceUnbilledUsage } = await import('@/lib/billing/usageInvoice');
      const dryRun = Boolean(payload.dryRun || payload.dry_run);
      const result = await invoiceUnbilledUsage(supabaseAdmin, {
        limit: Number(payload.limit || 500),
        dryRun,
      });
      await logActivity(
        'invoice_unbilled_usage',
        dryRun
          ? `Dry-run: ${result.recordsInvoiced} usage rows / ${result.users} users / ${result.totalPaise} paise`
          : `Invoiced ${result.recordsInvoiced} usage rows → ${result.invoiceIds.length} invoices`,
        result
      );
      return NextResponse.json({ ok: true, ...result, dryRun });
    }

    if (action === 'create-sales-quote') {
      const { createSalesQuote, quoteCheckoutHref } = await import('@/lib/billing/salesQuotes');
      const planId = String(payload.planId || payload.plan_id || '');
      if (!planId) return NextResponse.json({ error: 'planId required' }, { status: 400 });
      const lines = Array.isArray(payload.lines) ? payload.lines : undefined;
      const quote = await createSalesQuote(supabaseAdmin, {
        leadId: payload.leadId || payload.lead_id || null,
        userId: payload.userId || payload.user_id || null,
        orgId: payload.orgId || payload.org_id || null,
        planId,
        billingCycle: payload.billingCycle === 'annual' ? 'annual' : 'monthly',
        amountPaise: payload.amountPaise != null ? Number(payload.amountPaise) : undefined,
        notes: payload.notes ? String(payload.notes) : undefined,
        validDays: payload.validDays != null ? Number(payload.validDays) : 14,
        createdBy: user.id,
        status: payload.send ? 'sent' : 'draft',
        billingCountry: payload.billingCountry || payload.billing_country || null,
        taxProfile: payload.taxProfile || payload.tax_profile || null,
        buyerGstin: payload.buyerGstin || payload.buyer_gstin || null,
        discountPaise: payload.discountPaise != null ? Number(payload.discountPaise) : payload.discountInr != null ? Math.round(Number(payload.discountInr) * 100) : 0,
        customerEmail: payload.customerEmail || payload.customer_email || null,
        customerName: payload.customerName || payload.customer_name || null,
        lines: lines as never,
      });
      await logActivity('sales_quote_created', `Quote ${quote.quote_number} for ${planId}`, {
        quoteId: quote.id,
      });
      const { publishBusEvent } = await import('@/lib/bus/eventBus');
      await publishBusEvent(supabaseAdmin, {
        channel: 'sale.quote',
        eventType: payload.send ? 'quote.sent' : 'quote.created',
        modelId: 'sale.quote',
        recordId: String(quote.id),
        actorUserId: user.id,
        payload: { quoteNumber: quote.quote_number, status: quote.status },
      });
      const checkoutHref = quoteCheckoutHref(quote);
      let mailed = false;
      if (payload.send) {
        try {
          let email = String(quote.customer_email || payload.customerEmail || '').trim().toLowerCase();
          if (!email && quote.user_id) {
            const { withPgClient } = await import('@/lib/db/pgFallback');
            email = (await withPgClient(async (client) => {
              const res = await client.query(
                `SELECT email FROM auth.users WHERE id = $1::uuid LIMIT 1`,
                [quote.user_id]
              );
              return res.rows?.[0]?.email as string | undefined;
            }).catch(() => undefined)) || '';
          }
          if (!email && quote.lead_id) {
            const { data: lead } = await supabaseAdmin.from('leads').select('work_email').eq('id', quote.lead_id).maybeSingle();
            email = String(lead?.work_email || '').toLowerCase();
          }
          if (email.includes('@')) {
            const { emitMailEvent } = await import('@/lib/mail');
            const site = publishedSiteOrigin();
            const href = `${site}${checkoutHref}`;
            const sent = await emitMailEvent('quote_sent', {
              to: email,
              subject: `Quote ${quote.quote_number}`,
              quoteNumber: String(quote.quote_number),
              totalInr: `₹${(Number(quote.total_paise || 0) / 100).toLocaleString('en-IN')}`,
              planName: String(quote.plan_id || ''),
              href,
              message: quote.notes ? String(quote.notes) : undefined,
            });
            mailed = sent.sent;
          }
        } catch {
          mailed = false;
        }
      }
      return NextResponse.json({
        ok: true,
        quote,
        checkoutHref,
        mailed,
      });
    }

    if (action === 'marketplace-sync-seeds') {
      const { syncFirstPartyListings } = await import('@/lib/marketplace');
      const result = await syncFirstPartyListings(supabaseAdmin);
      await logActivity('marketplace_sync', `Synced ${result.upserted} listings`, result);
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === 'marketplace-list-private-offers') {
      const { listPrivateOffers } = await import('@/lib/marketplace');
      const offers = await listPrivateOffers(supabaseAdmin, Number(payload.limit || 50));
      return NextResponse.json({ ok: true, offers });
    }

    if (action === 'marketplace-update-listing') {
      const id = String(payload.id || payload.listingId || '').trim();
      if (!id || id.startsWith('seed:')) {
        return NextResponse.json(
          { error: 'DB listing id required (sync seeds first for first-party rows)' },
          { status: 400 }
        );
      }
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (payload.status != null) {
        const status = String(payload.status);
        const allowed = ['draft', 'in_review', 'published', 'rejected', 'archived'];
        if (!allowed.includes(status)) {
          return NextResponse.json({ error: 'Invalid listing status' }, { status: 400 });
        }
        patch.status = status;
      }
      if (payload.maturity != null) {
        const maturity = String(payload.maturity);
        const allowedM = ['ga', 'beta', 'alpha', 'roadmap'];
        if (!allowedM.includes(maturity)) {
          return NextResponse.json({ error: 'Invalid maturity' }, { status: 400 });
        }
        patch.maturity = maturity;
      }
      if (payload.visibility != null) {
        const visibility = String(payload.visibility);
        if (!['public', 'unlisted', 'private'].includes(visibility)) {
          return NextResponse.json({ error: 'Invalid visibility' }, { status: 400 });
        }
        patch.visibility = visibility;
      }
      if (payload.tagline != null) patch.tagline = String(payload.tagline).slice(0, 200);
      if (Object.keys(patch).length <= 1) {
        return NextResponse.json({ error: 'No listing fields to update' }, { status: 400 });
      }
      const { data, error } = await supabaseAdmin
        .from('marketplace_listings')
        .update(patch)
        .eq('id', id)
        .select('*')
        .maybeSingle();
      if (error || !data) {
        return NextResponse.json({ error: 'Listing update failed' }, { status: 503 });
      }
      await logActivity('marketplace_listing_update', `Updated listing ${id}`, { id, patch });
      return NextResponse.json({ ok: true, listing: data });
    }

    if (action === 'list-reseller-brands') {
      const { data, error } = await supabaseAdmin
        .from('resellers')
        .select(
          'id, company_name, status, brand_logo_url, brand_support_email, brand_primary_color, brand_tagline, brand_website_url, user_id, created_at'
        )
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) {
        return NextResponse.json({ error: 'Unable to load reseller brands' }, { status: 503 });
      }
      return NextResponse.json({ ok: true, brands: data || [] });
    }

    if (action === 'marketplace-create-private-offer') {
      const { createPrivateOffer } = await import('@/lib/marketplace');
      const planId = String(payload.planId || payload.plan_id || '');
      if (!planId) return NextResponse.json({ error: 'planId required' }, { status: 400 });
      const amountPaise = Number(payload.amountPaise ?? payload.amount_paise);
      if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
        return NextResponse.json({ error: 'amountPaise required' }, { status: 400 });
      }
      const result = await createPrivateOffer(supabaseAdmin, {
        planId,
        amountPaise,
        listingId: payload.listingId || payload.listing_id || null,
        buyerUserId: payload.buyerUserId || payload.buyer_user_id || null,
        buyerOrgId: payload.buyerOrgId || payload.buyer_org_id || null,
        terms: payload.terms ? String(payload.terms) : null,
        createdBy: user.id,
        notes: payload.notes ? String(payload.notes) : null,
      });
      await logActivity('marketplace_private_offer', `Offer for ${planId}`, {
        offerId: result.offer.id,
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === 'oss-upsert-integration') {
      const provider = String(payload.provider || '');
      const name = String(payload.name || 'primary');
      const base_url = String(payload.base_url || payload.baseUrl || '').trim();
      if (!provider || !base_url) {
        return NextResponse.json({ error: 'provider and base_url required' }, { status: 400 });
      }
      const row: Record<string, unknown> = {
        provider,
        name,
        base_url,
        status: 'configured',
        auth_mode: String(payload.auth_mode || 'api_key'),
        username: payload.username ? String(payload.username) : null,
        updated_at: new Date().toISOString(),
      };
      if (payload.api_key) row.api_key_cipher = String(payload.api_key);
      if (payload.password) row.password_cipher = String(payload.password);
      const { data, error } = await supabaseAdmin
        .from('oss_integrations')
        .upsert(row, { onConflict: 'provider,name' })
        .select(
          'id, provider, name, base_url, status, auth_mode, username, updated_at'
        )
        .single();
      if (error || !data) {
        return NextResponse.json({ error: error?.message || 'Upsert failed' }, { status: 500 });
      }
      await logActivity('oss_integration_upsert', `${provider}/${name}`, { id: data.id });
      return NextResponse.json({ ok: true, integration: data });
    }

    if (action === 'oss-health') {
      const id = String(payload.id || '');
      if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
      const { data: row, error } = await supabaseAdmin
        .from('oss_integrations')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (error || !row) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      const { getOssAdapter } = await import('@/lib/opensource');
      const health = await getOssAdapter(row as never).health();
      await supabaseAdmin
        .from('oss_integrations')
        .update({
          last_health_at: health.checkedAt,
          last_health_ok: health.ok,
          last_health_detail: health.detail,
          status: health.ok ? 'online' : 'degraded',
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);
      return NextResponse.json({ ok: true, health });
    }

    if (action === 'issue-referral-code') {
      const { ensureReferralCode } = await import('@/lib/growth/referrals');
      const targetUserId = String(payload.userId || payload.user_id || '');
      if (!targetUserId) return NextResponse.json({ error: 'userId required' }, { status: 400 });
      try {
        const issued = await ensureReferralCode(supabaseAdmin, targetUserId);
        await logActivity('referral_code_issued', `Issued ${issued.code}`, { userId: targetUserId });
        return NextResponse.json({ ok: true, ...issued });
      } catch {
        return NextResponse.json({ error: 'Unable to issue referral code' }, { status: 400 });
      }
    }

    if (action === 'retry-mail-outbox') {
      const outboxId = String(payload.outboxId || payload.id || '');
      if (!outboxId) return NextResponse.json({ error: 'outboxId required' }, { status: 400 });
      const { retryOutboxMessage } = await import('@/lib/mail/outbox');
      const result = await retryOutboxMessage(outboxId);
      if (!result.ok) return NextResponse.json({ error: result.error || 'Retry failed', status: result.status }, { status: 400 });
      await logActivity('mail_retry', `Retried outbox ${outboxId}`, { outboxId });
      return NextResponse.json({ ok: true, status: result.status });
    }

    if (action === 'drain-mail-outbox') {
      const { drainMailOutbox } = await import('@/lib/mail/outbox');
      const result = await drainMailOutbox(50);
      await logActivity('mail_drain', `Drained outbox scanned=${result.scanned}`, result);
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === 'send-test-mail') {
      const to = String(payload.to || user.email || '').trim().toLowerCase();
      if (!to.includes('@')) return NextResponse.json({ error: 'Recipient email required' }, { status: 400 });
      const { emitMailEvent } = await import('@/lib/mail');
      const result = await emitMailEvent('offer_notice', {
        to,
        subject: 'VaultHost mail delivery test',
        message: 'This is a delivery test from the admin Email desk. If you received it, app mail is working.',
      });
      await logActivity('mail_test', `Test mail to ${to}`, { sent: result.sent });
      if (!result.sent) {
        return NextResponse.json(
          { error: result.error || 'Test mail was not sent. Check SMTP and the outbox.', ...result },
          { status: 400 }
        );
      }
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === 'suppress-mail-recipient') {
      const email = String(payload.email || '').trim().toLowerCase();
      if (!email.includes('@')) return NextResponse.json({ error: 'email required' }, { status: 400 });
      const { error } = await supabaseAdmin.from('mail_suppressions').upsert({
        email,
        reason: String(payload.reason || 'manual'),
      });
      if (error) return NextResponse.json({ error: 'Could not suppress recipient' }, { status: 400 });
      await logActivity('mail_suppress', `Suppressed ${email}`, { email });
      return NextResponse.json({ ok: true });
    }

    if (action === 'staff-session') {
      const { permissionsForRole } = await import('@/lib/billing/adminPrivilege');
      return NextResponse.json({
        email: user.email || null,
        role: staffRole,
        permissions: [...permissionsForRole(staffRole)],
      });
    }

    if (action === 'list-admin-notifications') {
      const { syncAdminNotificationsThrottled } = await import('@/lib/admin/notifications');
      await syncAdminNotificationsThrottled(supabaseAdmin, user.id, async (drafts) => {
        const ticketIds = drafts
          .filter((row) => row.type === 'sla_breach')
          .slice(0, 10)
          .map((row) => String(row.event_key || '').replace(/^ops\.sla\./, ''));
        if (!ticketIds.length) return;
        const { publishBusEvent } = await import('@/lib/bus/eventBus');
        const since = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString();
        const { data: recent, error: recentErr } = await supabaseAdmin
          .from('platform_bus_events')
          .select('record_id')
          .eq('event_type', 'ops.sla_breach')
          .in('record_id', ticketIds)
          .gte('created_at', since);
        if (recentErr) return;
        const seen = new Set((recent || []).map((row: { record_id?: string }) => String(row.record_id)));
        for (const ticketId of ticketIds) {
          if (seen.has(ticketId)) continue;
          await publishBusEvent(supabaseAdmin, {
            channel: 'ops.ticket',
            eventType: 'ops.sla_breach',
            modelId: 'helpdesk.ticket',
            recordId: ticketId,
            payload: { ticketId, ticket_id: ticketId },
          });
        }
      });
      const { data, error } = await supabaseAdmin
        .from('admin_notifications')
        .select('id, category, type, title, message, severity, href, read, dismissed, created_at')
        .eq('user_id', user.id)
        .eq('dismissed', false)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) return NextResponse.json({ error: 'Notifications could not be loaded' }, { status: 503 });
      const rows = data || [];
      return NextResponse.json({
        notifications: rows,
        unreadCount: rows.filter((row: { read?: boolean }) => !row.read).length,
      });
    }

    if (action === 'mark-admin-notification') {
      const patch = { read: true, read_at: new Date().toISOString() };
      let query = supabaseAdmin.from('admin_notifications').update(patch).eq('user_id', user.id);
      if (payload.all !== true) {
        const id = String(payload.id || '');
        if (!id) return NextResponse.json({ error: 'Notification id is required' }, { status: 400 });
        query = query.eq('id', id);
      }
      const { error } = await query;
      if (error) return NextResponse.json({ error: 'Notification could not be updated' }, { status: 503 });
      return NextResponse.json({ ok: true });
    }

    if (action === 'dismiss-admin-notification') {
      const id = String(payload.id || '');
      if (!id) return NextResponse.json({ error: 'Notification id is required' }, { status: 400 });
      const { error } = await supabaseAdmin
        .from('admin_notifications')
        .update({ dismissed: true, read: true, read_at: new Date().toISOString() })
        .eq('user_id', user.id)
        .eq('id', id);
      if (error) return NextResponse.json({ error: 'Notification could not be dismissed' }, { status: 503 });
      return NextResponse.json({ ok: true });
    }

    if (action === 'list-plan-revisions') {
      const planId = String(payload.planId || payload.id || '');
      let query = supabaseAdmin
        .from('hosting_plan_revisions')
        .select('id, plan_id, snapshot, actor_email, created_at')
        .order('created_at', { ascending: false })
        .limit(40);
      if (planId) query = query.eq('plan_id', planId);
      const { data, error } = await query;
      if (error) return NextResponse.json({ error: 'Plan revisions could not be loaded' }, { status: 503 });
      return NextResponse.json({ data: data || [] });
    }

    if (action === 'preview-mail-template') {
      const event = String(payload.event || payload.template || '');
      const { MAIL_EVENTS } = await import('@/lib/mail/events');
      if (!(event in MAIL_EVENTS)) {
        return NextResponse.json({ error: 'Unknown mail template' }, { status: 400 });
      }
      const { renderMailWithOverrides } = await import('@/lib/mail/templateOverrides');
      const rendered = await renderMailWithOverrides(event as keyof typeof MAIL_EVENTS, {
        to: 'preview@example.com',
        orderId: 'ORD-PREVIEW',
        invoiceId: 'INV-PREVIEW',
        serviceId: 'SVC-PREVIEW',
        ticketId: 'TKT-PREVIEW',
        planName: 'VaultHost plan',
        subject: String(payload.subject || 'Preview subject'),
        name: 'Preview customer',
        email: 'preview@example.com',
        message: String(payload.message || 'This is a preview of the operational message body.'),
        hostname: 'server.example',
        href: '/portal/',
        daysLeft: 7,
        quoteNumber: 'Q-PREVIEW',
        totalInr: `₹${Math.round((PLAN_MAP['vps-standard']?.price_monthly_paise || 0) / 100).toLocaleString('en-IN')}`,
      }, supabaseAdmin);
      const { data: override } = await supabaseAdmin
        .from('mail_template_overrides')
        .select('event_id, subject, body_html, body_text, updated_at')
        .eq('event_id', event)
        .maybeSingle();
      return NextResponse.json({ ok: true, event, override: override || null, ...rendered });
    }

    if (action === 'save-mail-template') {
      const event = String(payload.event || payload.eventId || '');
      const { MAIL_EVENTS } = await import('@/lib/mail/events');
      if (!(event in MAIL_EVENTS)) {
        return NextResponse.json({ error: 'Unknown mail template' }, { status: 400 });
      }
      const subject = String(payload.subject || '').trim();
      const bodyHtml = String(payload.bodyHtml || payload.body_html || '');
      const bodyText = String(payload.bodyText || payload.body_text || '');
      if (subject.length < 2) return NextResponse.json({ error: 'Subject is required' }, { status: 400 });
      const { error } = await supabaseAdmin.from('mail_template_overrides').upsert({
        event_id: event,
        subject,
        body_html: bodyHtml,
        body_text: bodyText,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      });
      if (error) return NextResponse.json({ error: 'Template could not be saved' }, { status: 503 });
      await logActivity('mail_template_saved', `Saved mail template ${event}`, { event });
      const { publishBusEvent } = await import('@/lib/bus/eventBus');
      await publishBusEvent(supabaseAdmin, {
        channel: 'mail.template',
        eventType: 'template.saved',
        modelId: 'mail.template',
        recordId: event,
        actorUserId: user.id,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === 'reset-mail-template') {
      const event = String(payload.event || payload.eventId || '');
      if (!event) return NextResponse.json({ error: 'event required' }, { status: 400 });
      const { error } = await supabaseAdmin.from('mail_template_overrides').delete().eq('event_id', event);
      if (error) return NextResponse.json({ error: 'Template could not be reset' }, { status: 503 });
      await logActivity('mail_template_reset', `Reset mail template ${event}`, { event });
      return NextResponse.json({ ok: true });
    }

    if (action === 'send-staff-mail') {
      const { emitStaffNotice } = await import('@/lib/mail');
      const result = await emitStaffNotice({
        to: String(payload.to || ''),
        subject: String(payload.subject || ''),
        message: String(payload.message || ''),
      });
      await logActivity('mail_staff_send', `Staff mail to ${String(payload.to || '')}`, {
        sent: result.sent,
        outboxId: result.outboxId || null,
      });
      if (!result.sent) {
        return NextResponse.json(
          { error: result.error || 'Staff mail was not sent. Check SMTP, suppression, and the outbox.', ...result },
          { status: 400 }
        );
      }
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === 'unsuppress-mail-recipient') {
      const email = String(payload.email || '').trim().toLowerCase();
      if (!email.includes('@')) return NextResponse.json({ error: 'email required' }, { status: 400 });
      const { error } = await supabaseAdmin.from('mail_suppressions').delete().eq('email', email);
      if (error) return NextResponse.json({ error: 'Could not lift suppression' }, { status: 400 });
      await logActivity('mail_unsuppress', `Lifted suppression for ${email}`, { email });
      return NextResponse.json({ ok: true });
    }

    if (action === 'credit-referral-reward') {
      const { creditReferralReward } = await import('@/lib/growth/referrals');
      const rewardId = String(payload.rewardId || payload.reward_id || '');
      if (!rewardId) return NextResponse.json({ error: 'rewardId required' }, { status: 400 });
      const result = await creditReferralReward(supabaseAdmin, rewardId);
      if (!result.ok) return NextResponse.json({ error: result.error || 'Failed' }, { status: 400 });
      await logActivity('referral_reward_credited', `Credited ${rewardId}`, { rewardId });
      return NextResponse.json({ ok: true });
    }

    if (action === 'update-sales-quote') {
      const { updateSalesQuoteStatus } = await import('@/lib/billing/salesQuotes');
      const quoteId = String(payload.quoteId || payload.quote_id || '');
      const status = String(payload.status || '');
      if (!quoteId || !status) {
        return NextResponse.json({ error: 'quoteId and status required' }, { status: 400 });
      }
      try {
        const quote = await updateSalesQuoteStatus(supabaseAdmin, quoteId, status as never, {
          checkoutOrderId: payload.checkoutOrderId || payload.checkout_order_id,
        });
        await logActivity('sales_quote_updated', `Quote ${quote.quote_number} → ${status}`, {
          quoteId,
        });
        const { publishBusEvent } = await import('@/lib/bus/eventBus');
        await publishBusEvent(supabaseAdmin, {
          channel: 'sale.quote',
          eventType: `quote.${status}`,
          modelId: 'sale.quote',
          recordId: quoteId,
          actorUserId: user.id,
          payload: { quoteNumber: quote.quote_number, status },
        });
        return NextResponse.json({ ok: true, quote });
      } catch (quoteErr) {
        const message = quoteErr instanceof Error ? quoteErr.message : 'Quote update failed';
        return NextResponse.json({ error: message }, { status: 400 });
      }
    }

    if (action === 'get-sales-quote') {
      const { loadSalesQuoteBundle } = await import('@/lib/billing/salesQuotes');
      const quoteId = String(payload.quoteId || payload.quote_id || '');
      if (!quoteId) return NextResponse.json({ error: 'quoteId required' }, { status: 400 });
      try {
        const bundle = await loadSalesQuoteBundle(supabaseAdmin, quoteId);
        return NextResponse.json({ ok: true, ...bundle });
      } catch (quoteErr) {
        const message = quoteErr instanceof Error ? quoteErr.message : 'Quote could not be loaded';
        return NextResponse.json({ error: message }, { status: 404 });
      }
    }

    if (action === 'edit-sales-quote') {
      const { editSalesQuote } = await import('@/lib/billing/salesQuotes');
      const quoteId = String(payload.quoteId || payload.quote_id || '');
      if (!quoteId) return NextResponse.json({ error: 'quoteId required' }, { status: 400 });
      try {
        const quote = await editSalesQuote(supabaseAdmin, quoteId, {
          notes: payload.notes !== undefined ? String(payload.notes || '') : undefined,
          discountPaise: payload.discountPaise != null ? Number(payload.discountPaise) : payload.discountInr != null ? Math.round(Number(payload.discountInr) * 100) : undefined,
          billingCountry: payload.billingCountry || payload.billing_country || undefined,
          buyerGstin: payload.buyerGstin || payload.buyer_gstin || undefined,
          customerEmail: payload.customerEmail !== undefined ? String(payload.customerEmail || '') : undefined,
          customerName: payload.customerName !== undefined ? String(payload.customerName || '') : undefined,
          validDays: payload.validDays != null ? Number(payload.validDays) : undefined,
          lines: Array.isArray(payload.lines) ? (payload.lines as never) : undefined,
          actorEmail: user.email,
        });
        await logActivity('sales_quote_edited', `Edited quote ${quote.quote_number} v${quote.version}`, { quoteId });
        const { publishBusEvent } = await import('@/lib/bus/eventBus');
        await publishBusEvent(supabaseAdmin, {
          channel: 'sale.quote',
          eventType: 'quote.edited',
          modelId: 'sale.quote',
          recordId: quoteId,
          actorUserId: user.id,
        });
        return NextResponse.json({ ok: true, quote });
      } catch (quoteErr) {
        const message = quoteErr instanceof Error ? quoteErr.message : 'Quote edit failed';
        return NextResponse.json({ error: message }, { status: 400 });
      }
    }

    if (action === 'send-sales-quote') {
      const { loadSalesQuoteBundle, quoteCheckoutHref, updateSalesQuoteStatus } = await import('@/lib/billing/salesQuotes');
      const quoteId = String(payload.quoteId || payload.quote_id || '');
      if (!quoteId) return NextResponse.json({ error: 'quoteId required' }, { status: 400 });
      try {
        const bundle = await loadSalesQuoteBundle(supabaseAdmin, quoteId);
        const quote = bundle.quote as Record<string, unknown>;
        let email = String(payload.email || quote.customer_email || '').trim().toLowerCase();
        if (!email && quote.user_id) {
          const { withPgClient } = await import('@/lib/db/pgFallback');
          email = (await withPgClient(async (client) => {
            const res = await client.query(`SELECT email FROM auth.users WHERE id = $1::uuid LIMIT 1`, [quote.user_id]);
            return res.rows?.[0]?.email as string | undefined;
          }).catch(() => undefined)) || '';
        }
        if (!email.includes('@')) {
          return NextResponse.json({ error: 'A customer email is required to send this quote' }, { status: 400 });
        }
        const checkoutHref = quoteCheckoutHref(quote as { plan_id?: string; billing_cycle?: string; id?: string });
        const site = publishedSiteOrigin();
        const { emitMailEvent } = await import('@/lib/mail');
        const sent = await emitMailEvent('quote_sent', {
          to: email,
          subject: `Quote ${String(quote.quote_number || '')}`,
          quoteNumber: String(quote.quote_number || ''),
          totalInr: `₹${(Number(quote.total_paise || 0) / 100).toLocaleString('en-IN')}`,
          planName: String(quote.plan_id || ''),
          href: `${site}${checkoutHref}`,
          message: quote.notes ? String(quote.notes) : undefined,
        });
        if (!sent.sent) {
          return NextResponse.json({ error: sent.error || 'Quote email was not sent. Check SMTP and the outbox.' }, { status: 400 });
        }
        const updated = String(quote.status) === 'draft'
          ? await updateSalesQuoteStatus(supabaseAdmin, quoteId, 'sent')
          : quote;
        await logActivity('sales_quote_sent', `Sent quote ${String(quote.quote_number)} to ${email}`, { quoteId, email });
        const { publishBusEvent } = await import('@/lib/bus/eventBus');
        await publishBusEvent(supabaseAdmin, {
          channel: 'sale.quote',
          eventType: 'quote.sent',
          modelId: 'sale.quote',
          recordId: quoteId,
          actorUserId: user.id,
          payload: { email },
        });
        return NextResponse.json({ ok: true, quote: updated, mailed: true });
      } catch (quoteErr) {
        const message = quoteErr instanceof Error ? quoteErr.message : 'Quote send failed';
        return NextResponse.json({ error: message }, { status: 400 });
      }
    }

    if (action === 'download-sales-quote-pdf') {
      const { loadSalesQuoteBundle, quoteDocumentLines } = await import('@/lib/billing/salesQuotes');
      const { buildQuotePdf } = await import('@/lib/billing/quotePdf');
      const quoteId = String(payload.quoteId || payload.quote_id || '');
      if (!quoteId) return NextResponse.json({ error: 'quoteId required' }, { status: 400 });
      try {
        const bundle = await loadSalesQuoteBundle(supabaseAdmin, quoteId);
        const quote = bundle.quote as Record<string, unknown>;
        const pdf = buildQuotePdf({
          title: `Quote ${String(quote.quote_number || '')}`,
          lines: quoteDocumentLines({ quote, lines: bundle.lines }),
        });
        return NextResponse.json({
          ok: true,
          filename: `${String(quote.quote_number || 'quote')}.pdf`,
          pdfBase64: pdf.toString('base64'),
        });
      } catch (quoteErr) {
        const message = quoteErr instanceof Error ? quoteErr.message : 'PDF could not be generated';
        return NextResponse.json({ error: message }, { status: 400 });
      }
    }

    if (action === 'burn-retainer-hours') {
      const { burnRetainerHours, ensureRetainerLedger } = await import('@/lib/billing/retainerHours');
      let ledgerId = String(payload.ledgerId || payload.ledger_id || '');
      if (!ledgerId && payload.userId && payload.planId) {
        const opened = await ensureRetainerLedger(supabaseAdmin, {
          userId: String(payload.userId),
          planId: String(payload.planId),
          serviceId: payload.serviceId || null,
        });
        ledgerId = opened?.id || '';
      }
      if (!ledgerId) return NextResponse.json({ error: 'ledgerId required' }, { status: 400 });
      const result = await burnRetainerHours(supabaseAdmin, {
        ledgerId,
        hours: Number(payload.hours),
        note: payload.note ? String(payload.note) : undefined,
        createdBy: user.id,
        ticketId: payload.ticketId || null,
      });
      await logActivity('retainer_hours_burned', `Burned ${payload.hours}h on ${ledgerId}`, result);
      return NextResponse.json({ ok: true, ...result, ledgerId });
    }

    if (action === 'list-retainer-ledgers') {
      const userId = String(payload.userId || payload.user_id || '');
      const { listUserRetainerLedgers, listOpenRetainerLedgers } = await import('@/lib/billing/retainerHours');
      const ledgers = userId
        ? await listUserRetainerLedgers(supabaseAdmin, userId)
        : await listOpenRetainerLedgers(supabaseAdmin);
      return NextResponse.json({ ok: true, ledgers, scope: userId ? 'user' : 'fleet' });
    }

    if (action === 'create-renewal-payment-links') {
      const { createRenewalPaymentLinks } = await import('@/lib/billing/renewalPaymentLinks');
      const result = await createRenewalPaymentLinks(supabaseAdmin, {
        maxDays: Number(payload.maxDays || 3),
        limit: Number(payload.limit || 40),
      });
      await logActivity(
        'renewal_payment_links',
        `Created ${result.created} renewal payment links`,
        result
      );
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === 'run-meter-collectors') {
      const result = await runHourlyMeterCollectors(supabaseAdmin as never);
      await logActivity('meter_collect', 'Hourly meter collectors ran', {
        storageTicks: result.storageTicks,
        tunnelTicks: result.tunnelTicks,
        failed: result.failed,
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === 'list-usage-summary') {
      const limit = Math.min(Number(payload.limit || 100), 500);
      const days = Math.min(Math.max(Number(payload.days || 30), 1), 365);
      const productType = typeof payload.productType === 'string' ? payload.productType.trim() : '';
      const { sanitizeAdminSearch, isUuidLike } = await import('@/lib/admin/ops-search');
      const { ilikeOr } = await import('@/lib/admin/listQuery');
      const search = sanitizeAdminSearch(payload.q).toLowerCase();
      const since = new Date();
      since.setUTCDate(since.getUTCDate() - days);
      let usageQuery = supabaseAdmin
        .from('usage_records')
        .select(
          'id, user_id, product_type, quantity, unit, unit_price_paise, amount_paise, invoiced, billing_period_start, created_at'
        )
        .gte('created_at', since.toISOString())
        .order('created_at', { ascending: false })
        .limit(limit);
      if (productType && productType !== 'all' && /^[a-z0-9_]{1,40}$/i.test(productType)) {
        usageQuery = usageQuery.eq('product_type', productType);
      }
      if (search) {
        usageQuery = isUuidLike(search)
          ? usageQuery.or(`id.eq.${search},user_id.eq.${search}`)
          : usageQuery.or(ilikeOr(['product_type', 'unit'], search));
      }
      const { data: rows, error: usageErr } = await usageQuery;
      if (usageErr) {
        return NextResponse.json({ error: 'Unable to load usage records' }, { status: 503 });
      }
      const filtered = (rows || []).filter((r) => {
        if (!search) return true;
        const hay = [r.product_type, r.unit, r.user_id, r.id].map((v) => String(v || '').toLowerCase()).join(' ');
        return hay.includes(search);
      });
      const unbilled = filtered.filter((r) => !r.invoiced);
      const unbilledPaise = unbilled.reduce((s, r) => s + Number(r.amount_paise || 0), 0);
      const totalPaise = filtered.reduce((s, r) => s + Number(r.amount_paise || 0), 0);
      return NextResponse.json({
        ok: true,
        rows: filtered,
        summary: {
          shown: filtered.length,
          days,
          totalPaiseInPage: totalPaise,
          unbilledInPage: unbilled.length,
          unbilledPaiseInPage: unbilledPaise,
        },
      });
    }

    if (action === 'list-orchestration-jobs') {
      const limit = Math.min(Number(payload.limit || 100), 1000);
      const state = payload.state ? String(payload.state) : null;
      let q = supabaseAdmin
        .from('orchestration_jobs')
        .select(
          'id, job_type, state, attempts, max_attempts, next_run_at, idempotency_key, last_error, payload, step_checkpoint, created_at, updated_at'
        )
        .order('updated_at', { ascending: false })
        .limit(limit);
      if (state) q = q.eq('state', state);
      const { data, error: jobsErr } = await q;
      if (jobsErr) {
        return NextResponse.json({ error: 'Unable to load orchestration jobs' }, { status: 503 });
      }
      return NextResponse.json({ ok: true, jobs: data || [] });
    }

    if (action === 'process-orchestration-batch') {
      const { processOrchestrationBatch, processOrchestrationJob } = await import('@/lib/modules/orchestration/postClaimWorker');
      const jobId = String(payload.jobId || payload.job_id || '').trim();
      if (jobId) {
        const result = await processOrchestrationJob(supabaseAdmin, jobId);
        if (!result.ok) {
          return NextResponse.json({ error: result.error || 'Retry failed' }, { status: 409 });
        }
        await logActivity('orchestration_batch', `Retried orchestration job ${jobId}`, {
          processed: result.processed,
          jobId,
        });
        return NextResponse.json({ ok: true, processed: result.processed, jobId });
      }
      const limit = Math.min(Number(payload.limit || 5), 25);
      const processed = await processOrchestrationBatch(supabaseAdmin, limit);
      await logActivity('orchestration_batch', `Processed ${processed} orchestration jobs`, {
        processed,
        limit,
        jobId: null,
      });
      return NextResponse.json({ ok: true, processed, limit, jobId: null });
    }

    if (action === 'run-renewal-reminders') {
      const { runRenewalReminderCollector } = await import('@/lib/notifications');
      const result = await runRenewalReminderCollector(supabaseAdmin);
      const { drainMailOutbox } = await import('@/lib/mail/outbox');
      const mail = await drainMailOutbox(50);
      await logActivity('renewal_reminders', 'Renewal reminder collector ran', { ...result, mail });
      return NextResponse.json({ ok: true, ...result, mail });
    }

    if (action === 'expire-due-subscriptions') {
      const { expireDueSubscriptions } = await import('@/lib/billing/expireSubscriptions');
      const result = await expireDueSubscriptions(supabaseAdmin);
      await logActivity('expire_due_subscriptions', 'Period-end expiry collector ran', result);
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === 'publish-offer') {
      const title = String(payload.title || '').trim();
      const body = String(payload.body || payload.message || '').trim();
      if (title.length < 4 || body.length < 8) {
        return NextResponse.json(
          { error: 'title and body required (min lengths 4 / 8)' },
          { status: 400 }
        );
      }
      const { publishPlatformOffer } = await import('@/lib/notifications');
      const result = await publishPlatformOffer(supabaseAdmin, {
        title,
        body,
        href: payload.href ? String(payload.href) : '/vaulthost/pricing',
        endsAt: payload.ends_at || payload.endsAt || null,
        createdBy: user?.id || null,
        limit: payload.limit ? Number(payload.limit) : 200,
      });
      await logActivity('publish_offer', `Offer published: ${title}`, result);
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === 'deliver-credentials') {
      const serviceId = String(payload.serviceId || payload.service_id || '');
      if (!serviceId) {
        return NextResponse.json({ error: 'serviceId required' }, { status: 400 });
      }
      const { buildGuacamoleLaunchUrl } = await import('@/lib/console/guacamole');
      const { data: existingService } = await supabaseAdmin
        .from('hosting_services')
        .select('id,user_id,order_id,plan_name,hostname,ip_address,username,ssh_port,web_console_url,control_panel_url,specs_json,access_endpoints')
        .eq('id', serviceId)
        .maybeSingle();
      const { normalizeSavedConsoleUrl } = await import('@/lib/console/guacamole');
      const savedConsoleUrl = normalizeSavedConsoleUrl(
        payload.web_console_url || payload.guacamole_url || existingService?.web_console_url,
      );
      const guacUrl = buildGuacamoleLaunchUrl({
        absoluteUrl: savedConsoleUrl,
        connectionId: payload.guacamole_connection_id || payload.guacamole_connection,
      });
      const updates: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
        setup_status: 'ready',
        status: 'active',
        provisioning_mode: payload.provisioning_mode || 'manual',
      };
      for (const key of [
        'ip_address',
        'ipv6_address',
        'hostname',
        'domain',
        'username',
        'password',
        'ssh_port',
        'ssh_public_key',
        'web_console_url',
        'control_panel_url',
        'os_template',
        'manual_setup_notes',
        'access_endpoints',
        'node_id',
        'adapter',
      ] as const) {
        if (payload[key] !== undefined) updates[key] = payload[key];
      }
      const { consoleCredentialUpdates } = await import('@/lib/console/accessFields');
      Object.assign(updates, consoleCredentialUpdates(payload));
      if (payload.web_console_url !== undefined) {
        updates.web_console_url = savedConsoleUrl || guacUrl;
      } else if (guacUrl && !existingService?.web_console_url) {
        updates.web_console_url = guacUrl;
      }
      const priorSpecs =
        existingService?.specs_json && typeof existingService.specs_json === 'object'
          ? (existingService.specs_json as Record<string, unknown>)
          : {};
      if (payload.guacamole_connection_id || payload.guacamole_connection || guacUrl) {
        updates.specs_json = {
          ...priorSpecs,
          ...(payload.guacamole_connection_id
            ? { guacamole_connection_id: String(payload.guacamole_connection_id) }
            : {}),
          ...(payload.guacamole_connection
            ? { guacamole_connection: String(payload.guacamole_connection) }
            : {}),
          ...(guacUrl ? { guacamole_url: guacUrl } : {}),
        };
      }
      const consoleUrl = (updates.web_console_url as string) || guacUrl || null;
      if (updates.ip_address && updates.username) {
        const port = Number(updates.ssh_port || 22) || 22;
        const endpoints =
          typeof updates.access_endpoints === 'object' && updates.access_endpoints
            ? { ...(updates.access_endpoints as object) }
            : {};
        updates.access_endpoints = {
          ...endpoints,
          ssh: `ssh ${updates.username}@${updates.ip_address} -p ${port}`,
          ...(consoleUrl ? { web_console: consoleUrl, guacamole: consoleUrl } : {}),
          ...(updates.control_panel_url ? { control_panel: updates.control_panel_url } : {}),
        };
      } else if (consoleUrl) {
        const endpoints =
          typeof updates.access_endpoints === 'object' && updates.access_endpoints
            ? { ...(updates.access_endpoints as object) }
            : {};
        updates.access_endpoints = {
          ...endpoints,
          web_console: consoleUrl,
          guacamole: consoleUrl,
          ...(updates.control_panel_url ? { control_panel: updates.control_panel_url } : {}),
        };
      }
      const { SERVICES_STAFF_SELECT, staffSafeServiceRow } = await import('@/lib/admin/servicesDesk');
      const { data: updated, error } = await supabaseAdmin
        .from('hosting_services')
        .update(updates)
        .eq('id', serviceId)
        .select(SERVICES_STAFF_SELECT)
        .single();
      if (error) {
        if (isPostgrestUnavailable(error)) {
          await pgUpsertRow(
            'hosting_services',
            { id: serviceId, ...updates },
            'id'
          );
        } else {
          throw error;
        }
      }
      if (payload.order_id || updated?.order_id) {
        await supabaseAdmin
          .from('hosting_orders')
          .update({ status: 'active', updated_at: new Date().toISOString() })
          .eq('id', payload.order_id || updated?.order_id);
      }
      await logActivity('credential_delivery', `Credentials delivered for service ${serviceId}`, {
        service_id: serviceId,
      });

      const ownerId = updated?.user_id || existingService?.user_id || payload.user_id;
      if (ownerId) {
        const { data: owner } = await supabaseAdmin.auth.admin.getUserById(String(ownerId));
        const to = owner?.user?.email;
        const planLabel = String(
          updated?.plan_name || existingService?.plan_name || payload.plan_name || 'VaultHost service'
        );
        if (to) {
          const { emitMailEvent } = await import('@/lib/mail');
          void emitMailEvent('credentials_delivered', {
            to,
            serviceId,
            orderId: String(payload.order_id || updated?.order_id || existingService?.order_id || ''),
            planName: planLabel,
            hostname: String(updates.hostname || updated?.hostname || existingService?.hostname || ''),
            ipAddress:
              (updates.ip_address as string) || updated?.ip_address || existingService?.ip_address || null,
            username:
              (updates.username as string) || existingService?.username || null,
            sshPort:
              Number(updates.ssh_port || updated?.ssh_port || existingService?.ssh_port || 22) || 22,
            webConsoleUrl: consoleUrl,
            guacamoleUrl: consoleUrl,
            controlPanelUrl:
              (updates.control_panel_url as string) ||
              updated?.control_panel_url ||
              existingService?.control_panel_url ||
              null,
          });
        }
        const { notifyUser } = await import('@/lib/notifications');
        void notifyUser({
          userId: String(ownerId),
          type: 'billing',
          title: 'Service ready',
          message: `${planLabel} credentials are available in your portal.`,
          severity: 'success',
          href: `/portal/service/${serviceId}`,
          relatedType: 'service',
          relatedId: serviceId,
        });
      }

      return NextResponse.json({
        ok: true,
        service: staffSafeServiceRow(
          (updated || { id: serviceId, ...updates }) as Record<string, unknown>,
        ),
      });
    }

    if (action === 'reveal-service-credentials') {
      const { isUuid, mapRevealedCredentials, SERVICES_REVEAL_SELECT } = await import('@/lib/admin/servicesDesk');
      const serviceId = String(payload.serviceId || payload.service_id || '').trim();
      if (!serviceId || !isUuid(serviceId)) {
        return NextResponse.json({ error: 'Valid serviceId required' }, { status: 400 });
      }
      const revealed = await supabaseAdmin
        .from('hosting_services')
        .select(SERVICES_REVEAL_SELECT)
        .eq('id', serviceId)
        .maybeSingle();
      let row: Record<string, unknown> | null = (revealed.data as Record<string, unknown> | null) || null;
      if (revealed.error) {
        if (!isPostgrestUnavailable(revealed.error)) {
          return NextResponse.json({ error: 'Credentials could not be loaded.' }, { status: 503 });
        }
        try {
          row = await pgFindOneByColumn('hosting_services', 'id', serviceId);
        } catch {
          return NextResponse.json({ error: 'Credentials could not be loaded.' }, { status: 503 });
        }
      }
      if (!row) return NextResponse.json({ error: 'Service not found' }, { status: 404 });
      await logActivity('credential_reveal', `Credentials revealed for service ${serviceId}`, {
        service_id: serviceId,
      });
      return NextResponse.json({ data: mapRevealedCredentials(row as Record<string, unknown>) });
    }

    if (action === 'get-user-detail') {
      const userId = String(payload.userId || '');
      if (!userId) return NextResponse.json({ error: 'userId is required' }, { status: 400 });
      const { SERVICES_STAFF_SELECT, staffSafeServiceRows } = await import('@/lib/admin/servicesDesk');

      const { data: authUser, error: getErr } = await supabaseAdmin.auth.admin.getUserById(userId);
      if (getErr || !authUser?.user) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }
      const u = authUser.user;
      const email = u.email || '';

      const [
        ordersRes,
        servicesRes,
        invoicesRes,
        ticketsRes,
        creditNotesRes,
        bindingsRes,
        orgMembersRes,
        resellerLinkRes,
        licensesRes,
        retainersRes,
        walletRes,
      ] = await Promise.all([
        supabaseAdmin
          .from('hosting_orders')
          .select('*')
          .or(`user_id.eq.${userId},user_email.eq.${email}`)
          .order('created_at', { ascending: false })
          .limit(50),
        supabaseAdmin
          .from('hosting_services')
          .select(SERVICES_STAFF_SELECT)
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(50),
        supabaseAdmin
          .from('hosting_invoices')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(50),
        supabaseAdmin
          .from('support_tickets')
          .select('*')
          .or(`user_id.eq.${userId},user_email.eq.${email}`)
          .order('created_at', { ascending: false })
          .limit(50),
        supabaseAdmin
          .from('credit_notes')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(50),
        supabaseAdmin
          .from('iam_bindings')
          .select('*')
          .eq('user_id', userId)
          .limit(50),
        supabaseAdmin
          .from('organization_members')
          .select('*, organizations(*)')
          .eq('user_id', userId)
          .limit(20),
        supabaseAdmin
          .from('reseller_customers')
          .select('*, resellers(*)')
          .eq('customer_user_id', userId)
          .limit(10),
        supabaseAdmin
          .from('module_licenses')
          .select('id, product_id, holder_type, holder_id, tier, status, expires_at, seats, sku_id')
          .eq('holder_id', userId)
          .order('created_at', { ascending: false })
          .limit(40),
        supabaseAdmin
          .from('retainer_hour_ledgers')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(20),
        supabaseAdmin
          .from('credit_balances')
          .select('user_id, balance_paise, lifetime_credited_paise, updated_at')
          .eq('user_id', userId)
          .maybeSingle(),
      ]);

      const orders = ordersRes.data || [];
      const services = staffSafeServiceRows(servicesRes.data);
      const invoices = invoicesRes.data || [];
      const orderTree = orders.map((order: Record<string, unknown>) => {
        const oid = String(order.id || '');
        return {
          ...order,
          services: services.filter((s: Record<string, unknown>) => String(s.order_id || '') === oid),
          invoices: invoices.filter((inv: Record<string, unknown>) => String(inv.order_id || '') === oid),
        };
      });

      const bannedUntil = (u as { banned_until?: string | null }).banned_until;
      const isBanned = Boolean(bannedUntil && new Date(bannedUntil).getTime() > Date.now());

      return NextResponse.json({
        user: {
          user_id: u.id,
          email: u.email,
          email_confirmed_at: u.email_confirmed_at,
          created_at: u.created_at,
          last_sign_in_at: u.last_sign_in_at,
          user_metadata: u.user_metadata || {},
          app_metadata: u.app_metadata || {},
          is_suspended: u.app_metadata?.suspended === true || isBanned,
          banned_until: bannedUntil || null,
          tenant_id: u.app_metadata?.tenant_id || u.app_metadata?.org_id || null,
        },
        profile: (await supabaseAdmin
          .from('user_profiles')
          .select('display_name, phone, country, company')
          .eq('user_id', userId)
          .maybeSingle()).data || null,
        orders,
        services,
        invoices,
        tickets: ticketsRes.data || [],
        credit_notes: creditNotesRes.data || [],
        iam_bindings: bindingsRes.data || [],
        organizations: orgMembersRes.data || [],
        reseller_links: resellerLinkRes.data || [],
        order_tree: orderTree,
        licenses: licensesRes.data || [],
        retainers: retainersRes.data || [],
        wallet: walletRes.data || null,
        seats_held: bindingsRes.data || [],
        seats_granted: await (async () => {
          const { data } = await supabaseAdmin
            .from('iam_bindings')
            .select('*')
            .eq('entity_type', 'customer')
            .eq('entity_id', userId)
            .limit(50);
          return data || [];
        })(),
        activity: await (async () => {
          const { data } = await supabaseAdmin
            .from('admin_activity_log')
            .select('id, type, description, admin_email, metadata, created_at')
            .order('created_at', { ascending: false })
            .limit(200);
          return (data || []).filter((row: { description?: string; metadata?: Record<string, unknown> }) => {
            const meta = row.metadata || {};
            const hay = `${row.description || ''} ${meta.userId || ''} ${meta.user_id || ''} ${meta.target_user_id || ''} ${meta.email || ''}`;
            return hay.includes(userId) || (email && hay.toLowerCase().includes(email.toLowerCase()));
          }).slice(0, 40);
        })(),
      });
    }

    if (action === 'suspend-user' || action === 'unsuspend-user') {
      const userId = String(payload.userId || '');
      if (!userId) return NextResponse.json({ error: 'userId is required' }, { status: 400 });
      if (userId === user.id) {
        return NextResponse.json({ error: 'Cannot suspend your own admin account' }, { status: 400 });
      }

      const suspend = action === 'suspend-user';
      const { data: existing, error: getErr } = await supabaseAdmin.auth.admin.getUserById(userId);
      if (getErr || !existing?.user) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      const nextMeta = {
        ...(existing.user.app_metadata || {}),
        suspended: suspend,
        suspended_at: suspend ? new Date().toISOString() : null,
        suspended_by: suspend ? user.email : null,
      };

      const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        app_metadata: nextMeta,
        ban_duration: suspend ? '876000h' : 'none',
      } as Parameters<typeof supabaseAdmin.auth.admin.updateUserById>[1]);
      if (updErr) throw updErr;

      if (suspend) {
        try {
          await (supabaseAdmin.auth.admin as { signOut?: (id: string, scope?: string) => Promise<unknown> }).signOut?.(
            userId,
            'global'
          );
        } catch {
          // Optional on older GoTrue builds
        }
      }

      await logActivity(suspend ? 'user_suspend' : 'user_unsuspend', `${suspend ? 'Suspended' : 'Unsuspended'} ${existing.user.email}`, {
        userId,
        email: existing.user.email,
      });

      return NextResponse.json({ ok: true, suspended: suspend });
    }

    if (action === 'force-logout-user') {
      const userId = String(payload.userId || '');
      if (!userId) return NextResponse.json({ error: 'userId is required' }, { status: 400 });

      const adminApi = supabaseAdmin.auth.admin as {
        signOut?: (id: string, scope?: string) => Promise<{ error: Error | null }>;
        getUserById: (id: string) => Promise<{ data: { user: { email?: string } | null } }>;
      };
      if (typeof adminApi.signOut !== 'function') {
        return NextResponse.json(
          { error: 'Force logout is not supported by this Auth version' },
          { status: 501 }
        );
      }
      const { error: soErr } = await adminApi.signOut(userId, 'global');
      if (soErr) throw soErr;

      const { data: target } = await adminApi.getUserById(userId);
      await logActivity('user_force_logout', `Forced logout for ${target?.user?.email || userId}`, { userId });
      return NextResponse.json({ ok: true });
    }

    if (action === 'send-password-reset') {
      const userId = String(payload.userId || '');
      const email = String(payload.email || '').trim().toLowerCase();
      if (!userId && !email) {
        return NextResponse.json({ error: 'userId or email is required' }, { status: 400 });
      }

      let targetEmail = email;
      if (userId) {
        const { data: authUser, error: getErr } = await supabaseAdmin.auth.admin.getUserById(userId);
        if (getErr || !authUser?.user?.email) {
          return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }
        targetEmail = authUser.user.email;
      }

      const siteUrl = checkoutReturnOrigin();
      const redirectTo = `${siteUrl}/portal/reset-password/`;
      const supabaseUrl =
        process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://api-gw:8000';
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!anonKey) {
        return NextResponse.json({ error: 'Auth is not configured' }, { status: 500 });
      }
      const recover = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/auth/v1/recover`, {
        method: 'POST',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: targetEmail, redirect_to: redirectTo }),
      });
      if (!recover.ok) {
        return NextResponse.json({ error: 'Password reset mail could not be sent' }, { status: 503 });
      }

      await logActivity('user_password_reset', `Password reset mail requested for ${targetEmail}`, {
        userId: userId || null,
        email: targetEmail,
      });

      return NextResponse.json({
        ok: true,
        message: 'Password reset mail was requested from Auth. Delivery depends on SMTP on the auth service.',
      });
    }

    if (action === 'create-customer-user') {
      const email = String(payload.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json({ error: 'A valid customer email is required' }, { status: 400 });
      }

      const siteUrl = checkoutReturnOrigin();
      const redirectTo = `${siteUrl}/portal/reset-password/`;

      const { data: invited, error: inviteErr } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
        redirectTo,
      });

      if (inviteErr) {
        const message = String(inviteErr.message || '');
        if (/already|registered|exists/i.test(message)) {
          return NextResponse.json({ error: 'That email already has an account' }, { status: 409 });
        }
        const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
          email,
          password: crypto.randomBytes(18).toString('base64url'),
          email_confirm: false,
        });
        if (createErr || !created?.user) {
          return NextResponse.json(
            { error: 'Customer account could not be created. Check Auth SMTP and try again.' },
            { status: 503 }
          );
        }
        await logActivity('user_create', `Created customer ${email}`, { userId: created.user.id, email });
        return NextResponse.json({
          ok: true,
          userId: created.user.id,
          email,
          message: 'Account created. Invite mail depends on Auth SMTP. Send a password reset if they cannot sign in.',
        });
      }

      await logActivity('user_invite', `Invited customer ${email}`, {
        userId: invited?.user?.id,
        email,
      });
      return NextResponse.json({
        ok: true,
        userId: invited?.user?.id || null,
        email,
        message: 'Invite created. Delivery depends on Auth SMTP configuration.',
      });
    }

    if (action === 'update-customer-user') {
      const userId = String(payload.userId || '');
      if (!userId) return NextResponse.json({ error: 'userId is required' }, { status: 400 });
      const { data: existing, error: getErr } = await supabaseAdmin.auth.admin.getUserById(userId);
      if (getErr || !existing?.user) return NextResponse.json({ error: 'User not found' }, { status: 404 });

      const hasName = payload.fullName !== undefined || payload.full_name !== undefined;
      const hasPhone = payload.phone !== undefined;
      const fullName = String(payload.fullName || payload.full_name || '').trim().slice(0, 120);
      const phone = String(payload.phone || '').trim().slice(0, 32);
      const profilePatch: Record<string, string> = {
        ...(hasName ? { display_name: fullName } : {}),
        ...(hasPhone ? { phone } : {}),
        ...(payload.company !== undefined ? { company: String(payload.company || '').trim().slice(0, 160) } : {}),
        ...(payload.country !== undefined ? { country: String(payload.country || '').trim().slice(0, 80) } : {}),
      };
      const nextMeta = {
        ...(existing.user.user_metadata || {}),
        ...(hasName ? { full_name: fullName } : {}),
        ...profilePatch,
      };
      const patch: Record<string, unknown> = { user_metadata: nextMeta };
      if (payload.confirmEmail === true) patch.email_confirm = true;

      const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(userId, patch);
      if (updErr) throw updErr;
      if (Object.keys(profilePatch).length) {
        const { error: profileErr } = await supabaseAdmin
          .from('user_profiles')
          .upsert({ user_id: userId, ...profilePatch, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
        if (profileErr) {
          return NextResponse.json({ error: 'Account updated, but the customer profile could not be saved.' }, { status: 503 });
        }
      }
      await logActivity('user_update', `Updated customer ${existing.user.email}`, {
        userId,
        email: existing.user.email,
        fullName,
        phone,
        confirmEmail: payload.confirmEmail === true,
      });
      return NextResponse.json({ ok: true, userId });
    }

    if (action === 'onboard-customer-user') {
      if (staffRole !== 'master') {
        return NextResponse.json({ error: 'Manual onboarding is limited to master admins' }, { status: 403 });
      }
      const email = String(payload.email || '').trim().toLowerCase();
      const fullName = String(payload.fullName || payload.full_name || '').trim();
      const phone = String(payload.phone || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json({ error: 'A valid customer email is required' }, { status: 400 });
      }
      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email,
        password: crypto.randomBytes(18).toString('base64url'),
        email_confirm: payload.confirmEmail === true,
        user_metadata: {
          ...(fullName ? { full_name: fullName } : {}),
          ...(phone ? { phone } : {}),
        },
      });
      if (createErr || !created?.user) {
        const message = String(createErr?.message || '');
        if (/already|registered|exists/i.test(message)) {
          return NextResponse.json({ error: 'That email already has an account' }, { status: 409 });
        }
        return NextResponse.json({ error: 'Customer account could not be created. Check Auth SMTP and try again.' }, { status: 503 });
      }
      if (payload.sendReset === true) {
        const siteUrl = checkoutReturnOrigin();
        const supabaseUrl =
          process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://api-gw:8000';
        const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
        if (anonKey) {
          await fetch(`${supabaseUrl.replace(/\/+$/, '')}/auth/v1/recover`, {
            method: 'POST',
            headers: {
              apikey: anonKey,
              Authorization: `Bearer ${anonKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              email,
              redirect_to: `${siteUrl}/portal/reset-password/`,
            }),
          });
        }
      }
      await logActivity('user_onboard', `Onboarded customer ${email}`, {
        userId: created.user.id,
        email,
        fullName,
        phone,
        confirmEmail: payload.confirmEmail === true,
        actor: user.email,
      });
      try {
        const { emitMailEvent } = await import('@/lib/mail');
        const site = publishedSiteOrigin();
        await emitMailEvent('account_onboarded', {
          to: email,
          name: fullName || email,
          href: `${site}/portal/reset-password/`,
        });
      } catch {
        /* Auth SMTP still owns recovery mail */
      }
      const { publishBusEvent } = await import('@/lib/bus/eventBus');
      await publishBusEvent(supabaseAdmin, {
        channel: 'res.users',
        eventType: 'user.onboarded',
        modelId: 'res.users',
        recordId: created.user.id,
        actorUserId: user.id,
        payload: { email, mailed: true },
      });
      return NextResponse.json({
        ok: true,
        userId: created.user.id,
        email,
        message: 'Account created. Password reset mail depends on Auth SMTP.',
      });
    }

    if (action === 'correct-customer-identity') {
      if (staffRole !== 'master') {
        return NextResponse.json({ error: 'Identity correction is limited to master admins' }, { status: 403 });
      }
      const userId = String(payload.userId || '').trim();
      if (!userId) return NextResponse.json({ error: 'userId is required' }, { status: 400 });
      const { data: existing, error: getErr } = await supabaseAdmin.auth.admin.getUserById(userId);
      if (getErr || !existing?.user) return NextResponse.json({ error: 'User not found' }, { status: 404 });
      const nextEmail = String(payload.email || '').trim().toLowerCase();
      const fullName = payload.fullName !== undefined ? String(payload.fullName || '').trim() : undefined;
      const phone = payload.phone !== undefined ? String(payload.phone || '').trim() : undefined;
      if (nextEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
        return NextResponse.json({ error: 'A valid email is required' }, { status: 400 });
      }
      const patch: Record<string, unknown> = {
        user_metadata: {
          ...(existing.user.user_metadata || {}),
          ...(fullName !== undefined && fullName ? { full_name: fullName } : {}),
          ...(phone !== undefined && phone ? { phone } : {}),
        },
      };
      if (nextEmail && nextEmail !== String(existing.user.email || '').toLowerCase()) patch.email = nextEmail;
      if (payload.confirmEmail === true) patch.email_confirm = true;
      const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(userId, patch);
      if (updErr) {
        const message = String(updErr.message || '');
        if (/already|registered|exists/i.test(message)) {
          return NextResponse.json({ error: 'That email already has an account' }, { status: 409 });
        }
        throw updErr;
      }
      await logActivity('user_identity_correct', `Corrected identity for ${existing.user.email}`, {
        userId,
        before: {
          email: existing.user.email,
          full_name: existing.user.user_metadata?.full_name || null,
          phone: existing.user.user_metadata?.phone || null,
        },
        after: {
          email: nextEmail || existing.user.email,
          full_name: fullName ?? existing.user.user_metadata?.full_name ?? null,
          phone: phone ?? existing.user.user_metadata?.phone ?? null,
        },
        actor: user.email,
      });
      return NextResponse.json({ ok: true, userId });
    }

    if (action === 'delete-customer-user') {
      const userId = String(payload.userId || '');
      const confirmEmail = String(payload.confirmEmail || '').trim().toLowerCase();
      if (!userId) return NextResponse.json({ error: 'userId is required' }, { status: 400 });
      if (userId === user.id) {
        return NextResponse.json({ error: 'Cannot delete your own staff account from this desk' }, { status: 400 });
      }
      const { data: existing, error: getErr } = await supabaseAdmin.auth.admin.getUserById(userId);
      if (getErr || !existing?.user?.email) return NextResponse.json({ error: 'User not found' }, { status: 404 });
      if (existing.user.email.toLowerCase() !== confirmEmail) {
        return NextResponse.json({ error: 'Type the account email to confirm deletion' }, { status: 400 });
      }
      const staffRoleOnUser = String(existing.user.app_metadata?.role || existing.user.app_metadata?.admin_role || '');
      if (staffRoleOnUser && staffRoleOnUser !== 'none') {
        return NextResponse.json({ error: 'Revoke the staff role before deleting this account' }, { status: 409 });
      }
      const { count } = await supabaseAdmin
        .from('hosting_services')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .in('status', ['active', 'provisioning', 'pending']);
      if ((count || 0) > 0) {
        return NextResponse.json(
          { error: 'This account still has active or provisioning services. Suspend it or close those services first.' },
          { status: 409 }
        );
      }
      const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(userId);
      if (delErr) throw delErr;
      await logActivity('user_delete', `Deleted customer ${existing.user.email}`, {
        userId,
        email: existing.user.email,
      });
      return NextResponse.json({ ok: true, userId });
    }

    if (action === 'assign-user-seat') {
      const ownerId = String(payload.ownerId || payload.entity_id || '');
      let seatUserId = String(payload.seatUserId || payload.user_id || '').trim();
      const seatEmail = String(payload.seatEmail || payload.email || '').trim().toLowerCase();
      const role = String(payload.role || '');
      if (!seatUserId && seatEmail) {
        const { data: listed } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        const match = (listed?.users || []).find((row) => String(row.email || '').toLowerCase() === seatEmail);
        if (!match) return NextResponse.json({ error: 'No account exists for that seat email' }, { status: 404 });
        seatUserId = match.id;
      }
      if (!ownerId || !seatUserId || !['operator', 'billing', 'viewer'].includes(role)) {
        return NextResponse.json({ error: 'ownerId, seat user id or email, and role operator|billing|viewer are required' }, { status: 400 });
      }
      const { data: seatAccount, error: seatErr } = await supabaseAdmin.auth.admin.getUserById(seatUserId);
      if (seatErr || !seatAccount?.user) return NextResponse.json({ error: 'Seat account not found' }, { status: 404 });
      if (ownerId === seatUserId) {
        return NextResponse.json({ error: 'The account owner already has full access' }, { status: 400 });
      }
      const { loadEffectiveAccessRates } = await import('@/lib/access/rates');
      const rates = await loadEffectiveAccessRates(supabaseAdmin, { userId: ownerId });
      const { count: held } = await supabaseAdmin
        .from('iam_bindings')
        .select('id', { count: 'exact', head: true })
        .eq('entity_id', ownerId)
        .eq('status', 'active');
      if ((held || 0) >= rates.seatLimit) {
        const { publishBusEvent } = await import('@/lib/bus/eventBus');
        await publishBusEvent(supabaseAdmin, {
          channel: 'res.seats',
          eventType: 'quota.exhausted',
          modelId: 'res.seats',
          recordId: ownerId,
          payload: { userId: ownerId, seatLimit: rates.seatLimit },
        });
        return NextResponse.json({ error: `Seat limit of ${rates.seatLimit} is already in use` }, { status: 409 });
      }
      const { error: bindErr } = await supabaseAdmin.from('iam_bindings').upsert(
        {
          user_id: seatUserId,
          entity_type: 'customer',
          entity_id: ownerId,
          role,
          granted_by: user.id,
          status: 'active',
        },
        { onConflict: 'user_id,entity_type,entity_id,role' }
      );
      if (bindErr) throw bindErr;
      await logActivity('user_seat_assign', `Assigned ${role} seat on ${ownerId} to ${seatUserId}`, {
        userId: ownerId,
        seatUserId,
        role,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === 'revoke-user-seat') {
      const bindingId = String(payload.bindingId || '');
      if (!bindingId) return NextResponse.json({ error: 'bindingId is required' }, { status: 400 });
      const { data: binding, error: readErr } = await supabaseAdmin
        .from('iam_bindings')
        .select('id, user_id, entity_id, role')
        .eq('id', bindingId)
        .maybeSingle();
      if (readErr) throw readErr;
      if (!binding) return NextResponse.json({ error: 'Seat not found' }, { status: 404 });
      const { error: updErr } = await supabaseAdmin.from('iam_bindings').update({ status: 'revoked' }).eq('id', bindingId);
      if (updErr) {
        const { error: delErr } = await supabaseAdmin.from('iam_bindings').delete().eq('id', bindingId);
        if (delErr) throw delErr;
      }
      await logActivity('user_seat_revoke', `Revoked ${binding.role} seat ${bindingId}`, {
        userId: binding.entity_id,
        seatUserId: binding.user_id,
        bindingId,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === 'approve-order') {
      const { orderId, newStatus, manualOnly } = payload;
      if (!orderId) return NextResponse.json({ error: 'orderId is required' }, { status: 400 });

      if (newStatus === 'active' || newStatus === 'provisioning' || newStatus === 'approved' || newStatus === 'paid') {
        const { data: current } = await supabaseAdmin
          .from('hosting_orders')
          .select('id, status, payment_proof_url, payment_status')
          .eq('id', orderId)
          .maybeSingle();
        const status = String(current?.status || '');
        const paidAlready = ['paid', 'provisioning', 'active', 'approved'].includes(status)
          || String(current?.payment_status || '') === 'paid';
        const proofReady = status === 'pending_verification' && Boolean(String(current?.payment_proof_url || '').trim());
        if (!paidAlready && !proofReady) {
          return NextResponse.json(
            { error: 'Approve after Razorpay capture or a submitted UPI/bank proof. Unpaid orders stay unpaid.' },
            { status: 409 },
          );
        }
        const res = await fulfillOrder(orderId, 'admin_approval', `ADM-${Date.now()}`, {
          manualOnly: Boolean(manualOnly),
        });
        if (!res.success) {
          throw new Error(res.error || 'Order fulfillment failed');
        }
        await supabaseAdmin.from('transactions').update({ status: 'approved' }).eq('order_id', orderId).eq('status', 'pending');
        if (newStatus === 'active' && manualOnly) {
          await supabaseAdmin
            .from('hosting_orders')
            .update({ status: 'active', updated_at: new Date().toISOString() })
            .eq('id', orderId);
        }
        await logActivity('order_approve', `Approved/fulfilled order ${orderId}`, {
          orderId,
          newStatus,
          manualOnly: Boolean(manualOnly),
          serviceId: res.serviceId,
        });
        return NextResponse.json({
          ok: true,
          serviceId: res.serviceId,
          invoiceId: res.invoiceId,
          manualOnly: Boolean(manualOnly),
        });
      }

      const { error } = await supabaseAdmin
        .from('hosting_orders')
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq('id', orderId);
      if (error) throw error;
      if (newStatus === 'cancelled') {
        await supabaseAdmin.from('transactions').update({ status: 'cancelled' }).eq('order_id', orderId).eq('status', 'pending');
      }

      await logActivity('order_status', `Set order ${orderId} to ${newStatus}`, { orderId, newStatus });
      return NextResponse.json({ ok: true });
    }

    if (action === 'sync-services') {
      const { data: approvedOrders } = await supabaseAdmin
        .from('hosting_orders')
        .select('id')
        .in('status', ['approved', 'paid']);
      let synced = 0;
      if (approvedOrders) {
        for (const order of approvedOrders) {
          const { data: existingSvc } = await supabaseAdmin
            .from('hosting_services')
            .select('id')
            .eq('order_id', order.id)
            .maybeSingle();
          if (!existingSvc) {
            await fulfillOrder(order.id, 'admin_sync', `SYNC-${Date.now()}`);
            synced++;
          }
        }
      }
      return NextResponse.json({ ok: true, synced });
    }

    // Exceptional internal refund only — public policy is all sales final / non-refundable.
    if (action === 'refund-order') {
      const { orderId, refundReason } = refundOrderSchema.parse(payload);
      const markOnly = Boolean(payload.markOnly);

      const { data: order, error: orderErr } = await supabaseAdmin
        .from('hosting_orders')
        .select('*')
        .eq('id', orderId)
        .single();
      if (orderErr || !order) {
        return NextResponse.json({ error: 'Order not found' }, { status: 404 });
      }

      if (order.status === 'refunded') {
        return NextResponse.json({ ok: true, message: 'already refunded' });
      }

      let existingMeta: Record<string, unknown> = {};
      try {
        existingMeta =
          typeof order.metadata === 'string'
            ? JSON.parse(order.metadata)
            : order.metadata && typeof order.metadata === 'object'
              ? (order.metadata as Record<string, unknown>)
              : {};
      } catch {
        existingMeta = {};
      }

      if (existingMeta.razorpay_refund_id) {
        return NextResponse.json({
          ok: true,
          message: 'already refunded',
          refundId: existingMeta.razorpay_refund_id,
        });
      }

      let refundId: string | null = null;
      const txId = String(order.transaction_id || '');
      const paymentId =
        (order.razorpay_payment_id as string | null) ||
        (txId.startsWith('pay_') ? txId : null);
      const stripePi =
        (order.stripe_payment_intent_id as string | null) ||
        (txId.startsWith('pi_') ? txId : null);
      const paidViaStripe =
        String(order.payment_method || '').toLowerCase() === 'stripe' || Boolean(stripePi);

      const amountPaise =
        Number(order.amount_paise) ||
        Number(order.total_paise) ||
        (Number(order.total) > 0 ? Math.round(Number(order.total) * 100) : null);

      if (!markOnly && paidViaStripe) {
        if (!stripePi) {
          return NextResponse.json(
            { error: 'Stripe payment intent is missing on this order. Refund was not recorded.' },
            { status: 409 }
          );
        }
        const { createStripeRefund } = await import('@/lib/billing/stripeRefund');
        const stripeRefund = await createStripeRefund({
          paymentIntentId: stripePi,
          amountMinor: amountPaise,
        });
        if (!stripeRefund.ok) {
          return NextResponse.json({ error: stripeRefund.error }, { status: 502 });
        }
        refundId = stripeRefund.refundId;
      } else if (!markOnly && paymentId) {
        const rzp = await createRazorpayRefund({
          paymentId,
          amountPaise,
          notes: {
            order_id: orderId,
            reason: refundReason,
            admin: user.email || 'admin',
          },
        });
        if (!rzp.ok) {
          return NextResponse.json({ error: rzp.error }, { status: 502 });
        }
        refundId = rzp.refundId;
      } else if (!markOnly && !paymentId) {
        return NextResponse.json(
          {
            error:
              'No razorpay_payment_id on order. Pass markOnly:true to record a manual refund without Razorpay.',
          },
          { status: 400 }
        );
      }

      const nextMeta = {
        ...existingMeta,
        refund_reason: refundReason,
        refunded_at: new Date().toISOString(),
        refunded_by: user.email,
        razorpay_refund_id: refundId,
        mark_only: markOnly || !paymentId,
      };

      const { error } = await supabaseAdmin
        .from('hosting_orders')
        .update({
          status: 'refunded',
          payment_status: 'refunded',
          metadata: nextMeta,
          updated_at: new Date().toISOString(),
        })
        .eq('id', orderId);
      if (error) {
        if (isPostgrestUnavailable(error)) {
          healPostgrestSchema().catch(() => {});
          const patched = await pgUpdateWhere(
            'hosting_orders',
            {
              status: 'refunded',
              payment_status: 'refunded',
              metadata: nextMeta,
              updated_at: new Date().toISOString(),
            },
            'id',
            orderId
          ).catch(() => null);
          if (!patched) {
            return NextResponse.json(
              { error: publicDbErrorMessage(error) },
              { status: 503 }
            );
          }
        } else {
          return NextResponse.json(
            { error: publicDbErrorMessage(error) },
            { status: 500 }
          );
        }
      }

      const { data: services } = await supabaseAdmin
        .from('hosting_services')
        .select('id, node_id, external_id, status')
        .eq('order_id', orderId);

      await supabaseAdmin
        .from('hosting_services')
        .update({ status: 'suspended', updated_at: new Date().toISOString() })
        .eq('order_id', orderId);

      for (const svc of services || []) {
        if (svc.node_id || svc.external_id) {
          try {
            await ProvisioningEngine.suspendService(svc.id);
          } catch {
            // Best-effort hypervisor suspend
          }
        }
      }

      // Credit invoice + credit note are bookkeeping — never fail the refund if order already marked.
      const refundTotal = Math.abs(Number(order.total) || 0);
      const { data: originalInvoice } = await supabaseAdmin
        .from('hosting_invoices')
        .select('id, amount, tax_amount, total')
        .eq('order_id', order.id)
        .neq('status', 'refunded')
        .gte('total', 0)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (originalInvoice?.id) {
        await supabaseAdmin
          .from('hosting_invoices')
          .update({ status: 'refunded', updated_at: new Date().toISOString() })
          .eq('id', originalInvoice.id);
      }
      const originalTax = Math.abs(Number(originalInvoice?.tax_amount ?? order.tax_amount) || 0);
      const originalGross = Math.abs(Number(originalInvoice?.total ?? order.total) || 0);
      const creditTax =
        originalGross > 0 ? Math.round((originalTax * refundTotal) / originalGross) : originalTax;
      const creditInvoiceNumber = `CN-${Date.now().toString().slice(-10)}`;
      const creditInvoicePayload = {
        user_id: order.user_id,
        order_id: order.id,
        invoice_number: creditInvoiceNumber,
        amount: -(refundTotal - creditTax > 0 ? refundTotal - creditTax : refundTotal),
        tax_amount: -creditTax,
        total: -refundTotal,
        currency: order.currency || 'INR',
        status: 'refunded',
        due_date: new Date().toISOString(),
        paid_at: new Date().toISOString(),
      };

      let creditInvoiceId: string | null = null;
      const { data: creditInvoice, error: creditInvErr } = await supabaseAdmin
        .from('hosting_invoices')
        .insert(creditInvoicePayload)
        .select('id')
        .maybeSingle();
      if (creditInvoice?.id) {
        creditInvoiceId = creditInvoice.id;
      } else if (creditInvErr) {
        console.warn('[refund-order] credit invoice insert failed', creditInvErr.message);
        const pgInv = await pgInsertRow('hosting_invoices', creditInvoicePayload).catch((e) => {
          console.warn('[refund-order] pg credit invoice failed', e instanceof Error ? e.message : e);
          return null;
        });
        creditInvoiceId = pgInv?.id ? String(pgInv.id) : null;
      }

      let creditNoteId: string | null = null;
      const creditNotePayload = {
        user_id: order.user_id,
        order_id: order.id,
        invoice_id: originalInvoice?.id || creditInvoiceId,
        amount: Math.round(refundTotal),
        reason: refundReason.slice(0, 2000),
        refund_reference: refundId || (markOnly ? 'mark_only' : null),
      };
      const { data: creditNote, error: creditNoteErr } = await supabaseAdmin
        .from('credit_notes')
        .insert(creditNotePayload)
        .select('id')
        .maybeSingle();
      if (creditNote?.id) {
        creditNoteId = creditNote.id;
      } else if (creditNoteErr) {
        console.warn('[refund-order] credit_notes insert failed', creditNoteErr.message);
        const pgNote = await pgInsertRow('credit_notes', creditNotePayload).catch((e) => {
          console.warn('[refund-order] pg credit_notes failed', e instanceof Error ? e.message : e);
          return null;
        });
        creditNoteId = pgNote?.id ? String(pgNote.id) : null;
      }

      let resellerSyncWarning: string | null = null;
      try {
        const { syncResellerBooksAfterRefund } = await import('@/lib/modules/reseller/refundSync');
        await syncResellerBooksAfterRefund(supabaseAdmin, order, user.id);
      } catch (syncErr) {
        resellerSyncWarning = 'Order marked refunded; reseller commission or wholesale credit was not reversed.';
        console.warn('[refund-order] reseller book sync failed', syncErr instanceof Error ? syncErr.message : syncErr);
      }

      await logActivity('order_refund', `Refunded order ${orderId}`, {
        orderId,
        refundId,
        refundReason,
        markOnly: markOnly || !paymentId,
        creditNoteId,
        invoiceId: creditInvoiceId,
      });

      try {
        const { recordCapturedPayment } = await import('@/lib/billing/paymentLedger');
        await recordCapturedPayment(supabaseAdmin, {
          orderId: String(order.id),
          invoiceId: originalInvoice?.id ? String(originalInvoice.id) : creditInvoiceId,
          userId: order.user_id ? String(order.user_id) : null,
          customerEmail: order.user_email ? String(order.user_email) : null,
          amountInr: refundTotal,
          gateway: String(order.payment_method || 'razorpay'),
          gatewayTransactionId: refundId || `refund-${orderId}`,
          status: 'refunded',
          notes: refundReason.slice(0, 500),
        });
        const { announceLifecycle } = await import('@/lib/billing/lifecycleNotify');
        await announceLifecycle(supabaseAdmin, {
          userId: order.user_id ? String(order.user_id) : null,
          email: order.user_email ? String(order.user_email) : null,
          event: 'refund_issued',
          orderId: String(order.id),
          planName: order.plan_name ? String(order.plan_name) : null,
          title: 'Refund recorded',
          message: `A refund was recorded for ${order.plan_name || 'this order'}.`,
          href: '/portal/credit-notes',
        });
        const { publishBusEvent } = await import('@/lib/bus/eventBus');
        await publishBusEvent(supabaseAdmin, {
          channel: 'billing.order',
          eventType: 'billing.refund_issued',
          modelId: 'sale.order',
          recordId: String(order.id),
          payload: { orderId: order.id, refundId },
        });
      } catch {
        /* refund is already recorded; mail and ledger retry on the next staff view */
      }

      return NextResponse.json({
        ok: true,
        refundId,
        creditNoteId,
        invoiceId: creditInvoiceId,
        bookkeepingWarning:
          resellerSyncWarning
          || (!creditNoteId || !creditInvoiceId
            ? 'Order marked refunded; credit note/invoice bookkeeping incomplete — check Credit Notes desk.'
            : null),
      });
    }

    if (action === 'list-credit-notes') {
      const data = await resilientList(supabaseAdmin, 'credit_notes', 'created_at', false, 500);
      return NextResponse.json({ data });
    }

    if (action === 'issue-module-license') {
      const productId = String(payload.productId || payload.product_id || '');
      const holderType = String(payload.holderType || payload.holder_type || 'user');
      const holderId = String(payload.holderId || payload.holder_id || '');
      const tier = String(payload.tier || 'starter');
      const termDays = Number(payload.termDays || payload.term_days || 365);
      if (!productId || !holderId) {
        return NextResponse.json({ error: 'productId and holderId are required' }, { status: 400 });
      }
      const { issueModuleLicense, issueResellerPanelLicense } = await import('@/lib/licensing/store');
      const license =
        productId === 'reseller_panel'
          ? await issueResellerPanelLicense(supabaseAdmin, {
              resellerId: holderId,
              tier,
              termDays,
            })
          : await issueModuleLicense(supabaseAdmin, {
              productId,
              holderType,
              holderId,
              tier,
              termDays,
            });
      if (!license) return NextResponse.json({ error: 'License was not issued' }, { status: 503 });
      await logActivity('license_issued', `Issued ${productId} license`, { productId, holderId, tier });
      return NextResponse.json({ ok: true, license });
    }

    if (action === 'update-module-license') {
      const id = String(payload.id || payload.licenseId || '');
      if (!id) return NextResponse.json({ error: 'License id is required' }, { status: 400 });
      const statusRaw = payload.status ? String(payload.status) : undefined;
      const status =
        statusRaw === 'active' || statusRaw === 'suspended' || statusRaw === 'revoked' ? statusRaw : undefined;
      const extendDays = payload.extendDays != null ? Number(payload.extendDays) : undefined;
      const { updateModuleLicense } = await import('@/lib/licensing/store');
      const license = await updateModuleLicense(supabaseAdmin, { id, status, extendDays });
      if (!license) return NextResponse.json({ error: 'License was not updated' }, { status: 404 });
      await logActivity('license_updated', `Updated license ${id}`, { id, status, extendDays });
      return NextResponse.json({ ok: true, license });
    }

    if (action === 'retry-failed-payment') {
      const transactionId = String(payload.transactionId || payload.id || '');
      let orderId = String(payload.orderId || payload.order_id || '');
      if (!orderId && transactionId) {
        const { data: tx } = await supabaseAdmin
          .from('payment_transactions')
          .select('order_id, amount, amount_paise, customer_email, user_id')
          .eq('id', transactionId)
          .maybeSingle();
        orderId = String(tx?.order_id || '');
      }
      if (!orderId) return NextResponse.json({ error: 'Order id is required to collect payment' }, { status: 400 });
      const { createFailedPaymentCollectionLink } = await import('@/lib/billing/failedPaymentRetry');
      const link = await createFailedPaymentCollectionLink(supabaseAdmin, orderId);
      if (!link.ok || !link.shortUrl) {
        const status = link.error === 'Order not found' ? 404 : link.error === 'Razorpay is not configured' ? 409 : 502;
        return NextResponse.json({ error: link.error || 'Payment link could not be created' }, { status });
      }
      await logActivity('failed_payment_retry', `Created collection link for order ${orderId}`, {
        orderId,
        paymentLinkId: link.paymentLinkId || null,
      });
      return NextResponse.json({ ok: true, shortUrl: link.shortUrl, orderId });
    }

    if (action === 'clear-reseller-brand') {
      const resellerId = String(payload.resellerId || payload.id || '');
      if (!resellerId) return NextResponse.json({ error: 'resellerId required' }, { status: 400 });
      const { updateResellerBrand } = await import('@/lib/modules/reseller/brand');
      const brand = await updateResellerBrand(supabaseAdmin, {
        resellerId,
        brand_logo_url: '',
        brand_support_email: '',
        brand_primary_color: '',
        brand_tagline: '',
        brand_website_url: '',
      });
      await logActivity('reseller_brand_cleared', `Cleared brand kit for ${resellerId}`, { resellerId });
      return NextResponse.json({ ok: true, brand });
    }

    if (action === 'list-module-licenses') {
      const { parseListQuery, haystackMatch } = await import('@/lib/admin/listQuery');
      const query = parseListQuery(payload, { limit: 300 });
      const { data, error: listErr } = await supabaseAdmin
        .from('module_licenses')
        .select(
          'id, product_id, holder_type, holder_id, tier, status, expires_at, grace_until, seats, sku_id, white_label_enabled, hide_platform_brand'
        )
        .order('expires_at', { ascending: true })
        .limit(query.q ? 800 : 300);
      if (listErr) {
        return NextResponse.json({ licenses: [], error: 'License inventory unavailable' }, { status: 503 });
      }
      const licenses = ((data || []) as Record<string, unknown>[]).filter((row) =>
        haystackMatch(row, query.q, ['id', 'product_id', 'holder_type', 'holder_id', 'tier', 'status', 'sku_id']),
      );
      return NextResponse.json({ licenses, meta: { q: query.q, count: licenses.length } });
    }

    if (action === 'list-vdr-rooms') {
      const { parseListQuery, haystackMatch } = await import('@/lib/admin/listQuery');
      const query = parseListQuery(payload, { limit: 300 });
      const { data, error: listErr } = await supabaseAdmin
        .from('vdr_rooms')
        .select('id, owner_user_id, title, nda_required, watermark, status, created_at')
        .order('created_at', { ascending: false })
        .limit(query.q ? 800 : 300);
      if (listErr) {
        return NextResponse.json({ rooms: [], error: 'VaultVDR inventory unavailable' }, { status: 503 });
      }
      const rooms = ((data || []) as Record<string, unknown>[]).filter((row) =>
        haystackMatch(row, query.q, ['id', 'owner_user_id', 'title', 'status']),
      );
      return NextResponse.json({ rooms, meta: { q: query.q, count: rooms.length } });
    }

    if (action === 'update-vdr-room-status') {
      const { setVdrRoomStatus } = await import('@/lib/modules/vdr');
      const roomId = String(payload.roomId || payload.id || '').trim();
      const status = String(payload.status || '').trim();
      if (!roomId || !status) {
        return NextResponse.json({ error: 'roomId and status required' }, { status: 400 });
      }
      try {
        const room = await setVdrRoomStatus(supabaseAdmin, { roomId, staff: true, status });
        await logActivity('vdr_room_status', `VaultVDR room ${roomId} → ${status}`, { roomId, status });
        return NextResponse.json({ ok: true, room });
      } catch (e) {
        return NextResponse.json(
          { error: e instanceof Error ? e.message : 'Unable to update VaultVDR room' },
          { status: 400 }
        );
      }
    }

    if (action === 'create-deal-room') {
      const { createDealRoom } = await import('@/lib/deal-room');
      const title = String(payload.title || '').trim();
      if (!title) return NextResponse.json({ error: 'title required' }, { status: 400 });
      try {
        const room = await createDealRoom(supabaseAdmin, {
          title,
          summary: payload.summary ? String(payload.summary) : undefined,
          kind: (payload.kind as never) || 'general',
          ownerUserId: user.id,
          ownerEmail: user.email || '',
        });
        await logActivity('deal_room_create', `Created deal room ${room.id}`, { roomId: room.id });
        return NextResponse.json({ ok: true, room });
      } catch (e) {
        return NextResponse.json(
          { error: e instanceof Error ? e.message : 'Unable to create deal room' },
          { status: 400 }
        );
      }
    }

    if (action === 'update-deal-room-status') {
      const { updateDealRoomStatus } = await import('@/lib/deal-room');
      const roomId = String(payload.roomId || payload.id || '').trim();
      const status = String(payload.status || '').trim();
      if (!roomId || !status) {
        return NextResponse.json({ error: 'roomId and status required' }, { status: 400 });
      }
      try {
        const room = await updateDealRoomStatus(supabaseAdmin, roomId, status as never, user.id);
        await logActivity('deal_room_status', `Deal room ${roomId} → ${status}`, { roomId, status });
        return NextResponse.json({ ok: true, room });
      } catch (e) {
        return NextResponse.json(
          { error: e instanceof Error ? e.message : 'Unable to update deal room' },
          { status: 400 }
        );
      }
    }

    if (action === 'list-organizations') {
      const orgs = await resilientList(supabaseAdmin, 'organizations', 'created_at', false, 500);
      return NextResponse.json({ organizations: orgs || [] });
    }

    if (action === 'create-organization') {
      const { createOrganization } = await import('@/lib/orgs');
      try {
        const org = await createOrganization(supabaseAdmin, {
          name: String(payload.name || ''),
          billingEmail: payload.billing_email || payload.billingEmail || null,
          gstNumber: payload.gst_number || payload.gstNumber || null,
          createdBy: String(payload.owner_user_id || payload.user_id || user.id),
        });
        await logActivity('org_create', `Organization ${org.name}`, { orgId: org.id });
        return NextResponse.json({ ok: true, organization: org });
      } catch (e) {
        return NextResponse.json(
          { error: e instanceof Error ? e.message : 'Failed to create organization' },
          { status: 400 }
        );
      }
    }

    if (action === 'invite-org-member') {
      const { inviteOrgMember } = await import('@/lib/orgs');
      try {
        const inviteEmail = String(payload.email || '').trim().toLowerCase();
        const member = await inviteOrgMember(supabaseAdmin, {
          orgId: String(payload.org_id || payload.orgId || ''),
          email: inviteEmail,
          role: String(payload.role || 'viewer') as 'owner' | 'operator' | 'billing' | 'viewer',
          invitedBy: user.id,
        });
        if (inviteEmail) {
          const { emitMailEvent } = await import('@/lib/mail');
          void emitMailEvent('org_invite', {
            to: inviteEmail,
            subject: 'You were invited to an ELSxGlobal organization',
            message:
              'A teammate invited you to an agency organization. Sign in to Portal → Agency / Org and accept the invite before shared seats open.',
            href: '/portal/organization',
          });
        }
        await logActivity('org_invite', `Invited ${inviteEmail} to org`, {
          orgId: payload.org_id,
          role: payload.role,
        });
        return NextResponse.json({ ok: true, member });
      } catch (e) {
        return NextResponse.json(
          { error: e instanceof Error ? e.message : 'Invite failed' },
          { status: 400 }
        );
      }
    }

    // Plans & Addons
    if (action === 'list-plans') {
      const data = await resilientList(supabaseAdmin, 'hosting_plans', 'sort_order', true);
      const { mergeCatalogPlans } = await import('@/lib/admin/planDesk');
      return NextResponse.json({ data: mergeCatalogPlans(data || []) });
    }
    
    if (action === 'save-plan') {
      const { normalizePlanPayload } = await import('@/lib/admin/planDesk');
      const normalized = normalizePlanPayload(payload);
      if (!normalized.id) delete normalized.id;
      const parsed = planSchema.safeParse(normalized);
      if (!parsed.success) {
        return NextResponse.json({ error: 'Plan fields are invalid. Check name, tier, and prices.' }, { status: 400 });
      }
      const planData = parsed.data;
      const { id, ...rest } = planData;
      const slug =
        id ||
        `${planData.tier}-${planData.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`;
      const { PLAN_MAP } = await import('@/lib/platform/plan-registry');
      const registryPlan = PLAN_MAP[slug];
      const monthlyRupees = registryPlan ? registryPlan.price_monthly_paise / 100 : rest.price_monthly;
      const annualRupees = registryPlan
        ? getAnnualPricing(monthlyRupees, registryPlan.price_annual_paise / 100).annualTotal
        : rest.price_annual || getAnnualPricing(rest.price_monthly).annualTotal;
      const record = {
        id: slug,
        slug,
        name: rest.name,
        tier: rest.tier,
        category: (payload.category as string) || rest.tier,
        provisioning_type: (payload.provisioning_type as string) || 'manual',
        price_monthly: monthlyRupees,
        price_annual: annualRupees,
        price_monthly_paise: registryPlan ? registryPlan.price_monthly_paise : Math.round(Number(monthlyRupees) * 100),
        price_annual_paise: registryPlan ? registryPlan.price_annual_paise : Math.round(Number(annualRupees) * 100 / 12),
        cpu: rest.cpu ?? null,
        ram: rest.ram ?? null,
        storage: rest.storage ?? null,
        bandwidth: rest.bandwidth ?? null,
        short_description: rest.short_description ?? null,
        features: rest.features || [],
        sort_order: rest.sort_order ?? 10,
        is_popular: rest.is_popular ?? false,
        is_active: rest.is_active ?? true,
      };
      const { data: previous } = await supabaseAdmin.from('hosting_plans').select('*').eq('id', slug).maybeSingle();
      if (previous) {
        await supabaseAdmin.from('hosting_plan_revisions').insert({
          plan_id: slug,
          snapshot: previous,
          actor_email: user.email || null,
        });
      }
      const { error } = await supabaseAdmin.from('hosting_plans').upsert(record, { onConflict: 'id' });
      if (error) {
        if (isPostgrestUnavailable(error)) {
          healPostgrestSchema().catch(() => {});
          await pgUpsertRow('hosting_plans', record, 'id');
        } else {
          throw error;
        }
      }
      await logActivity('plan_save', `Saved plan ${slug}`, { id: slug, previous: Boolean(previous) });
      return NextResponse.json({ ok: true, id: slug });
    }

    if (action === 'delete-plan') {
      const { planId } = payload;
      const { PLAN_MAP } = await import('@/lib/platform/plan-registry');
      if (planId && PLAN_MAP[String(planId)]) {
        return NextResponse.json(
          { error: 'Catalog plans cannot be deleted. Disable the plan instead so order history stays intact.' },
          { status: 409 }
        );
      }
      const { count } = await supabaseAdmin
        .from('hosting_orders')
        .select('id', { count: 'exact', head: true })
        .eq('plan_id', planId);
      if ((count || 0) > 0) {
        return NextResponse.json(
          { error: 'This plan has orders. Disable it instead of deleting.' },
          { status: 409 }
        );
      }
      const { error } = await supabaseAdmin.from('hosting_plans').delete().eq('id', planId);
      if (error) {
        if (isPostgrestUnavailable(error)) {
          await pgDeleteById('hosting_plans', planId, 'id');
        } else {
          throw error;
        }
      }
      return NextResponse.json({ ok: true });
    }

    if (action === 'list-addons') {
      const data = await resilientList(supabaseAdmin, 'hosting_addons', 'price_monthly', true);
      return NextResponse.json({ data });
    }

    if (action === 'save-addon') {
      const addonData = addonSchema.parse(payload);
      const { id, slug: requestedSlug, ...rest } = addonData;
      const slug =
        id ||
        (requestedSlug || rest.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const record = { id: slug, slug, ...rest };
      const { error } = await supabaseAdmin
        .from('hosting_addons')
        .upsert(record, { onConflict: 'id' });
      if (error) {
        if (isPostgrestUnavailable(error)) {
          await pgUpsertRow('hosting_addons', record, 'id');
        } else {
          throw error;
        }
      }
      return NextResponse.json({ ok: true, id: slug });
    }

    if (action === 'delete-addon') {
      const { addonId } = payload;
      const { error } = await supabaseAdmin.from('hosting_addons').delete().eq('id', addonId);
      if (error) {
        if (isPostgrestUnavailable(error)) {
          await pgDeleteById('hosting_addons', addonId, 'id');
        } else {
          throw error;
        }
      }
      return NextResponse.json({ ok: true });
    }

    // Coupons
    if (action === 'list-coupons') {
      const data = await resilientList(supabaseAdmin, 'hosting_coupons', 'created_at', false);
      return NextResponse.json({ data });
    }

    if (action === 'save-coupon') {
      const couponData = couponSchema.parse(payload);
      const { id, ...rest } = couponData;
      if (id) {
        const { error } = await supabaseAdmin.from('hosting_coupons').update(rest).eq('id', id);
        if (error) {
          if (isPostgrestUnavailable(error)) {
            await pgUpsertRow('hosting_coupons', { id, ...rest }, 'id');
          } else {
            throw error;
          }
        }
      } else {
        const { error } = await supabaseAdmin.from('hosting_coupons').insert(rest);
        if (error) {
          if (isPostgrestUnavailable(error)) {
            await pgUpsertRow('hosting_coupons', { id: crypto.randomUUID(), ...rest }, 'id');
          } else {
            throw error;
          }
        }
      }
      return NextResponse.json({ ok: true });
    }

    if (action === 'delete-coupon') {
      const { couponId } = payload;
      const { error } = await supabaseAdmin.from('hosting_coupons').delete().eq('id', couponId);
      if (error) {
        if (isPostgrestUnavailable(error)) {
          await pgDeleteById('hosting_coupons', couponId, 'id');
        } else {
          throw error;
        }
      }
      return NextResponse.json({ ok: true });
    }

    // Services — list/search never returns credential columns.
    if (action === 'list-services') {
      const { SERVICES_STAFF_SELECT, mapStaffServiceListRow, stripServicesSecrets } = await import(
        '@/lib/admin/servicesDesk'
      );
      const {
        ORDER_CUSTOMER_SELECT,
        loadAuthEmailsByUserId,
        normalizeCustomerEmail,
        pickOrderForService,
        resolveServiceCustomerEmail,
      } = await import('@/lib/admin/serviceCustomer');
      let data: Record<string, unknown>[] = [];
      const listed = await supabaseAdmin
        .from('hosting_services')
        .select(SERVICES_STAFF_SELECT)
        .order('created_at', { ascending: false });
      if (listed.error) {
        if (isDeskReadError(listed.error)) {
          healPostgrestSchema().catch(() => {});
          try {
            data = ((await pgListTable('hosting_services', 'created_at', false)) || []).map((row) =>
              stripServicesSecrets(row as Record<string, unknown>),
            );
          } catch {
            return NextResponse.json({ error: 'Services could not be loaded.' }, { status: 503 });
          }
        } else {
          return NextResponse.json({ error: 'Services could not be loaded.' }, { status: 503 });
        }
      } else {
        data = (listed.data || []) as Record<string, unknown>[];
      }

      const orderIds = [...new Set(data.map((row) => String(row.order_id || '')).filter(Boolean))];
      const userIds = [...new Set(data.map((row) => String(row.user_id || '')).filter(Boolean))];
      let orders: Record<string, unknown>[] = [];
      const loadOrders = async (column: 'id' | 'user_id', values: string[]) => {
        if (!values.length) return [] as Record<string, unknown>[];
        const asRows = (value: unknown) => (Array.isArray(value) ? (value as Record<string, unknown>[]) : []);
        try {
          const listedOrders = await supabaseAdmin.from('hosting_orders').select(ORDER_CUSTOMER_SELECT).in(column, values);
          if (!listedOrders.error) return asRows(listedOrders.data);
          if (isDeskReadError(listedOrders.error)) {
            healPostgrestSchema().catch(() => {});
            const fallback = await supabaseAdmin
              .from('hosting_orders')
              .select('id, user_id, user_email, status, billing_cycle, total, payment_method, domain, created_at')
              .in(column, values);
            if (!fallback.error) return asRows(fallback.data);
          }
        } catch {
          /* Direct PG fallback below. */
        }
        try {
          const all = ((await pgListTable('hosting_orders', 'created_at', false)) || []) as Record<string, unknown>[];
          const wanted = new Set(values);
          return all.filter((row) => wanted.has(String(row[column] || '')));
        } catch {
          return [];
        }
      };
      const [ordersByIdRows, ordersByUserRows] = await Promise.all([
        loadOrders('id', orderIds),
        loadOrders('user_id', userIds),
      ]);
      const orderSeen = new Set<string>();
      for (const order of [...ordersByIdRows, ...ordersByUserRows]) {
        const id = String(order.id || '');
        if (!id || orderSeen.has(id)) continue;
        orderSeen.add(id);
        orders.push(order);
      }
      const emailByUser = new Map<string, string>();
      for (const order of orders) {
        const uid = String(order.user_id || '');
        const email = normalizeCustomerEmail(order.user_email);
        if (uid && email && !emailByUser.has(uid)) emailByUser.set(uid, email);
      }
      const inferredUserIds = [
        ...new Set(
          data
            .map((service) => {
              const order = pickOrderForService(service, orders);
              return String(service.user_id || order?.user_id || '');
            })
            .filter(Boolean),
        ),
      ];
      const missingUserIds = inferredUserIds.filter((id) => !emailByUser.has(id));
      const authEmails = await loadAuthEmailsByUserId(supabaseAdmin, missingUserIds);
      for (const [uid, email] of authEmails) {
        if (!emailByUser.has(uid)) emailByUser.set(uid, email);
      }
      const repairs: Array<{ id: string; user_email: string }> = [];
      for (const order of orders) {
        if (normalizeCustomerEmail(order.user_email)) continue;
        const email = emailByUser.get(String(order.user_id || '')) || '';
        if (email && order.id) repairs.push({ id: String(order.id), user_email: email });
      }
      if (repairs.length) {
        const repaired = new Map(repairs.map((row) => [row.id, row.user_email]));
        for (const order of orders) {
          const email = repaired.get(String(order.id || ''));
          if (email) order.user_email = email;
        }
        await Promise.all(
          repairs.map((row) =>
            supabaseAdmin.from('hosting_orders').update({ user_email: row.user_email }).eq('id', row.id),
          ),
        );
      }
      const serviceRepairs: Array<{ id: string; user_id?: string; order_id?: string }> = [];
      const enriched = (data || []).map((service: Record<string, unknown>) => {
        const order = pickOrderForService(service, orders);
        const userId = String(service.user_id || order?.user_id || '');
        const orderId = String(service.order_id || order?.id || '');
        if (service.id && ((!service.user_id && userId) || (!service.order_id && orderId))) {
          serviceRepairs.push({
            id: String(service.id),
            ...(userId ? { user_id: userId } : {}),
            ...(orderId ? { order_id: orderId } : {}),
          });
        }
        return mapStaffServiceListRow(
          { ...service, user_id: userId || service.user_id, order_id: orderId || service.order_id },
          {
            customer_user_id: userId,
            customer_email: resolveServiceCustomerEmail({
              orderEmail: order?.user_email,
              userId,
              emailByUser,
              authEmails,
            }),
            order_status: order ? String(order['status'] || '') : '',
            order_billing_cycle: order ? String(order['billing_cycle'] || '') : '',
            order_total: order ? order['total'] ?? null : null,
            order_os: order ? String(order['os_selection'] || '') : '',
            order_region: order ? String(order['server_location'] || '') : '',
            order_payment: order ? String(order['payment_method'] || '') : '',
            order_domain: order ? String(order['domain'] || '') : '',
            order_created: order ? String(order['created_at'] || '') : '',
          },
        );
      });
      if (serviceRepairs.length) {
        await Promise.all(
          serviceRepairs.map((row) =>
            supabaseAdmin
              .from('hosting_services')
              .update({
                ...(row.user_id ? { user_id: row.user_id } : {}),
                ...(row.order_id ? { order_id: row.order_id } : {}),
              })
              .eq('id', row.id),
          ),
        );
      }
      return NextResponse.json({ data: enriched });
    }

    const CLOUD_RESOURCE_TABLES: Record<string, string> = {
      workers: 'cloud_workers',
      storage: 'cloud_storage_buckets',
      dns_zones: 'cloud_dns_zones',
      dns_records: 'cloud_dns_records',
      tunnels: 'cloud_tunnels',
      containers: 'cloud_containers',
      databases: 'cloud_databases',
      pages: 'cloud_pages_projects',
      kv: 'cloud_kv_namespaces',
      queues: 'cloud_queues',
      ai_providers: 'cloud_ai_providers',
      hosting_services: 'hosting_services',
      cdn: 'edge_cdn_policies',
      waf: 'edge_waf_policies',
      onion: 'onion_services',
    };

    if (action === 'list-cloud-resources') {
      const resource = String(payload.resource || '');
      const table = CLOUD_RESOURCE_TABLES[resource];
      if (!table) return NextResponse.json({ error: 'Unknown cloud resource' }, { status: 400 });
      try {
        if (payload.countOnly === true) {
          const { count, error } = await supabaseAdmin.from(table).select('id', { count: 'exact', head: true });
          if (error) return NextResponse.json({ data: [], count: 0 });
          return NextResponse.json({ data: [], count: count || 0 });
        }
        if (resource === 'databases') {
          const { MANAGED_DB_STAFF_SELECT } = await import('@/lib/admin/databasesDesk');
          const { data, error } = await supabaseAdmin
            .from('cloud_databases')
            .select(MANAGED_DB_STAFF_SELECT)
            .order('created_at', { ascending: false })
            .limit(500);
          if (error) return NextResponse.json({ data: [] });
          return NextResponse.json({ data: data || [] });
        }
        if (resource === 'tunnels') {
          const { TUNNEL_STAFF_SELECT, staffSafeTunnelRow } = await import('@/lib/admin/tunnelsDesk');
          const { data, error } = await supabaseAdmin
            .from('cloud_tunnels')
            .select(TUNNEL_STAFF_SELECT)
            .order('created_at', { ascending: false })
            .limit(500);
          if (error) return NextResponse.json({ data: [] });
          return NextResponse.json({
            data: (data || []).map((row: Record<string, unknown>) => staffSafeTunnelRow(row)),
          });
        }
        if (resource === 'containers') {
          const { CONTAINER_STAFF_SELECT, staffSafeContainerRow } = await import('@/lib/admin/containersDesk');
          const { data, error } = await supabaseAdmin
            .from('cloud_containers')
            .select(CONTAINER_STAFF_SELECT)
            .order('created_at', { ascending: false })
            .limit(500);
          if (error) return NextResponse.json({ data: [] });
          return NextResponse.json({
            data: (data || []).map((row: Record<string, unknown>) => staffSafeContainerRow(row)),
          });
        }
        if (resource === 'dns_zones') {
          const { DNS_ZONE_STAFF_SELECT, staffSafeDnsRow } = await import('@/lib/admin/dnsDesk');
          const { data, error } = await supabaseAdmin
            .from('cloud_dns_zones')
            .select(DNS_ZONE_STAFF_SELECT)
            .order('created_at', { ascending: false })
            .limit(500);
          if (error) return NextResponse.json({ data: [] });
          return NextResponse.json({
            data: (data || []).map((row: Record<string, unknown>) => staffSafeDnsRow(row)),
          });
        }
        if (resource === 'dns_records') {
          const { DNS_RECORD_STAFF_SELECT, staffSafeDnsRow } = await import('@/lib/admin/dnsDesk');
          const { data, error } = await supabaseAdmin
            .from('cloud_dns_records')
            .select(DNS_RECORD_STAFF_SELECT)
            .order('created_at', { ascending: false })
            .limit(500);
          if (error) return NextResponse.json({ data: [] });
          return NextResponse.json({
            data: (data || []).map((row: Record<string, unknown>) => staffSafeDnsRow(row)),
          });
        }
        if (resource === 'kv') {
          const { KV_NAMESPACE_STAFF_SELECT, staffSafeKvRow } = await import('@/lib/admin/kvDesk');
          const { data, error } = await supabaseAdmin
            .from('cloud_kv_namespaces')
            .select(KV_NAMESPACE_STAFF_SELECT)
            .order('created_at', { ascending: false })
            .limit(500);
          if (error) return NextResponse.json({ data: [] });
          return NextResponse.json({
            data: (data || []).map((row: Record<string, unknown>) => staffSafeKvRow(row)),
          });
        }
        if (resource === 'queues') {
          const { QUEUE_STAFF_SELECT, staffSafeQueueRow } = await import('@/lib/admin/queuesDesk');
          const { data, error } = await supabaseAdmin
            .from('cloud_queues')
            .select(QUEUE_STAFF_SELECT)
            .order('created_at', { ascending: false })
            .limit(500);
          if (error) return NextResponse.json({ data: [] });
          return NextResponse.json({
            data: (data || []).map((row: Record<string, unknown>) => staffSafeQueueRow(row)),
          });
        }
        if (resource === 'cdn') {
          const { CDN_STAFF_SELECT, staffSafeCdnRow } = await import('@/lib/admin/cdnDesk');
          const { data, error } = await supabaseAdmin
            .from('edge_cdn_policies')
            .select(CDN_STAFF_SELECT)
            .order('created_at', { ascending: false })
            .limit(500);
          if (error) return NextResponse.json({ data: [] });
          return NextResponse.json({
            data: (data || []).map((row: Record<string, unknown>) => staffSafeCdnRow(row)),
          });
        }
        if (resource === 'ai_providers') {
          const { AI_PROVIDER_STAFF_SELECT, staffSafeAiProviderRow } = await import('@/lib/admin/aiProvidersDesk');
          const { data, error } = await supabaseAdmin
            .from('cloud_ai_providers')
            .select(AI_PROVIDER_STAFF_SELECT)
            .order('created_at', { ascending: false })
            .limit(500);
          if (error) return NextResponse.json({ data: [] });
          return NextResponse.json({
            data: (data || []).map((row: Record<string, unknown>) => staffSafeAiProviderRow(row)),
          });
        }
        if (resource === 'hosting_services') {
          const { SERVICES_STAFF_SELECT, staffSafeServiceRows, stripServicesSecrets } = await import(
            '@/lib/admin/servicesDesk'
          );
          const listed = await supabaseAdmin
            .from('hosting_services')
            .select(SERVICES_STAFF_SELECT)
            .order('created_at', { ascending: false })
            .limit(500);
          if (listed.error) {
            if (isDeskReadError(listed.error)) {
              healPostgrestSchema().catch(() => {});
              const fallback = ((await pgListTable('hosting_services', 'created_at', false)) || [])
                .slice(0, 500)
                .map((row) => stripServicesSecrets(row as Record<string, unknown>));
              return NextResponse.json({ data: staffSafeServiceRows(fallback) });
            }
            return NextResponse.json({ error: 'Services could not be loaded.' }, { status: 503 });
          }
          return NextResponse.json({ data: staffSafeServiceRows(listed.data) });
        }
        if (resource === 'workers') {
          const { stripWorkerSecrets } = await import('@/lib/admin/workersDesk');
          const rows = ((await resilientList(supabaseAdmin, table, 'created_at', false, 500)) ||
            []) as Record<string, unknown>[];
          return NextResponse.json({ data: rows.map((row) => stripWorkerSecrets(row)) });
        }
        if (resource === 'storage') {
          const { stripStorageSecrets } = await import('@/lib/admin/storageDesk');
          const rows = ((await resilientList(supabaseAdmin, table, 'created_at', false, 500)) ||
            []) as Record<string, unknown>[];
          return NextResponse.json({ data: rows.map((row) => stripStorageSecrets(row)) });
        }
        if (resource === 'pages') {
          const { stripPagesSecrets } = await import('@/lib/admin/pagesDesk');
          const rows = ((await resilientList(supabaseAdmin, table, 'created_at', false, 500)) ||
            []) as Record<string, unknown>[];
          return NextResponse.json({ data: rows.map((row) => stripPagesSecrets(row)) });
        }
        if (resource === 'onion') {
          const { data, error } = await supabaseAdmin
            .from('onion_services')
            .select(ONION_ADMIN_SELECT)
            .order('created_at', { ascending: false })
            .limit(500);
          if (error) return NextResponse.json({ data: [] });
          return NextResponse.json({ data: data || [] });
        }
        if (resource === 'waf') {
          const { WAF_STAFF_SELECT, WAF_STAFF_SELECT_CORE, isMissingWafColumn, staffSafeWafRow } =
            await import('@/lib/admin/wafDesk');
          let { data, error } = await supabaseAdmin
            .from('edge_waf_policies')
            .select(WAF_STAFF_SELECT)
            .order('created_at', { ascending: false })
            .limit(500);
          if (error && isMissingWafColumn(error)) {
            const fallback = await supabaseAdmin
              .from('edge_waf_policies')
              .select(WAF_STAFF_SELECT_CORE)
              .order('created_at', { ascending: false })
              .limit(500);
            data = fallback.data as typeof data;
            error = fallback.error;
          }
          if (error) return NextResponse.json({ data: [] });
          return NextResponse.json({
            data: (data || []).map((row: Record<string, unknown>) => staffSafeWafRow(row)),
          });
        }
        const data = await resilientList(supabaseAdmin, table, 'created_at', false, 500);
        return NextResponse.json({ data: data || [] });
      } catch {
        return NextResponse.json({ data: [] });
      }
    }

    if (action === 'list-onion-requests') {
      let { data: rows, error } = await supabaseAdmin
        .from('onion_services')
        .select(ONION_ADMIN_SELECT)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error && isMissingOnionNoticeColumn(error)) {
        const fallback = await supabaseAdmin
          .from('onion_services')
          .select(ONION_ADMIN_SELECT_CORE)
          .order('created_at', { ascending: false })
          .limit(200);
        rows = fallback.data as typeof rows;
        error = fallback.error;
      }
      if (error) {
        return err('ONION_INVENTORY_FAILED', 'Onion hosting requests could not be loaded.', { status: 503 });
      }

      const emails = new Map<string, string>();
      const userIds = [
        ...new Set((rows || []).map((row: { user_id?: string }) => String(row.user_id || '')).filter(Boolean)),
      ].slice(0, 80);
      await Promise.all(
        userIds.map(async (userId) => {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(userId);
            if (owner?.user?.email) emails.set(userId, owner.user.email);
          } catch {
            /* owner email is optional enrichment */
          }
        }),
      );

      const requests = (rows || []).map((row: Record<string, unknown>) =>
        mapAdminOnionRequest(row, emails.get(String(row.user_id || '')) || ''),
      );
      const missingMail = requests.filter((row) => !row.lastMailStatus).map((row) => row.id).filter(Boolean);
      if (missingMail.length) {
        const { data: outboxRows } = await supabaseAdmin
          .from('mail_outbox')
          .select('related_id, status, last_error, updated_at, subject')
          .eq('related_type', 'onion')
          .eq('template', 'onion_request_update')
          .in('related_id', missingMail)
          .order('updated_at', { ascending: false })
          .limit(400);
        const latest = new Map<string, Record<string, unknown>>();
        for (const outbox of outboxRows || []) {
          const relatedId = String((outbox as { related_id?: string }).related_id || '');
          if (relatedId && !latest.has(relatedId)) latest.set(relatedId, outbox as Record<string, unknown>);
        }
        for (let i = 0; i < requests.length; i += 1) {
          requests[i] = applyOnionOutboxMailFallback(requests[i], latest.get(requests[i].id) || null);
        }
      }

      return ok({ requests });
    }

    if (action === 'list-storage-inventory') {
      const { adapterCopy, resolveStorageAdapter } = await import('@/lib/storage/objectStore');
      const {
        aggregateLiveCounts,
        mapAdminBucket,
        mapAdminObject,
      } = await import('@/lib/admin/storageDesk');
      const adapter = resolveStorageAdapter();
      const copy = adapterCopy(adapter);
      const bucketId = typeof payload.bucketId === 'string' ? payload.bucketId.trim() : '';

      if (bucketId) {
        if (!/^[0-9a-f-]{36}$/i.test(bucketId)) {
          return err('INVALID_BUCKET', 'Bucket id is not valid.', { status: 400 });
        }
        const { data: bucket, error: bucketError } = await supabaseAdmin
          .from('cloud_storage_buckets')
          .select('id')
          .eq('id', bucketId)
          .maybeSingle();
        if (bucketError) return err('STORAGE_INVENTORY_FAILED', 'Storage inventory could not be loaded.', { status: 503 });
        if (!bucket) return err('NOT_FOUND', 'Bucket not found.', { status: 404 });
        const { data: objectRows, error: objectError } = await supabaseAdmin
          .from('cloud_storage_objects')
          .select('id, object_key, size_bytes, content_type, uploaded_at')
          .eq('bucket_id', bucketId)
          .order('uploaded_at', { ascending: false })
          .limit(500);
        if (objectError) return err('STORAGE_INVENTORY_FAILED', 'Bucket objects could not be loaded.', { status: 503 });
        return ok({
          objects: (objectRows || []).map((row: Record<string, unknown>) => mapAdminObject(row)),
          adapter,
          adapterTitle: copy.title,
          adapterDetail: copy.detail,
        });
      }

      const { data: bucketRows, error: bucketsError } = await supabaseAdmin
        .from('cloud_storage_buckets')
        .select('id, name, region, status, public_access, created_at, tenant_id, object_count, size_bytes')
        .order('created_at', { ascending: false })
        .limit(500);
      if (bucketsError) return err('STORAGE_INVENTORY_FAILED', 'Storage inventory could not be loaded.', { status: 503 });

      const rows = bucketRows || [];
      const ids = rows.map((row: { id: string }) => row.id).filter(Boolean);
      let live = new Map<string, { objects: number; sizeBytes: number }>();
      let countsSource: 'live' | 'catalog' = 'live';
      if (ids.length) {
        const { data: objectRows, error: objectError } = await supabaseAdmin
          .from('cloud_storage_objects')
          .select('bucket_id, size_bytes')
          .in('bucket_id', ids)
          .limit(5000);
        if (objectError) countsSource = 'catalog';
        else live = aggregateLiveCounts(objectRows || []);
      }

      const emails = new Map<string, string>();
      const tenantIds = [...new Set(rows.map((row: { tenant_id?: string }) => String(row.tenant_id || '')).filter(Boolean))].slice(0, 80);
      await Promise.all(
        tenantIds.map(async (tenantId) => {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(tenantId);
            if (owner?.user?.email) emails.set(tenantId, owner.user.email);
          } catch {
            /* owner email is optional enrichment */
          }
        })
      );

      return ok({
        buckets: rows.map((row: Record<string, unknown>) =>
          mapAdminBucket(
            row,
            countsSource === 'live' ? live.get(String(row.id)) || { objects: 0, sizeBytes: 0 } : undefined,
            emails.get(String(row.tenant_id || '')) || '',
            countsSource
          )
        ),
        adapter,
        adapterTitle: copy.title,
        adapterDetail: copy.detail,
      });
    }

    if (action === 'list-pages-inventory') {
      const { isUuid, MAX_DEPLOYMENTS, probePagesBuilder } = await import('@/lib/pages/inventory');
      const {
        PAGES_INVENTORY_LIMIT,
        mapAdminPagesDeployment,
        mapAdminPagesProject,
        ownerLookupId,
        staffPagesBackendCopy,
        staffPagesDetailCopy,
        storedLogsForStaff,
        summarizePagesProjects,
      } = await import('@/lib/admin/pagesDesk');
      const probe = await probePagesBuilder();
      const backend = staffPagesBackendCopy(probe);
      const projectId = typeof payload.projectId === 'string' ? payload.projectId.trim() : '';
      const PROJECT_SELECT =
        'id, user_id, tenant_id, name, git_repo, branch, build_command, output_dir, domain, status, last_deploy_at, created_at';

      if (projectId) {
        if (!isUuid(projectId)) {
          return err('INVALID_PROJECT', 'Project id is not valid.', { status: 400 });
        }
        const { data: project, error: projectError } = await supabaseAdmin
          .from('cloud_pages_projects')
          .select(PROJECT_SELECT)
          .eq('id', projectId)
          .maybeSingle();
        if (projectError) return err('PAGES_INVENTORY_FAILED', 'Pages inventory could not be loaded.', { status: 503 });
        if (!project) return err('NOT_FOUND', 'Pages project not found.', { status: 404 });

        const ownerId = ownerLookupId(project as { user_id?: string; tenant_id?: string });
        let ownerEmail = '';
        if (ownerId) {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) ownerEmail = owner.user.email;
          } catch {
            /* owner email is optional enrichment */
          }
        }

        const { data: deploymentRows, error: deploymentError } = await supabaseAdmin
          .from('cloud_deployments')
          .select('id, project_id, status, commit_sha, logs, created_at, completed_at')
          .eq('project_id', projectId)
          .order('created_at', { ascending: false })
          .limit(MAX_DEPLOYMENTS);
        if (deploymentError) return err('PAGES_INVENTORY_FAILED', 'Project detail could not be loaded.', { status: 503 });

        const deployments = (deploymentRows || []).map((row: Record<string, unknown>) =>
          mapAdminPagesDeployment(row, probe),
        );
        const logs = storedLogsForStaff((deploymentRows || [])[0]?.logs);
        const copy = staffPagesDetailCopy(deployments.length, logs.length);
        return ok({
          project: mapAdminPagesProject(project as Record<string, unknown>, probe, ownerEmail),
          deployments,
          logs,
          deploymentsMeta: copy.deployments,
          logsMeta: copy.logs,
          meters: copy.meters,
          adapterTitle: backend.title,
          adapterDetail: backend.detail,
          builder: backend,
        });
      }

      const { data: projectRows, error: projectsError } = await supabaseAdmin
        .from('cloud_pages_projects')
        .select(PROJECT_SELECT)
        .order('created_at', { ascending: false })
        .limit(PAGES_INVENTORY_LIMIT);
      if (projectsError) return err('PAGES_INVENTORY_FAILED', 'Pages inventory could not be loaded.', { status: 503 });

      const rows = projectRows || [];
      const emails = new Map<string, string>();
      const ownerIds = [...new Set(rows.map((row: { user_id?: string; tenant_id?: string }) => ownerLookupId(row)).filter(Boolean))].slice(0, 80);
      await Promise.all(
        ownerIds.map(async (ownerId) => {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) emails.set(ownerId, owner.user.email);
          } catch {
            /* owner email is optional enrichment */
          }
        }),
      );

      const projects = rows.map((row: Record<string, unknown>) =>
        mapAdminPagesProject(row, probe, emails.get(ownerLookupId(row)) || ''),
      );
      return ok({
        projects,
        stats: summarizePagesProjects(projects),
        adapterTitle: backend.title,
        adapterDetail: backend.detail,
        builder: backend,
      });
    }

    if (action === 'list-workers-inventory') {
      const { isUuid, probeWorkerd } = await import('@/lib/workers/inventory');
      const {
        WORKERS_DETAIL_DEPLOY_LIMIT,
        WORKERS_DETAIL_LOG_LIMIT,
        WORKERS_INVENTORY_LIMIT,
        mapAdminWorker,
        mapAdminWorkerDeployment,
        mapAdminWorkerLog,
        ownerLookupId,
        staffWorkersBackendCopy,
        staffWorkersDetailCopy,
        summarizeWorkers,
      } = await import('@/lib/admin/workersDesk');
      const probe = await probeWorkerd();
      const backend = staffWorkersBackendCopy(probe);
      const workerId = typeof payload.workerId === 'string' ? payload.workerId.trim() : '';
      const WORKER_SELECT =
        'id, tenant_id, name, route_pattern, script_code, runtime, memory_limit_mb, cpu_limit_ms, replicas, status, created_at, updated_at';

      const sourceHashFor = (script: unknown) =>
        crypto.createHash('sha256').update(String(script || ''), 'utf8').digest('hex');

      if (workerId) {
        if (!isUuid(workerId)) {
          return err('INVALID_WORKER', 'Worker id is not valid.', { status: 400 });
        }
        const { data: worker, error: workerError } = await supabaseAdmin
          .from('cloud_workers')
          .select(WORKER_SELECT)
          .eq('id', workerId)
          .maybeSingle();
        if (workerError) return err('WORKERS_INVENTORY_FAILED', 'Workers inventory could not be loaded.', { status: 503 });
        if (!worker) return err('NOT_FOUND', 'Worker not found.', { status: 404 });

        const ownerId = ownerLookupId(worker as { tenant_id?: string });
        let ownerEmail = '';
        if (ownerId) {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) ownerEmail = owner.user.email;
          } catch {
            /* owner email is optional enrichment */
          }
        }

        const { data: logRows, error: logError } = await supabaseAdmin
          .from('cloud_worker_logs')
          .select('id, timestamp, level, method, path, status_code, message')
          .eq('worker_id', workerId)
          .order('timestamp', { ascending: false })
          .limit(WORKERS_DETAIL_LOG_LIMIT);
        if (logError) return err('WORKERS_INVENTORY_FAILED', 'Worker detail could not be loaded.', { status: 503 });

        const { data: deploymentRows, error: deploymentError } = await supabaseAdmin
          .from('cloud_worker_deployments')
          .select('id, version, code_hash, status, deployed_at')
          .eq('worker_id', workerId)
          .order('deployed_at', { ascending: false })
          .limit(WORKERS_DETAIL_DEPLOY_LIMIT);
        if (deploymentError) return err('WORKERS_INVENTORY_FAILED', 'Worker detail could not be loaded.', { status: 503 });

        const logs = (logRows || []).map((row: Record<string, unknown>) => mapAdminWorkerLog(row));
        const deployments = (deploymentRows || []).map((row: Record<string, unknown>) =>
          mapAdminWorkerDeployment(row),
        );
        const copy = staffWorkersDetailCopy(logs.length, deployments.length);
        const mapped = mapAdminWorker(worker as Record<string, unknown>, probe, ownerEmail, {
          sourceHash: sourceHashFor((worker as { script_code?: string }).script_code),
          includePreview: true,
        });
        return ok({
          worker: mapped,
          logs,
          deployments,
          logsMeta: copy.logs,
          deploymentsMeta: copy.deployments,
          meters: copy.meters,
          adapterTitle: backend.title,
          adapterDetail: backend.detail,
          runtime: backend,
        });
      }

      const { data: workerRows, error: workersError } = await supabaseAdmin
        .from('cloud_workers')
        .select(WORKER_SELECT)
        .order('created_at', { ascending: false })
        .limit(WORKERS_INVENTORY_LIMIT);
      if (workersError) return err('WORKERS_INVENTORY_FAILED', 'Workers inventory could not be loaded.', { status: 503 });

      const rows = workerRows || [];
      const emails = new Map<string, string>();
      const ownerIds = [...new Set(rows.map((row: { tenant_id?: string }) => ownerLookupId(row)).filter(Boolean))].slice(0, 80);
      await Promise.all(
        ownerIds.map(async (ownerId) => {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) emails.set(ownerId, owner.user.email);
          } catch {
            /* owner email is optional enrichment */
          }
        }),
      );

      const workers = rows.map((row: Record<string, unknown>) =>
        mapAdminWorker(row, probe, emails.get(ownerLookupId(row)) || '', {
          sourceHash: sourceHashFor(row.script_code),
        }),
      );
      return ok({
        workers,
        stats: summarizeWorkers(workers),
        adapterTitle: backend.title,
        adapterDetail: backend.detail,
        runtime: backend,
      });
    }

    if (action === 'list-managed-db-inventory') {
      const { isUuid } = await import('@/lib/managed-db/inventory');
      const {
        MANAGED_DB_INVENTORY_LIMIT,
        MANAGED_DB_STAFF_SELECT_WITH_SECRET,
        mapStaffDatabaseRow,
        ownerLookupId,
        staffManagedDbBackendCopy,
        summarizeManagedDatabases,
      } = await import('@/lib/admin/databasesDesk');
      const backend = staffManagedDbBackendCopy();
      const databaseId = typeof payload.databaseId === 'string' ? payload.databaseId.trim() : '';

      if (databaseId) {
        if (!isUuid(databaseId)) {
          return err('INVALID_DATABASE', 'Database id is not valid.', { status: 400 });
        }
        const { data: row, error: rowError } = await supabaseAdmin
          .from('cloud_databases')
          .select(MANAGED_DB_STAFF_SELECT_WITH_SECRET)
          .eq('id', databaseId)
          .maybeSingle();
        if (rowError) return err('MANAGED_DB_INVENTORY_FAILED', 'Managed database inventory could not be loaded.', { status: 503 });
        if (!row) return err('NOT_FOUND', 'Database not found.', { status: 404 });

        const ownerId = ownerLookupId(row as { user_id?: string; tenant_id?: string });
        let ownerEmail = '';
        if (ownerId) {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) ownerEmail = owner.user.email;
          } catch {
            /* owner email is optional enrichment */
          }
        }

        return ok({
          database: mapStaffDatabaseRow(row as Record<string, unknown>, ownerEmail),
          adapterTitle: backend.title,
          adapterDetail: backend.detail,
          queryRunner: backend.queryRunner,
        });
      }

      const { data: databaseRows, error: databasesError } = await supabaseAdmin
        .from('cloud_databases')
        .select(MANAGED_DB_STAFF_SELECT_WITH_SECRET)
        .order('created_at', { ascending: false })
        .limit(MANAGED_DB_INVENTORY_LIMIT);
      if (databasesError) {
        return err('MANAGED_DB_INVENTORY_FAILED', 'Managed database inventory could not be loaded.', { status: 503 });
      }

      const rows = databaseRows || [];
      const emails = new Map<string, string>();
      const ownerIds = [...new Set(rows.map((row: { user_id?: string; tenant_id?: string }) => ownerLookupId(row)).filter(Boolean))].slice(0, 80);
      await Promise.all(
        ownerIds.map(async (ownerId) => {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) emails.set(ownerId, owner.user.email);
          } catch {
            /* owner email is optional enrichment */
          }
        }),
      );

      const databases = rows.map((row: Record<string, unknown>) =>
        mapStaffDatabaseRow(row, emails.get(ownerLookupId(row)) || ''),
      );
      return ok({
        databases,
        stats: summarizeManagedDatabases(databases),
        adapterTitle: backend.title,
        adapterDetail: backend.detail,
        queryRunner: backend.queryRunner,
      });
    }

    if (action === 'record-managed-db-host') {
      const { isUuid } = await import('@/lib/managed-db/inventory');
      const {
        MANAGED_DB_STAFF_SELECT_WITH_SECRET,
        mapStaffDatabaseRow,
        ownerLookupId,
        planStaffManagedDbHost,
      } = await import('@/lib/admin/databasesDesk');
      const databaseId = typeof payload.databaseId === 'string' ? payload.databaseId.trim() : String(payload.id || '').trim();
      if (!isUuid(databaseId)) {
        return err('INVALID_DATABASE', 'Database id is not valid.', { status: 400 });
      }
      const { data: current, error: currentError } = await supabaseAdmin
        .from('cloud_databases')
        .select(MANAGED_DB_STAFF_SELECT_WITH_SECRET)
        .eq('id', databaseId)
        .maybeSingle();
      if (currentError) return err('MANAGED_DB_RECORD_FAILED', 'Database host could not be recorded.', { status: 503 });
      if (!current) return err('NOT_FOUND', 'Database not found.', { status: 404 });
      const planned = planStaffManagedDbHost({
        host: payload.host,
        port: payload.port,
        databaseName: payload.database_name ?? payload.databaseName,
        username: payload.username,
        secret: payload.secret ?? payload.connection_secret ?? payload.password,
        engine: (current as { engine?: unknown }).engine,
        currentSecret: (current as { connection_secret?: unknown }).connection_secret,
        currentStatus: (current as { status?: unknown }).status,
      });
      if (!planned.ok) return err('INVALID_HOST', planned.error, { status: 400 });
      const { data: updated, error: updateError } = await supabaseAdmin
        .from('cloud_databases')
        .update({
          host: planned.host,
          port: planned.port,
          database_name: planned.databaseName,
          username: planned.username,
          connection_secret: planned.secret,
          status: planned.status,
          updated_at: new Date().toISOString(),
        })
        .eq('id', databaseId)
        .select(MANAGED_DB_STAFF_SELECT_WITH_SECRET)
        .maybeSingle();
      if (updateError || !updated) {
        return err('MANAGED_DB_RECORD_FAILED', 'Database host could not be recorded.', { status: 503 });
      }
      const ownerId = ownerLookupId(updated as { user_id?: string; tenant_id?: string });
      let ownerEmail = '';
      if (ownerId) {
        try {
          const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
          if (owner?.user?.email) ownerEmail = owner.user.email;
        } catch {
          /* owner email is optional enrichment */
        }
      }
      await logActivity('managed_db_host_recorded', `Recorded host for database ${databaseId}`, {
        id: databaseId,
        hostRecorded: true,
        credentialsRecorded: true,
      });
      return ok({
        database: mapStaffDatabaseRow(updated as Record<string, unknown>, ownerEmail),
      });
    }

    if (action === 'list-tunnels-inventory') {
      const { isUuid } = await import('@/lib/tunnel/inventory');
      const { probeTunnelIngress } = await import('@/lib/tunnel/probe');
      const {
        TUNNELS_INVENTORY_LIMIT,
        TUNNEL_STAFF_SELECT,
        mapAdminTunnel,
        ownerLookupId,
        staffTunnelsBackendCopy,
        summarizeTunnels,
      } = await import('@/lib/admin/tunnelsDesk');
      const probe = await probeTunnelIngress();
      const backend = staffTunnelsBackendCopy(probe);
      const tunnelId = typeof payload.tunnelId === 'string' ? payload.tunnelId.trim() : '';

      if (tunnelId) {
        if (!isUuid(tunnelId)) {
          return err('INVALID_TUNNEL', 'Tunnel id is not valid.', { status: 400 });
        }
        const { data: row, error: rowError } = await supabaseAdmin
          .from('cloud_tunnels')
          .select(TUNNEL_STAFF_SELECT)
          .eq('id', tunnelId)
          .maybeSingle();
        if (rowError) return err('TUNNELS_INVENTORY_FAILED', 'Tunnel inventory could not be loaded.', { status: 503 });
        if (!row) return err('NOT_FOUND', 'Tunnel not found.', { status: 404 });

        const ownerId = ownerLookupId(row as { user_id?: string; tenant_id?: string });
        let ownerEmail = '';
        if (ownerId) {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) ownerEmail = owner.user.email;
          } catch {
            /* owner email is optional enrichment */
          }
        }

        return ok({
          tunnel: mapAdminTunnel(row as Record<string, unknown>, probe, ownerEmail),
          adapterTitle: backend.title,
          adapterDetail: backend.detail,
          ingress: { configured: backend.configured, reachable: backend.reachable, fleet: false },
        });
      }

      const { data: tunnelRows, error: tunnelsError } = await supabaseAdmin
        .from('cloud_tunnels')
        .select(TUNNEL_STAFF_SELECT)
        .order('created_at', { ascending: false })
        .limit(TUNNELS_INVENTORY_LIMIT);
      if (tunnelsError) {
        return err('TUNNELS_INVENTORY_FAILED', 'Tunnel inventory could not be loaded.', { status: 503 });
      }

      const rows = tunnelRows || [];
      const emails = new Map<string, string>();
      const ownerIds = [...new Set(rows.map((row: { user_id?: string; tenant_id?: string }) => ownerLookupId(row)).filter(Boolean))].slice(0, 80);
      await Promise.all(
        ownerIds.map(async (ownerId) => {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) emails.set(ownerId, owner.user.email);
          } catch {
            /* owner email is optional enrichment */
          }
        }),
      );

      const tunnels = rows.map((row: Record<string, unknown>) =>
        mapAdminTunnel(row, probe, emails.get(ownerLookupId(row)) || ''),
      );
      return ok({
        tunnels,
        stats: summarizeTunnels(tunnels),
        adapterTitle: backend.title,
        adapterDetail: backend.detail,
        ingress: { configured: backend.configured, reachable: backend.reachable, fleet: false },
      });
    }

    if (action === 'manage-tunnel') {
      const { isUuid } = await import('@/lib/tunnel/inventory');
      const { dropRelay } = await import('@/lib/tunnel/relay');
      const tunnelId = typeof payload.tunnelId === 'string' ? payload.tunnelId.trim() : '';
      const verb = String(payload.verb || '').trim().toLowerCase();
      if (!isUuid(tunnelId)) return err('INVALID_TUNNEL', 'Tunnel id is not valid.', { status: 400 });
      if (!['pause', 'resume', 'revoke'].includes(verb)) {
        return err('BAD_REQUEST', 'Choose pause, resume, or revoke.', { status: 400 });
      }
      const { data: existing, error: existingError } = await supabaseAdmin
        .from('cloud_tunnels')
        .select('id, name')
        .eq('id', tunnelId)
        .maybeSingle();
      if (existingError) return err('TUNNEL_MANAGE_FAILED', 'The tunnel could not be updated.', { status: 503 });
      if (!existing) return err('NOT_FOUND', 'Tunnel not found.', { status: 404 });
      if (verb === 'revoke') {
        const { error: deleteError } = await supabaseAdmin.from('cloud_tunnels').delete().eq('id', tunnelId);
        if (deleteError) return err('TUNNEL_MANAGE_FAILED', 'The tunnel was not revoked.', { status: 503 });
        dropRelay(tunnelId);
        return ok({ revoked: true, id: tunnelId });
      }
      const paused = verb === 'pause';
      const { error: updateError } = await supabaseAdmin
        .from('cloud_tunnels')
        .update({ paused, status: paused ? 'offline' : 'provisioning' })
        .eq('id', tunnelId);
      if (updateError) return err('TUNNEL_MANAGE_FAILED', 'The tunnel could not be updated.', { status: 503 });
      if (paused) dropRelay(tunnelId);
      return ok({ id: tunnelId, paused });
    }

    if (action === 'list-containers-inventory') {
      const { isUuid, MAX_WORKLOAD_ROWS, WORKLOAD_TABLE, probeOrchestrator } = await import('@/lib/containers/inventory');
      const {
        CONTAINERS_INVENTORY_LIMIT,
        CONTAINERS_WORKLOAD_SCAN_LIMIT,
        CONTAINER_STAFF_SELECT,
        CONTAINER_WORKLOAD_STAFF_SELECT,
        countWorkloadsByNamespace,
        groupImagesByNamespace,
        mapAdminNamespace,
        mapAdminWorkload,
        ownerLookupId,
        staffContainersBackendCopy,
        staffContainersDetailCopy,
        summarizeNamespaces,
      } = await import('@/lib/admin/containersDesk');
      const probe = await probeOrchestrator();
      const backend = staffContainersBackendCopy(probe);
      const namespaceId = typeof payload.namespaceId === 'string' ? payload.namespaceId.trim() : '';

      if (namespaceId) {
        if (!isUuid(namespaceId)) {
          return err('INVALID_NAMESPACE', 'Namespace id is not valid.', { status: 400 });
        }
        const { data: row, error: rowError } = await supabaseAdmin
          .from('cloud_containers')
          .select(CONTAINER_STAFF_SELECT)
          .eq('id', namespaceId)
          .maybeSingle();
        if (rowError) return err('CONTAINERS_INVENTORY_FAILED', 'Container inventory could not be loaded.', { status: 503 });
        if (!row) return err('NOT_FOUND', 'Namespace not found.', { status: 404 });

        const ownerId = ownerLookupId(row as { user_id?: string; tenant_id?: string });
        let ownerEmail = '';
        if (ownerId) {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) ownerEmail = owner.user.email;
          } catch {
            /* owner email is optional enrichment */
          }
        }

        const { data: workloadRows, error: workloadError } = await supabaseAdmin
          .from(WORKLOAD_TABLE)
          .select(CONTAINER_WORKLOAD_STAFF_SELECT)
          .eq('namespace_id', namespaceId)
          .order('created_at', { ascending: false })
          .limit(MAX_WORKLOAD_ROWS);
        const workloadsAvailable = !workloadError;
        const workloads = workloadsAvailable
          ? (workloadRows || []).map((item: Record<string, unknown>) => mapAdminWorkload(item, probe))
          : [];
        const images = workloads.map((item) => item.image).filter(Boolean);
        const copy = staffContainersDetailCopy(workloadsAvailable, workloads.length);
        return ok({
          namespace: mapAdminNamespace(
            row as Record<string, unknown>,
            probe,
            ownerEmail,
            images,
            workloadsAvailable ? workloads.length : null,
          ),
          workloads,
          workloadsMeta: copy.workloads,
          logsMeta: copy.logs,
          meters: copy.meters,
          adapterTitle: backend.title,
          adapterDetail: backend.detail,
          orchestrator: { configured: backend.configured, reachable: backend.reachable, loopback: backend.loopback, fleet: false },
        });
      }

      const { data: namespaceRows, error: namespacesError } = await supabaseAdmin
        .from('cloud_containers')
        .select(CONTAINER_STAFF_SELECT)
        .order('created_at', { ascending: false })
        .limit(CONTAINERS_INVENTORY_LIMIT);
      if (namespacesError) {
        return err('CONTAINERS_INVENTORY_FAILED', 'Container inventory could not be loaded.', { status: 503 });
      }

      const rows = namespaceRows || [];
      const ids = rows.map((item: { id?: string }) => String(item.id || '')).filter(Boolean);
      let imagesByNs = new Map<string, string[]>();
      let countsByNs = new Map<string, number>();
      let workloadsAvailable = true;
      if (ids.length) {
        const { data: workloadRows, error: workloadError } = await supabaseAdmin
          .from(WORKLOAD_TABLE)
          .select('namespace_id, image')
          .in('namespace_id', ids)
          .limit(CONTAINERS_WORKLOAD_SCAN_LIMIT);
        if (workloadError) workloadsAvailable = false;
        else {
          imagesByNs = groupImagesByNamespace(workloadRows || []);
          countsByNs = countWorkloadsByNamespace(workloadRows || []);
        }
      }

      const emails = new Map<string, string>();
      const ownerIds = [...new Set(rows.map((item: { user_id?: string; tenant_id?: string }) => ownerLookupId(item)).filter(Boolean))].slice(0, 80);
      await Promise.all(
        ownerIds.map(async (ownerId) => {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) emails.set(ownerId, owner.user.email);
          } catch {
            /* owner email is optional enrichment */
          }
        }),
      );

      const namespaces = rows.map((item: Record<string, unknown>) =>
        mapAdminNamespace(
          item,
          probe,
          emails.get(ownerLookupId(item)) || '',
          imagesByNs.get(String(item.id || '')) || [],
          workloadsAvailable ? countsByNs.get(String(item.id || '')) || 0 : null,
        ),
      );
      return ok({
        namespaces,
        stats: summarizeNamespaces(namespaces),
        adapterTitle: backend.title,
        adapterDetail: backend.detail,
        orchestrator: { configured: backend.configured, reachable: backend.reachable, loopback: backend.loopback, fleet: false },
      });
    }

    if (action === 'list-dns-inventory') {
      const {
        DNS_INVENTORY_LIMIT,
        DNS_RECORD_SCAN_LIMIT,
        DNS_RECORD_STAFF_SELECT,
        DNS_ZONE_STAFF_SELECT,
        countRecordsByZone,
        isUuid,
        mapAdminRecord,
        mapAdminZone,
        ownerLookupId,
        probePowerDns,
        staffDnsBackendCopy,
        staffNameserverNote,
        staffRecordsCopy,
        summarizeZones,
      } = await import('@/lib/admin/dnsDesk');
      const probe = await probePowerDns();
      const backend = staffDnsBackendCopy(probe);
      const zoneId = typeof payload.zoneId === 'string' ? payload.zoneId.trim() : '';
      const includeRecords = payload.includeRecords === true;

      if (zoneId) {
        if (!isUuid(zoneId)) {
          return err('INVALID_ZONE', 'Zone id is not valid.', { status: 400 });
        }
        const { data: row, error: rowError } = await supabaseAdmin
          .from('cloud_dns_zones')
          .select(DNS_ZONE_STAFF_SELECT)
          .eq('id', zoneId)
          .maybeSingle();
        if (rowError) return err('DNS_INVENTORY_FAILED', 'DNS inventory could not be loaded.', { status: 503 });
        if (!row) return err('NOT_FOUND', 'DNS zone not found.', { status: 404 });

        const ownerId = ownerLookupId(row as { tenant_id?: string });
        let ownerEmail = '';
        if (ownerId) {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) ownerEmail = owner.user.email;
          } catch {
            /* owner email is optional enrichment */
          }
        }

        const { data: recordRows, error: recordError } = await supabaseAdmin
          .from('cloud_dns_records')
          .select(DNS_RECORD_STAFF_SELECT)
          .eq('zone_id', zoneId)
          .order('created_at', { ascending: true })
          .limit(DNS_RECORD_SCAN_LIMIT);
        const recordsAvailable = !recordError;
        const zone = mapAdminZone(
          row as Record<string, unknown>,
          probe,
          ownerEmail,
          recordsAvailable ? (recordRows || []).length : null,
        );
        const records = recordsAvailable
          ? (recordRows || []).map((item: Record<string, unknown>) => mapAdminRecord(item, zone.domain, probe))
          : [];
        return ok({
          zone,
          records,
          recordsMeta: staffRecordsCopy(recordsAvailable, records.length),
          nameserverNote: staffNameserverNote(zone),
          adapterTitle: backend.title,
          adapterDetail: backend.detail,
          powerdns: { configured: backend.configured, reachable: backend.reachable, fleet: false, anycast: false },
        });
      }

      const { data: zoneRows, error: zonesError } = await supabaseAdmin
        .from('cloud_dns_zones')
        .select(DNS_ZONE_STAFF_SELECT)
        .order('created_at', { ascending: false })
        .limit(DNS_INVENTORY_LIMIT);
      if (zonesError) {
        return err('DNS_INVENTORY_FAILED', 'DNS inventory could not be loaded.', { status: 503 });
      }

      const rows = zoneRows || [];
      const ids = rows.map((item: { id?: string }) => String(item.id || '')).filter(Boolean);
      let countsByZone = new Map<string, number>();
      let recordsAvailable = true;
      let scannedRecords: Record<string, unknown>[] = [];
      if (ids.length) {
        const { data: recordRows, error: recordError } = await supabaseAdmin
          .from('cloud_dns_records')
          .select(DNS_RECORD_STAFF_SELECT)
          .in('zone_id', ids)
          .limit(DNS_RECORD_SCAN_LIMIT);
        if (recordError) recordsAvailable = false;
        else {
          scannedRecords = recordRows || [];
          countsByZone = countRecordsByZone(scannedRecords);
        }
      }

      const emails = new Map<string, string>();
      const ownerIds = [...new Set(rows.map((item: { tenant_id?: string }) => ownerLookupId(item)).filter(Boolean))].slice(0, 80);
      await Promise.all(
        ownerIds.map(async (ownerId) => {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) emails.set(ownerId, owner.user.email);
          } catch {
            /* owner email is optional enrichment */
          }
        }),
      );

      const zones = rows.map((item: Record<string, unknown>) =>
        mapAdminZone(
          item,
          probe,
          emails.get(ownerLookupId(item)) || '',
          recordsAvailable ? countsByZone.get(String(item.id || '')) || 0 : null,
        ),
      );
      const domainById = new Map(zones.map((zone) => [zone.id, zone.domain]));
      const records = includeRecords && recordsAvailable
        ? scannedRecords.map((item) => mapAdminRecord(item, domainById.get(String(item.zone_id || '')) || '', probe))
        : [];
      return ok({
        zones,
        records,
        stats: summarizeZones(zones),
        adapterTitle: backend.title,
        adapterDetail: backend.detail,
        powerdns: { configured: backend.configured, reachable: backend.reachable, fleet: false, anycast: false },
      });
    }

    if (action === 'list-kv-inventory') {
      const {
        KV_ENTRY_DETAIL_LIMIT,
        KV_ENTRY_DETAIL_SELECT,
        KV_ENTRY_LIST_SELECT,
        KV_ENTRY_SCAN_LIMIT,
        KV_ENTRY_SIZE_SELECT,
        KV_INVENTORY_LIMIT,
        KV_NAMESPACE_STAFF_SELECT,
        aggregateEntryStats,
        isUuid,
        latestUpdatedAt,
        mapAdminKeyDetail,
        mapAdminKeyIndex,
        mapAdminNamespace,
        ownerLookupId,
        parseStaffKvKey,
        staffKeysCopy,
        staffKvBackendCopy,
        summarizeNamespaces,
      } = await import('@/lib/admin/kvDesk');
      const backend = staffKvBackendCopy();
      const namespaceId = typeof payload.namespaceId === 'string' ? payload.namespaceId.trim() : '';
      const includeKeys = payload.includeKeys === true;
      const requestedKey = parseStaffKvKey(payload.key);

      if (payload.key !== undefined && payload.key !== null && payload.key !== '' && !requestedKey) {
        return err('INVALID_KEY', 'Key is not valid.', { status: 400 });
      }

      if (namespaceId) {
        if (!isUuid(namespaceId)) {
          return err('INVALID_NAMESPACE', 'Namespace id is not valid.', { status: 400 });
        }
        const { data: row, error: rowError } = await supabaseAdmin
          .from('cloud_kv_namespaces')
          .select(KV_NAMESPACE_STAFF_SELECT)
          .eq('id', namespaceId)
          .maybeSingle();
        if (rowError) return err('KV_INVENTORY_FAILED', 'KV inventory could not be loaded.', { status: 503 });
        if (!row) return err('NOT_FOUND', 'KV namespace not found.', { status: 404 });

        const ownerId = ownerLookupId(row as { user_id?: string });
        let ownerEmail = '';
        if (ownerId) {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) ownerEmail = owner.user.email;
          } catch {
            /* owner email is optional enrichment */
          }
        }
        const tenantId = String((row as { user_id?: string }).user_id || '');

        if (requestedKey) {
          const { data: entryRow, error: entryError } = await supabaseAdmin
            .from('cloud_kv_entries')
            .select(KV_ENTRY_DETAIL_SELECT)
            .eq('namespace_id', namespaceId)
            .eq('key', requestedKey)
            .maybeSingle();
          if (entryError) return err('KV_INVENTORY_FAILED', 'KV inventory could not be loaded.', { status: 503 });
          if (!entryRow) return err('NOT_FOUND', 'KV key not found.', { status: 404 });
          const namespace = mapAdminNamespace(row as Record<string, unknown>, ownerEmail);
          return ok({
            namespace,
            entry: mapAdminKeyDetail(entryRow as Record<string, unknown>, namespace.name, ownerEmail, tenantId),
            adapterTitle: backend.title,
            adapterDetail: backend.detail,
            store: { edge: false, replication: false },
          });
        }

        const { data: entryRows, error: entryError } = await supabaseAdmin
          .from('cloud_kv_entries')
          .select(KV_ENTRY_LIST_SELECT)
          .eq('namespace_id', namespaceId)
          .order('key', { ascending: true })
          .limit(KV_ENTRY_DETAIL_LIMIT);
        const keysAvailable = !entryError;
        let sizeByKey = new Map<string, number>();
        let keyCount: number | null = keysAvailable ? 0 : null;
        let sizeBytes: number | null = keysAvailable ? 0 : null;
        let updatedAt = '';
        if (keysAvailable) {
          const { data: sizeRows, error: sizeError } = await supabaseAdmin
            .from('cloud_kv_entries')
            .select(KV_ENTRY_SIZE_SELECT)
            .eq('namespace_id', namespaceId)
            .limit(KV_ENTRY_DETAIL_LIMIT);
          if (!sizeError) {
            const stats = aggregateEntryStats(sizeRows || []);
            sizeByKey = stats.sizeByKey;
            const counted = stats.counts.get(namespaceId);
            keyCount = counted?.keyCount || 0;
            sizeBytes = counted?.sizeBytes || 0;
          } else {
            keyCount = null;
            sizeBytes = null;
          }
          updatedAt = latestUpdatedAt(entryRows || []).get(namespaceId) || '';
        }
        const namespace = mapAdminNamespace(
          row as Record<string, unknown>,
          ownerEmail,
          keyCount,
          sizeBytes,
          updatedAt,
        );
        const keys = keysAvailable
          ? (entryRows || []).map((item: Record<string, unknown>) =>
              mapAdminKeyIndex(
                item,
                namespace.name,
                ownerEmail,
                tenantId,
                sizeByKey.get(`${namespaceId}:${String(item.key || '')}`) || 0,
              ),
            )
          : [];
        return ok({
          namespace,
          keys,
          keysMeta: staffKeysCopy(keysAvailable, keys.length),
          adapterTitle: backend.title,
          adapterDetail: backend.detail,
          store: { edge: false, replication: false },
        });
      }

      const { data: namespaceRows, error: namespacesError } = await supabaseAdmin
        .from('cloud_kv_namespaces')
        .select(KV_NAMESPACE_STAFF_SELECT)
        .order('created_at', { ascending: false })
        .limit(KV_INVENTORY_LIMIT);
      if (namespacesError) {
        return err('KV_INVENTORY_FAILED', 'KV inventory could not be loaded.', { status: 503 });
      }

      const rows = namespaceRows || [];
      const ids = rows.map((item: { id?: string }) => String(item.id || '')).filter(Boolean);
      let keysAvailable = true;
      let scannedEntries: Record<string, unknown>[] = [];
      let sizeByKey = new Map<string, number>();
      let counts = new Map<string, { keyCount: number; sizeBytes: number; updatedAt: string }>();
      let updatedByNs = new Map<string, string>();
      if (ids.length) {
        const { data: entryRows, error: entryError } = await supabaseAdmin
          .from('cloud_kv_entries')
          .select(KV_ENTRY_LIST_SELECT)
          .in('namespace_id', ids)
          .limit(KV_ENTRY_SCAN_LIMIT);
        if (entryError) keysAvailable = false;
        else {
          scannedEntries = entryRows || [];
          updatedByNs = latestUpdatedAt(scannedEntries);
          const { data: sizeRows, error: sizeError } = await supabaseAdmin
            .from('cloud_kv_entries')
            .select(KV_ENTRY_SIZE_SELECT)
            .in('namespace_id', ids)
            .limit(KV_ENTRY_SCAN_LIMIT);
          if (sizeError) keysAvailable = false;
          else {
            const stats = aggregateEntryStats(sizeRows || []);
            sizeByKey = stats.sizeByKey;
            counts = stats.counts;
          }
        }
      }

      const emails = new Map<string, string>();
      const ownerIds = [...new Set(rows.map((item: { user_id?: string }) => ownerLookupId(item)).filter(Boolean))].slice(0, 80);
      await Promise.all(
        ownerIds.map(async (ownerId) => {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) emails.set(ownerId, owner.user.email);
          } catch {
            /* owner email is optional enrichment */
          }
        }),
      );

      const namespaces = rows.map((item: Record<string, unknown>) => {
        const id = String(item.id || '');
        const counted = counts.get(id);
        return mapAdminNamespace(
          item,
          emails.get(ownerLookupId(item)) || '',
          keysAvailable ? counted?.keyCount || 0 : null,
          keysAvailable ? counted?.sizeBytes || 0 : null,
          updatedByNs.get(id) || '',
        );
      });
      const nameById = new Map(namespaces.map((item) => [item.id, item.name]));
      const ownerById = new Map(namespaces.map((item) => [item.id, item]));
      const keys = includeKeys && keysAvailable
        ? scannedEntries.map((item) => {
            const nsId = String(item.namespace_id || '');
            const ns = ownerById.get(nsId);
            return mapAdminKeyIndex(
              item,
              nameById.get(nsId) || '',
              ns?.ownerEmail || '',
              ns?.tenantId || String(item.user_id || ''),
              sizeByKey.get(`${nsId}:${String(item.key || '')}`) || 0,
            );
          })
        : [];
      return ok({
        namespaces,
        keys,
        stats: summarizeNamespaces(namespaces),
        adapterTitle: backend.title,
        adapterDetail: backend.detail,
        store: { edge: false, replication: false },
      });
    }

    if (action === 'list-queues-inventory') {
      const { isUuid } = await import('@/lib/queues/inventory');
      const {
        QUEUE_MESSAGE_DETAIL_LIMIT,
        QUEUE_MESSAGE_META_SELECT,
        QUEUE_MESSAGE_SCAN_LIMIT,
        QUEUE_MESSAGE_TABLE,
        QUEUE_STAFF_SELECT,
        QUEUES_INVENTORY_LIMIT,
        aggregateMessageStats,
        mapAdminMessageMeta,
        mapAdminQueue,
        ownerLookupId,
        probeQueueBroker,
        staffMessagesCopy,
        staffQueuesBackendCopy,
        summarizeQueues,
      } = await import('@/lib/admin/queuesDesk');
      const probe = await probeQueueBroker();
      const backend = staffQueuesBackendCopy(probe);
      const queueId = typeof payload.queueId === 'string' ? payload.queueId.trim() : '';

      if (queueId) {
        if (!isUuid(queueId)) {
          return err('INVALID_QUEUE', 'Queue id is not valid.', { status: 400 });
        }
        const { data: row, error: rowError } = await supabaseAdmin
          .from('cloud_queues')
          .select(QUEUE_STAFF_SELECT)
          .eq('id', queueId)
          .maybeSingle();
        if (rowError) return err('QUEUES_INVENTORY_FAILED', 'Queues inventory could not be loaded.', { status: 503 });
        if (!row) return err('NOT_FOUND', 'Queue not found.', { status: 404 });

        const ownerId = ownerLookupId(row as { user_id?: string; tenant_id?: string });
        let ownerEmail = '';
        if (ownerId) {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) ownerEmail = owner.user.email;
          } catch {
            /* owner email is optional enrichment */
          }
        }

        const { data: messageRows, error: messageError } = await supabaseAdmin
          .from(QUEUE_MESSAGE_TABLE)
          .select(QUEUE_MESSAGE_META_SELECT)
          .eq('queue_id', queueId)
          .order('created_at', { ascending: false })
          .limit(QUEUE_MESSAGE_DETAIL_LIMIT);
        const messagesAvailable = !messageError;
        const stats = messagesAvailable ? aggregateMessageStats(messageRows || []).get(queueId) : undefined;
        const queue = mapAdminQueue(
          row as Record<string, unknown>,
          probe,
          ownerEmail,
          messagesAvailable ? stats?.messageCount || 0 : null,
          messagesAvailable ? stats?.lastMessageAt || null : null,
        );
        const messages = messagesAvailable
          ? (messageRows || []).map((item: Record<string, unknown>) => mapAdminMessageMeta(item))
          : [];
        return ok({
          queue,
          messages,
          messagesMeta: staffMessagesCopy(messagesAvailable, messages.length),
          adapterTitle: backend.title,
          adapterDetail: backend.detail,
          broker: {
            configured: backend.configured,
            reachable: backend.reachable,
            loopback: backend.loopback,
            fleet: false,
            exactlyOnce: false,
          },
        });
      }

      const { data: queueRows, error: queuesError } = await supabaseAdmin
        .from('cloud_queues')
        .select(QUEUE_STAFF_SELECT)
        .order('created_at', { ascending: false })
        .limit(QUEUES_INVENTORY_LIMIT);
      if (queuesError) {
        return err('QUEUES_INVENTORY_FAILED', 'Queues inventory could not be loaded.', { status: 503 });
      }

      const rows = queueRows || [];
      const ids = rows.map((item: { id?: string }) => String(item.id || '')).filter(Boolean);
      let messagesAvailable = true;
      let messageStats = new Map<string, { messageCount: number; lastMessageAt: string }>();
      if (ids.length) {
        const { data: scanned, error: messageError } = await supabaseAdmin
          .from(QUEUE_MESSAGE_TABLE)
          .select(QUEUE_MESSAGE_META_SELECT)
          .in('queue_id', ids)
          .limit(QUEUE_MESSAGE_SCAN_LIMIT);
        if (messageError) messagesAvailable = false;
        else messageStats = aggregateMessageStats(scanned || []);
      }

      const emails = new Map<string, string>();
      const ownerIds = [...new Set(rows.map((item: { user_id?: string; tenant_id?: string }) => ownerLookupId(item)).filter(Boolean))].slice(0, 80);
      await Promise.all(
        ownerIds.map(async (ownerId) => {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) emails.set(ownerId, owner.user.email);
          } catch {
            /* owner email is optional enrichment */
          }
        }),
      );

      const queues = rows.map((item: Record<string, unknown>) => {
        const id = String(item.id || '');
        const counted = messageStats.get(id);
        return mapAdminQueue(
          item,
          probe,
          emails.get(ownerLookupId(item)) || '',
          messagesAvailable ? counted?.messageCount || 0 : null,
          messagesAvailable ? counted?.lastMessageAt || null : null,
        );
      });
      return ok({
        queues,
        stats: summarizeQueues(queues),
        adapterTitle: backend.title,
        adapterDetail: backend.detail,
        broker: {
          configured: backend.configured,
          reachable: backend.reachable,
          loopback: backend.loopback,
          fleet: false,
          exactlyOnce: false,
        },
      });
    }

    if (action === 'list-cdn-inventory') {
      const { isUuid } = await import('@/lib/cdn/inventory');
      const {
        CDN_INVENTORY_LIMIT,
        CDN_STAFF_SELECT,
        mapAdminCdnPolicy,
        ownerLookupId,
        staffCdnBackendCopy,
        summarizePolicies,
      } = await import('@/lib/admin/cdnDesk');
      const backend = staffCdnBackendCopy();
      const policyId = typeof payload.policyId === 'string' ? payload.policyId.trim() : '';

      if (policyId) {
        if (!isUuid(policyId)) {
          return err('INVALID_POLICY', 'CDN policy id is not valid.', { status: 400 });
        }
        const { data: row, error: rowError } = await supabaseAdmin
          .from('edge_cdn_policies')
          .select(CDN_STAFF_SELECT)
          .eq('id', policyId)
          .maybeSingle();
        if (rowError) return err('CDN_INVENTORY_FAILED', 'CDN inventory could not be loaded.', { status: 503 });
        if (!row) return err('NOT_FOUND', 'CDN policy not found.', { status: 404 });

        const ownerId = ownerLookupId(row as { user_id?: string; org_id?: string });
        let ownerEmail = '';
        if (ownerId) {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) ownerEmail = owner.user.email;
          } catch {
            /* owner email is optional enrichment */
          }
        }

        return ok({
          policy: mapAdminCdnPolicy(row as Record<string, unknown>, ownerEmail),
          adapterTitle: backend.title,
          adapterDetail: backend.detail,
          adapter: {
            configured: backend.configured,
            reachable: backend.reachable,
            fleet: false,
            cacheHits: false,
            popMap: false,
          },
          meters: backend.meters,
          honesty: backend.honesty,
        });
      }

      const { data: policyRows, error: policiesError } = await supabaseAdmin
        .from('edge_cdn_policies')
        .select(CDN_STAFF_SELECT)
        .order('created_at', { ascending: false })
        .limit(CDN_INVENTORY_LIMIT);
      if (policiesError) {
        return err('CDN_INVENTORY_FAILED', 'CDN inventory could not be loaded.', { status: 503 });
      }

      const rows = policyRows || [];
      const emails = new Map<string, string>();
      const ownerIds = [...new Set(rows.map((item: { user_id?: string; org_id?: string }) => ownerLookupId(item)).filter(Boolean))].slice(0, 80);
      await Promise.all(
        ownerIds.map(async (ownerId) => {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) emails.set(ownerId, owner.user.email);
          } catch {
            /* owner email is optional enrichment */
          }
        }),
      );

      const policies = rows.map((item: Record<string, unknown>) =>
        mapAdminCdnPolicy(item, emails.get(ownerLookupId(item)) || ''),
      );
      return ok({
        policies,
        stats: summarizePolicies(policies),
        adapterTitle: backend.title,
        adapterDetail: backend.detail,
        adapter: {
          configured: backend.configured,
          reachable: backend.reachable,
          fleet: false,
          cacheHits: false,
          popMap: false,
        },
        meters: backend.meters,
        honesty: backend.honesty,
      });
    }

    if (action === 'list-waf-inventory') {
      const { isUuid } = await import('@/lib/waf/inventory');
      const {
        WAF_INVENTORY_LIMIT,
        WAF_STAFF_SELECT,
        WAF_STAFF_SELECT_CORE,
        isMissingWafColumn,
        mapAdminWafPolicy,
        ownerLookupId,
        staffWafBackendCopy,
        summarizePolicies,
      } = await import('@/lib/admin/wafDesk');
      const backend = staffWafBackendCopy();
      const policyId = typeof payload.policyId === 'string' ? payload.policyId.trim() : '';

      if (policyId) {
        if (!isUuid(policyId)) {
          return err('INVALID_POLICY', 'WAF policy id is not valid.', { status: 400 });
        }
        let { data: row, error: rowError } = await supabaseAdmin
          .from('edge_waf_policies')
          .select(WAF_STAFF_SELECT)
          .eq('id', policyId)
          .maybeSingle();
        if (rowError && isMissingWafColumn(rowError)) {
          const fallback = await supabaseAdmin
            .from('edge_waf_policies')
            .select(WAF_STAFF_SELECT_CORE)
            .eq('id', policyId)
            .maybeSingle();
          row = fallback.data as typeof row;
          rowError = fallback.error;
        }
        if (rowError) return err('WAF_INVENTORY_FAILED', 'WAF inventory could not be loaded.', { status: 503 });
        if (!row) return err('NOT_FOUND', 'WAF policy not found.', { status: 404 });

        const ownerId = ownerLookupId(row as { user_id?: string; org_id?: string });
        let ownerEmail = '';
        if (ownerId) {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) ownerEmail = owner.user.email;
          } catch {
            /* owner email is optional enrichment */
          }
        }

        return ok({
          policy: mapAdminWafPolicy(row as Record<string, unknown>, ownerEmail),
          adapterTitle: backend.title,
          adapterDetail: backend.detail,
          adapter: {
            configured: backend.configured,
            reachable: backend.reachable,
            fleet: false,
            hits: false,
            blocked: false,
          },
          meters: backend.meters,
          honesty: backend.honesty,
        });
      }

      let { data: policyRows, error: policiesError } = await supabaseAdmin
        .from('edge_waf_policies')
        .select(WAF_STAFF_SELECT)
        .order('created_at', { ascending: false })
        .limit(WAF_INVENTORY_LIMIT);
      if (policiesError && isMissingWafColumn(policiesError)) {
        const fallback = await supabaseAdmin
          .from('edge_waf_policies')
          .select(WAF_STAFF_SELECT_CORE)
          .order('created_at', { ascending: false })
          .limit(WAF_INVENTORY_LIMIT);
        policyRows = fallback.data as typeof policyRows;
        policiesError = fallback.error;
      }
      if (policiesError) {
        return err('WAF_INVENTORY_FAILED', 'WAF inventory could not be loaded.', { status: 503 });
      }

      const rows = policyRows || [];
      const emails = new Map<string, string>();
      const ownerIds = [...new Set(rows.map((item: { user_id?: string; org_id?: string }) => ownerLookupId(item)).filter(Boolean))].slice(0, 80);
      await Promise.all(
        ownerIds.map(async (ownerId) => {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) emails.set(ownerId, owner.user.email);
          } catch {
            /* owner email is optional enrichment */
          }
        }),
      );

      const policies = rows.map((item: Record<string, unknown>) =>
        mapAdminWafPolicy(item, emails.get(ownerLookupId(item)) || ''),
      );
      return ok({
        policies,
        stats: summarizePolicies(policies),
        adapterTitle: backend.title,
        adapterDetail: backend.detail,
        adapter: {
          configured: backend.configured,
          reachable: backend.reachable,
          fleet: false,
          hits: false,
          blocked: false,
        },
        meters: backend.meters,
        honesty: backend.honesty,
      });
    }

    if (action === 'list-ai-providers-inventory') {
      const { probeLiteLLM } = await import('@/lib/ai/litellmConfig');
      const {
        AI_PROVIDERS_INVENTORY_LIMIT,
        AI_PROVIDER_STAFF_SELECT,
        isUuid,
        mapAdminAiProvider,
        ownerLookupId,
        staffAiProbePayload,
        staffAiProvidersBackendCopy,
        summarizeAiProviders,
      } = await import('@/lib/admin/aiProvidersDesk');

      const { data: cfgRow } = await supabaseAdmin
        .from('provisioning_settings')
        .select('litellm_base_url, litellm_master_key')
        .eq('id', 1)
        .maybeSingle();
      const probe = await probeLiteLLM((cfgRow || {}) as Record<string, unknown>);
      const backend = staffAiProvidersBackendCopy(probe);
      const providerId = typeof payload.providerId === 'string' ? payload.providerId.trim() : '';

      if (providerId) {
        if (!isUuid(providerId)) {
          return err('INVALID_PROVIDER', 'AI provider id is not valid.', { status: 400 });
        }
        const { data: row, error: rowError } = await supabaseAdmin
          .from('cloud_ai_providers')
          .select(AI_PROVIDER_STAFF_SELECT)
          .eq('id', providerId)
          .maybeSingle();
        if (rowError) {
          return err('AI_PROVIDERS_INVENTORY_FAILED', 'AI provider inventory could not be loaded.', { status: 503 });
        }
        if (!row) return err('NOT_FOUND', 'AI provider not found.', { status: 404 });

        const ownerId = ownerLookupId(row as { tenant_id?: string });
        let ownerEmail = '';
        if (ownerId) {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) ownerEmail = owner.user.email;
          } catch {
            /* owner email is optional enrichment */
          }
        }

        return ok({
          provider: mapAdminAiProvider(row as Record<string, unknown>, probe, ownerEmail),
          adapterTitle: backend.title,
          adapterDetail: backend.detail,
          runtime: staffAiProbePayload(probe),
        });
      }

      const { data: providerRows, error: providersError } = await supabaseAdmin
        .from('cloud_ai_providers')
        .select(AI_PROVIDER_STAFF_SELECT)
        .order('created_at', { ascending: false })
        .limit(AI_PROVIDERS_INVENTORY_LIMIT);
      if (providersError) {
        return err('AI_PROVIDERS_INVENTORY_FAILED', 'AI provider inventory could not be loaded.', { status: 503 });
      }

      const rows = providerRows || [];
      const emails = new Map<string, string>();
      const ownerIds = [...new Set(rows.map((item: { tenant_id?: string }) => ownerLookupId(item)).filter(Boolean))].slice(0, 80);
      await Promise.all(
        ownerIds.map(async (ownerId) => {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) emails.set(ownerId, owner.user.email);
          } catch {
            /* owner email is optional enrichment */
          }
        }),
      );

      const providers = rows.map((item: Record<string, unknown>) =>
        mapAdminAiProvider(item, probe, emails.get(ownerLookupId(item)) || ''),
      );
      return ok({
        providers,
        stats: summarizeAiProviders(providers),
        adapterTitle: backend.title,
        adapterDetail: backend.detail,
        runtime: staffAiProbePayload(probe),
      });
    }

    if (action === 'list-hosting-power-inventory') {
      const {
        HOSTING_POWER_INVENTORY_LIMIT,
        HOSTING_POWER_STAFF_SELECT,
        isUuid,
        mapAdminHostingService,
        ownerLookupId,
        staffHostingPowerHonestyCopy,
        summarizeHostingServices,
      } = await import('@/lib/admin/hostingPowerDesk');

      const honesty = staffHostingPowerHonestyCopy();
      const serviceId = typeof payload.serviceId === 'string' ? payload.serviceId.trim() : '';

      if (serviceId) {
        if (!isUuid(serviceId)) {
          return err('INVALID_SERVICE', 'Hosting service id is not valid.', { status: 400 });
        }
        const { data: row, error: rowError } = await supabaseAdmin
          .from('hosting_services')
          .select(HOSTING_POWER_STAFF_SELECT)
          .eq('id', serviceId)
          .maybeSingle();
        if (rowError) {
          return err('HOSTING_POWER_INVENTORY_FAILED', 'Hosting service inventory could not be loaded.', { status: 503 });
        }
        if (!row) return err('NOT_FOUND', 'Hosting service not found.', { status: 404 });

        const ownerId = ownerLookupId(row as { user_id?: string });
        let ownerEmail = '';
        if (ownerId) {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) ownerEmail = owner.user.email;
          } catch {
            /* owner email is optional enrichment */
          }
        }

        return ok({
          service: mapAdminHostingService(row as Record<string, unknown>, ownerEmail),
          adapterTitle: honesty.title,
          adapterDetail: honesty.detail,
        });
      }

      const { data: serviceRows, error: servicesError } = await supabaseAdmin
        .from('hosting_services')
        .select(HOSTING_POWER_STAFF_SELECT)
        .order('created_at', { ascending: false })
        .limit(HOSTING_POWER_INVENTORY_LIMIT);
      if (servicesError) {
        return err('HOSTING_POWER_INVENTORY_FAILED', 'Hosting service inventory could not be loaded.', { status: 503 });
      }

      const rows = serviceRows || [];
      const emails = new Map<string, string>();
      const ownerIds = [...new Set(rows.map((item: { user_id?: string }) => ownerLookupId(item)).filter(Boolean))].slice(0, 80);
      await Promise.all(
        ownerIds.map(async (ownerId) => {
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            if (owner?.user?.email) emails.set(ownerId, owner.user.email);
          } catch {
            /* owner email is optional enrichment */
          }
        }),
      );

      const services = rows.map((item: Record<string, unknown>) =>
        mapAdminHostingService(item, emails.get(ownerLookupId(item)) || ''),
      );
      return ok({
        services,
        stats: summarizeHostingServices(services),
        adapterTitle: honesty.title,
        adapterDetail: honesty.detail,
      });
    }

    if (action === 'update-cloud-resource') {
      const resource = String(payload.resource || '');
      const table = CLOUD_RESOURCE_TABLES[resource];
      const id = payload.id;
      const updates = payload.updates && typeof payload.updates === 'object' ? payload.updates : null;
      if (!table || !id || !updates) {
        return NextResponse.json({ error: 'resource, id, and updates required' }, { status: 400 });
      }
      const safe: Record<string, unknown> = {};
      let onionBefore: Record<string, unknown> | null = null;
      let onionPlanned: ReturnType<typeof planStaffOnionUpdate> | null = null;
      if (resource === 'onion') {
        let { data: current, error: currentError } = await supabaseAdmin
          .from('onion_services')
          .select(ONION_ADMIN_SELECT)
          .eq('id', id)
          .maybeSingle();
        if (currentError && isMissingOnionNoticeColumn(currentError)) {
          const fallback = await supabaseAdmin
            .from('onion_services')
            .select(ONION_ADMIN_SELECT_CORE)
            .eq('id', id)
            .maybeSingle();
          current = fallback.data as typeof current;
          currentError = fallback.error;
        }
        if (currentError) {
          return NextResponse.json({ error: 'Onion hosting request could not be loaded.' }, { status: 503 });
        }
        if (!current) return NextResponse.json({ error: 'Onion hosting request not found.' }, { status: 404 });
        onionBefore = current as Record<string, unknown>;
        const planned = planStaffOnionUpdate({
          currentStatus: onionBefore.status,
          currentHostname: onionBefore.onion_hostname,
          nextStatus: (updates as { status?: unknown }).status,
          nextHostname:
            (updates as { onion_hostname?: unknown; onionHostname?: unknown }).onion_hostname ??
            (updates as { onionHostname?: unknown }).onionHostname,
          clearHostname: (updates as { clearHostname?: unknown }).clearHostname,
        });
        if (!planned.ok) {
          return NextResponse.json({ error: planned.error }, { status: 400 });
        }
        onionPlanned = planned;
        safe.status = planned.status;
        safe.onion_hostname = planned.onionHostname;
      } else if (typeof (updates as { status?: unknown }).status === 'string') {
        let nextStatus = String((updates as { status: string }).status).trim().toLowerCase();
        // Map console verbs onto cloud_ai_providers CHECK vocabulary.
        if (resource === 'ai_providers') {
          if (nextStatus === 'active' || nextStatus === 'running' || nextStatus === 'ready') {
            nextStatus = 'operational';
          } else if (nextStatus === 'suspended' || nextStatus === 'paused' || nextStatus === 'stopped') {
            nextStatus = 'maintenance';
          }
        }
        safe.status = nextStatus;
      }
      if (Object.keys(safe).length === 0) {
        return NextResponse.json({ error: 'No allowed fields to update' }, { status: 400 });
      }
      safe.updated_at = new Date().toISOString();
      const updateSelect =
        resource === 'tunnels'
          ? (await import('@/lib/admin/tunnelsDesk')).TUNNEL_STAFF_SELECT
          : '*';
      const { data, error } = await supabaseAdmin.from(table).update(safe).eq('id', id).select(updateSelect).maybeSingle();
      if (error) {
        return NextResponse.json({ error: publicDbErrorMessage(error) }, { status: 500 });
      }
      if (resource === 'onion') {
        await logActivity('onion_fulfill', `Updated onion request ${id}`, {
          id,
          status: safe.status,
          hostnameRecorded: Boolean(safe.onion_hostname),
        });
        const onionRow = data as { user_id?: string; name?: string } | null;
        const ownerId = String(onionRow?.user_id || onionBefore?.user_id || '');
        if (ownerId && onionPlanned && onionPlanned.ok) {
          let to = '';
          try {
            const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
            to = owner?.user?.email || '';
          } catch {
            /* email is optional for portal notice */
          }
          const noticeInput = {
            requestId: String(id),
            requestName: String(onionRow?.name || onionBefore?.name || ''),
            previousHostname: onionBefore?.onion_hostname,
            nextHostname: onionPlanned.onionHostname,
            hostnameChanged: onionPlanned.hostnameChanged,
            hostnameCleared: onionPlanned.hostnameCleared,
            statusChanged: onionPlanned.statusChanged,
            nextStatus: onionPlanned.status,
          };
          const notice = planOnionCustomerNotice(noticeInput);
          const delivery = await notifyAfterStaffOnionWrite({
            userId: ownerId,
            to,
            ...noticeInput,
          });
          if (notice && delivery.planned) {
            await supabaseAdmin
              .from('onion_services')
              .update(onionNoticePersistPatch(notice, delivery))
              .eq('id', id);
          }
        }
      }
      if (resource === 'tunnels' && data && typeof data === 'object') {
        const { staffSafeTunnelRow } = await import('@/lib/admin/tunnelsDesk');
        return NextResponse.json({ ok: true, data: staffSafeTunnelRow(data as Record<string, unknown>) });
      }
      return NextResponse.json({ ok: true, data });
    }

    if (action === 'fulfill-onion-request') {
      const id = String(payload.id || payload.serviceId || '');
      if (!isUuid(id)) {
        return err('BAD_REQUEST', 'Onion request id is required.', { status: 400 });
      }
      let { data: current, error: currentError } = await supabaseAdmin
        .from('onion_services')
        .select(ONION_ADMIN_SELECT)
        .eq('id', id)
        .maybeSingle();
      if (currentError && isMissingOnionNoticeColumn(currentError)) {
        const fallback = await supabaseAdmin
          .from('onion_services')
          .select(ONION_ADMIN_SELECT_CORE)
          .eq('id', id)
          .maybeSingle();
        current = fallback.data as typeof current;
        currentError = fallback.error;
      }
      if (currentError) {
        return err('ONION_INVENTORY_FAILED', 'Onion hosting request could not be loaded.', { status: 503 });
      }
      if (!current) return err('NOT_FOUND', 'Onion hosting request not found.', { status: 404 });

      const planned = planStaffOnionUpdate({
        currentStatus: (current as { status?: unknown }).status,
        currentHostname: (current as { onion_hostname?: unknown }).onion_hostname,
        nextStatus: payload.status,
        nextHostname: payload.onionHostname !== undefined ? payload.onionHostname : payload.onion_hostname,
        clearHostname: payload.clearHostname,
      });
      if (!planned.ok) {
        return err('BAD_REQUEST', planned.error, { status: 400 });
      }

      let { data, error } = await supabaseAdmin
        .from('onion_services')
        .update({
          status: planned.status,
          onion_hostname: planned.onionHostname,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select(ONION_ADMIN_SELECT)
        .maybeSingle();
      if ((error || !data) && error && isMissingOnionNoticeColumn(error)) {
        const fallback = await supabaseAdmin
          .from('onion_services')
          .update({
            status: planned.status,
            onion_hostname: planned.onionHostname,
            updated_at: new Date().toISOString(),
          })
          .eq('id', id)
          .select(ONION_ADMIN_SELECT_CORE)
          .maybeSingle();
        data = fallback.data as typeof data;
        error = fallback.error;
      }
      if (error || !data) {
        return err('ONION_UPDATE_FAILED', 'Onion hosting request could not be updated.', { status: 500 });
      }

      await logActivity(
        'onion_fulfill',
        `Fulfilled onion request ${id} as ${planned.status}`,
        {
          id,
          status: planned.status,
          hostnameRecorded: Boolean(planned.onionHostname),
        },
      );

      const ownerId = String((data as { user_id?: string }).user_id || (current as { user_id?: string }).user_id || '');
      let to = '';
      if (ownerId) {
        try {
          const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
          to = owner?.user?.email || '';
        } catch {
          /* email is optional for portal notice */
        }
      }
      const noticeInput = {
        requestId: id,
        requestName: String((data as { name?: string }).name || (current as { name?: string }).name || ''),
        previousHostname: (current as { onion_hostname?: unknown }).onion_hostname,
        nextHostname: planned.onionHostname,
        hostnameChanged: planned.hostnameChanged,
        hostnameCleared: planned.hostnameCleared,
        statusChanged: planned.statusChanged,
        nextStatus: planned.status,
      };
      const plannedNotice = planOnionCustomerNotice(noticeInput);
      const customerNotice = ownerId
        ? await notifyAfterStaffOnionWrite({
            userId: ownerId,
            to,
            ...noticeInput,
          })
        : {
            planned: false,
            portalRecorded: false,
            mailed: false,
            mail: 'not_attempted' as const,
            mailDetail: null,
          };

      let persisted: Record<string, unknown> = data as Record<string, unknown>;
      if (plannedNotice && customerNotice.planned) {
        const patch = onionNoticePersistPatch(plannedNotice, customerNotice);
        const { error: persistError } = await supabaseAdmin.from('onion_services').update(patch).eq('id', id);
        if (!persistError) persisted = { ...persisted, ...patch };
      }

      return ok({
        request: mapAdminOnionRequest(persisted),
        message: customerNotice.planned
          ? staffOnionNoticeCopy(customerNotice)
          : planned.onionHostname
            ? 'Staff recorded the provisioned hostname and status for this onion request.'
            : 'Staff updated the onion request status. No hostname was generated.',
        customerNotice,
      });
    }

    if (action === 'resend-onion-mail') {
      const id = String(payload.id || payload.serviceId || '');
      if (!isUuid(id)) {
        return err('BAD_REQUEST', 'Onion request id is required.', { status: 400 });
      }
      let { data: current, error: currentError } = await supabaseAdmin
        .from('onion_services')
        .select(ONION_ADMIN_SELECT)
        .eq('id', id)
        .maybeSingle();
      if (currentError && isMissingOnionNoticeColumn(currentError)) {
        const fallback = await supabaseAdmin
          .from('onion_services')
          .select(ONION_ADMIN_SELECT_CORE)
          .eq('id', id)
          .maybeSingle();
        current = fallback.data as typeof current;
        currentError = fallback.error;
      }
      if (currentError) {
        return err('ONION_INVENTORY_FAILED', 'Onion hosting request could not be loaded.', { status: 503 });
      }
      if (!current) return err('NOT_FOUND', 'Onion hosting request not found.', { status: 404 });

      const notice = resolveOnionNoticeForResend(current as Record<string, unknown>);
      if (!notice) {
        return err('BAD_REQUEST', 'No customer mail is waiting to be resent for this onion request.', { status: 400 });
      }

      const ownerId = String((current as { user_id?: string }).user_id || '');
      let to = '';
      if (ownerId) {
        try {
          const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
          to = owner?.user?.email || '';
        } catch {
          /* email lookup failure is reported as skipped mail */
        }
      }

      const customerNotice = await resendOnionCustomerMail({
        to,
        requestId: id,
        requestName: String((current as { name?: string }).name || ''),
        notice,
      });

      const patch = {
        ...onionNoticePersistPatch(notice, customerNotice),
        ...onionMailStatusPersistPatch(customerNotice),
      };
      const { error: persistError } = await supabaseAdmin.from('onion_services').update(patch).eq('id', id);
      const persisted = persistError
        ? (current as Record<string, unknown>)
        : { ...(current as Record<string, unknown>), ...patch };

      await logActivity('onion_mail_resend', `Resent onion customer mail for ${id}`, {
        id,
        mail: customerNotice.mail,
        mailed: customerNotice.mailed,
      });

      return ok({
        request: mapAdminOnionRequest(persisted),
        message: staffOnionResendCopy(customerNotice),
        customerNotice,
      });
    }

    if (action === 'delete-cloud-resource') {
      const resource = String(payload.resource || '');
      const table = CLOUD_RESOURCE_TABLES[resource];
      const id = payload.id;
      if (!table || !id) return NextResponse.json({ error: 'resource and id required' }, { status: 400 });
      const { error } = await supabaseAdmin.from(table).delete().eq('id', id);
      if (error) {
        return NextResponse.json({ error: publicDbErrorMessage(error) }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === 'list-platform-subdomains') {
      const { PLATFORM_SURFACES, PLATFORM_APEX, surfaceHostname } = await import('@/lib/platform/hosts');
      let zones: Record<string, unknown>[] = [];
      let records: Record<string, unknown>[] = [];
      try {
        zones = (await resilientList(supabaseAdmin, 'cloud_dns_zones', 'created_at', false, 100)) || [];
      } catch {
        zones = [];
      }
      try {
        records = (await resilientList(supabaseAdmin, 'cloud_dns_records', 'created_at', false, 500)) || [];
      } catch {
        records = [];
      }
      const apexZone =
        zones.find((z) => String(z.domain || '').toLowerCase() === PLATFORM_APEX) ||
        zones.find((z) => String(z.domain || '').toLowerCase().endsWith(PLATFORM_APEX)) ||
        null;
      const surfaces = PLATFORM_SURFACES.map((s) => {
        const host = surfaceHostname(s);
        const match = host
          ? records.find((r) => {
              const name = String(r.name || '').toLowerCase().replace(/\.$/, '');
              return name === host.toLowerCase() || name === `${s.subdomain}.${PLATFORM_APEX}`.toLowerCase();
            })
          : null;
        return {
          ...s,
          hostname: host,
          pathUrl: s.path ? `https://www.${PLATFORM_APEX}${s.path === '/' ? '' : s.path}` : null,
          dnsRecord: match
            ? {
                id: match.id,
                type: match.type,
                name: match.name,
                content: match.content,
                ttl: match.ttl,
                status: match.status || 'active',
              }
            : null,
        };
      });
      return NextResponse.json({
        apex: PLATFORM_APEX,
        apexZone,
        zones,
        surfaces,
        recordCount: records.length,
      });
    }

    if (action === 'upsert-platform-subdomain') {
      const { PLATFORM_APEX, PLATFORM_SURFACES, surfaceHostname } = await import('@/lib/platform/hosts');
      const surfaceId = String(payload.surfaceId || payload.surface_id || '').trim();
      const content = String(payload.content || payload.target || '').trim();
      const type = String(payload.type || 'CNAME').toUpperCase();
      const ttl = Number(payload.ttl || 300);
      const surface = PLATFORM_SURFACES.find((s) => s.id === surfaceId);
      if (!surface || !surface.subdomain) {
        return NextResponse.json({ error: 'Unknown platform surface' }, { status: 400 });
      }
      if (!content || content.length < 3) {
        return NextResponse.json({ error: 'DNS target (content) is required' }, { status: 400 });
      }
      if (!['A', 'AAAA', 'CNAME', 'TXT'].includes(type)) {
        return NextResponse.json({ error: 'type must be A, AAAA, CNAME, or TXT' }, { status: 400 });
      }

      let zones: Record<string, unknown>[] = [];
      try {
        zones = (await resilientList(supabaseAdmin, 'cloud_dns_zones', 'created_at', false, 100)) || [];
      } catch {
        zones = [];
      }
      let apexZone = zones.find((z) => String(z.domain || '').toLowerCase() === PLATFORM_APEX) as
        | Record<string, unknown>
        | undefined;

      if (!apexZone) {
        const platformTenant = 'platform';
        const { data: created, error: zoneErr } = await supabaseAdmin
          .from('cloud_dns_zones')
          .upsert(
            {
              tenant_id: platformTenant,
              domain: PLATFORM_APEX,
              status: 'active',
              nameservers: ['ns1.vaulthost.cloud', 'ns2.vaulthost.cloud'],
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'domain' }
          )
          .select('*')
          .maybeSingle();
        if (zoneErr || !created) {
          return NextResponse.json(
            { error: 'Could not ensure apex DNS zone. Create elsxglobal.com under DNS Zones first.' },
            { status: 503 }
          );
        }
        apexZone = created as Record<string, unknown>;
      }

      const hostname = surfaceHostname(surface);
      if (!hostname) {
        return NextResponse.json({ error: 'Surface has no hostname' }, { status: 400 });
      }

      const row = {
        zone_id: apexZone.id,
        tenant_id: String(apexZone.tenant_id || 'platform'),
        type,
        name: hostname,
        content,
        ttl: Number.isFinite(ttl) && ttl >= 60 ? Math.floor(ttl) : 300,
        proxied: false,
        comment: `platform surface:${surface.id}`,
        updated_at: new Date().toISOString(),
      };

      const { data: existing } = await supabaseAdmin
        .from('cloud_dns_records')
        .select('id')
        .eq('zone_id', apexZone.id)
        .eq('name', hostname)
        .eq('type', type)
        .maybeSingle();

      let saved: Record<string, unknown> | null = null;
      if (existing?.id) {
        const { data, error } = await supabaseAdmin
          .from('cloud_dns_records')
          .update(row)
          .eq('id', existing.id)
          .select('*')
          .maybeSingle();
        if (error) throw error;
        saved = data;
      } else {
        const { data, error } = await supabaseAdmin
          .from('cloud_dns_records')
          .insert(row)
          .select('*')
          .maybeSingle();
        if (error) throw error;
        saved = data;
      }

      await logActivity('platform_subdomain_upsert', `DNS ${type} ${hostname} → ${content}`, {
        surfaceId,
        recordId: saved?.id,
      });
      return NextResponse.json({ ok: true, record: saved, hostname });
    }

    if (action === 'update-service') {
      const validatedPayload = updateServiceSchema.parse(payload);
      const { serviceId, action: _action, ...updates } = validatedPayload;
      // Created stays the original row timestamp. Commercial corrections use issued_at.
      delete (updates as Record<string, unknown>).created_at;
      delete (updates as Record<string, unknown>).issued_at;
      const { consoleCredentialUpdates } = await import('@/lib/console/accessFields');
      Object.assign(updates, consoleCredentialUpdates(updates as Record<string, unknown>));
      const { data: before } = await supabaseAdmin
        .from('hosting_services')
        .select('id,user_id,status,setup_status,plan_name,hostname,domain,ip_address,username,ssh_port,web_console_url,control_panel_url,order_id,created_at')
        .eq('id', serviceId)
        .maybeSingle();
      // Credential delivery: IP without explicit setup_status promotes pending services to ready
      if (updates.ip_address && updates.setup_status === undefined) {
        updates.setup_status = 'ready';
        if (updates.status === undefined) updates.status = 'active';
      }
      // Keep renewal columns synchronized for collectors + portal.
      if (updates.renewal_date && updates.next_renewal_at === undefined) {
        (updates as Record<string, unknown>).next_renewal_at = updates.renewal_date;
      }
      if (updates.next_renewal_at && updates.renewal_date === undefined) {
        (updates as Record<string, unknown>).renewal_date = updates.next_renewal_at;
      }
      if (updates.web_console_url !== undefined) {
        const { normalizeSavedConsoleUrl } = await import('@/lib/console/guacamole');
        updates.web_console_url = normalizeSavedConsoleUrl(updates.web_console_url);
      }
      const { error } = await supabaseAdmin.from('hosting_services').update(updates).eq('id', serviceId);
      if (error) {
        if (isPostgrestUnavailable(error)) {
          await pgUpsertRow('hosting_services', { id: serviceId, ...updates, updated_at: new Date().toISOString() }, 'id');
        } else {
          throw error;
        }
      }
      const becameReady =
        (updates.setup_status === 'ready' || updates.status === 'active') &&
        before?.setup_status !== 'ready' &&
        before?.status !== 'active';
      if (becameReady && before?.user_id) {
        const { mailProvisioningComplete } = await import('@/lib/mail/provisioningComplete');
        void mailProvisioningComplete({
          userId: String(before.user_id),
          serviceId: String(serviceId),
          orderId: before.order_id ? String(before.order_id) : null,
          planName: String(updates.plan_name || before.plan_name || 'VaultHost service'),
          hostname: String(updates.hostname || before.hostname || before.domain || ''),
          ipAddress: (updates.ip_address as string) || before.ip_address || null,
          username: (updates.username as string) || before.username || null,
          sshPort: Number(updates.ssh_port || before.ssh_port || 22) || 22,
          webConsoleUrl: (updates.web_console_url as string) || before.web_console_url || null,
          controlPanelUrl: (updates.control_panel_url as string) || before.control_panel_url || null,
        });
      }
      await logActivity('service_update', `Updated service ${serviceId}`, { serviceId, fields: Object.keys(updates) });
      return NextResponse.json({ ok: true });
    }

    if (action === 'attach-service-customer') {
      const serviceId = String(payload.serviceId || payload.service_id || '').trim();
      const { findAuthUserIdByEmail, loadAuthEmailsByUserId, normalizeCustomerEmail, ensureCustomerOrder } =
        await import('@/lib/admin/serviceCustomer');
      const email = normalizeCustomerEmail(payload.email || payload.user_email || payload.customer_email);
      if (!serviceId || !email) {
        return NextResponse.json({ error: 'serviceId and customer email are required' }, { status: 400 });
      }
      const { data: service } = await supabaseAdmin
        .from('hosting_services')
        .select('id, user_id, order_id, plan_name, tier, domain, hostname')
        .eq('id', serviceId)
        .maybeSingle();
      if (!service?.id) return NextResponse.json({ error: 'Service not found' }, { status: 404 });
      const userId = await findAuthUserIdByEmail(supabaseAdmin, email);
      if (!userId) {
        return NextResponse.json(
          { error: 'No customer account exists for that email. Ask the customer to sign up first.' },
          { status: 400 },
        );
      }
      const orderId = await ensureCustomerOrder(supabaseAdmin, {
        userId,
        email,
        orderId: service.order_id ? String(service.order_id) : null,
        planName: String(service.plan_name || 'Manual Dedicated Server'),
        tier: String(service.tier || 'dedicated'),
        domain: service.domain ? String(service.domain) : null,
        hostname: service.hostname ? String(service.hostname) : null,
      });
      const { error } = await supabaseAdmin
        .from('hosting_services')
        .update({ user_id: userId, order_id: orderId || service.order_id || null })
        .eq('id', serviceId);
      if (error) throw error;
      await logActivity('service_customer_attach', `Attached ${email} to service ${serviceId}`, {
        serviceId,
        userId,
        orderId,
        previousUserId: service.user_id || null,
      });
      const authEmails = await loadAuthEmailsByUserId(supabaseAdmin, [userId]);
      return NextResponse.json({
        ok: true,
        user_id: userId,
        customer_email: authEmails.get(userId) || email,
        order_id: orderId,
      });
    }

    if (action === 'update-record-created-at') {
      return NextResponse.json(
        { error: 'Created is the original record time. Save the issued date instead.' },
        { status: 409 },
      );
    }

    if (action === 'update-record-issued-at') {
      const { parseCommercialCreatedAt, CREATED_AT_ENTITIES } = await import('@/lib/admin/createdAt');
      const entity = String(payload.entity || '') as keyof typeof CREATED_AT_ENTITIES;
      const recordId = String(payload.id || payload.recordId || '').trim();
      const spec = CREATED_AT_ENTITIES[entity];
      if (!spec || !recordId) {
        return NextResponse.json({ error: 'entity and id are required' }, { status: 400 });
      }
      if (!hasAdminPermission(staffRole, spec.permission)) {
        return NextResponse.json({ error: 'Forbidden: insufficient admin role for this action' }, { status: 403 });
      }
      const parsedIssued = parseCommercialCreatedAt(payload.issuedAt || payload.issued_at || payload.createdAt);
      if ('error' in parsedIssued) {
        return NextResponse.json({ error: parsedIssued.error.replace('Created date', 'Issued date') }, { status: 400 });
      }
      const { data: before } = await supabaseAdmin
        .from(spec.table)
        .select('id, created_at, issued_at')
        .eq('id', recordId)
        .maybeSingle();
      if (!before?.id) return NextResponse.json({ error: 'Record not found' }, { status: 404 });
      const { error } = await supabaseAdmin
        .from(spec.table)
        .update({ issued_at: parsedIssued.iso })
        .eq('id', recordId);
      if (error) {
        if (isPostgrestUnavailable(error)) {
          await pgUpsertRow(spec.table, { id: recordId, issued_at: parsedIssued.iso }, 'id');
        } else {
          throw error;
        }
      }
      await logActivity('record_issued_at', `Corrected ${entity} issued date`, {
        entity,
        recordId,
        createdAt: before.created_at || null,
        previousIssuedAt: before.issued_at || null,
        issuedAt: parsedIssued.iso,
      });
      return NextResponse.json({ ok: true, issued_at: parsedIssued.iso, created_at: before.created_at || null });
    }

    // Settings — never echo full Razorpay/Stripe secrets to the admin client
    if (action === 'get-payment-settings') {
      const settings = await resilientSingleSetting(supabaseAdmin, 'payment_settings');
      const creds = resolveRazorpayCredentials(settings);
      let lastPaymentAt: string | null = null;
      try {
        const { data: lastPaid } = await supabaseAdmin
          .from('hosting_orders')
          .select('updated_at, created_at')
          .in('status', ['paid', 'provisioning', 'active'])
          .not('razorpay_order_id', 'is', null)
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        lastPaymentAt = (lastPaid?.updated_at || lastPaid?.created_at || null) as string | null;
      } catch {
        /* non-fatal */
      }
      const masked = maskPaymentSettingsForAdmin(settings, creds);
      return NextResponse.json({
        settings: {
          ...masked,
          _health: {
            ...masked._health,
            last_razorpay_payment_at: lastPaymentAt,
          },
        },
      });
    }

    if (action === 'save-payment-settings') {
      const { settings: incoming } = payload as { settings?: Record<string, unknown> };
      if (!incoming || typeof incoming !== 'object') {
        return NextResponse.json({ error: 'Invalid payment settings payload' }, { status: 400 });
      }
      const existing = await resilientSingleSetting(supabaseAdmin, 'payment_settings');
      const { row, error: mergeError } = mergePaymentSettingsForSave(existing, incoming);
      if (mergeError) {
        return NextResponse.json({ error: mergeError }, { status: 400 });
      }
      await resilientUpsertSetting(supabaseAdmin, 'payment_settings', row as Record<string, unknown>);
      const refreshed = await resilientSingleSetting(supabaseAdmin, 'payment_settings');
      await logActivity('payment_settings_saved', 'Updated payment gateway settings', {
        razorpay_enabled: Boolean((row as { razorpay_enabled?: unknown }).razorpay_enabled),
        upi_enabled: Boolean((row as { upi_enabled?: unknown }).upi_enabled),
        bank_transfer_enabled: Boolean((row as { bank_transfer_enabled?: unknown }).bank_transfer_enabled),
        stripe_enabled: Boolean((row as { stripe_enabled?: unknown }).stripe_enabled),
        razorpay_mode: String((row as { razorpay_mode?: unknown }).razorpay_mode || ''),
      });
      return NextResponse.json({
        ok: true,
        settings: maskPaymentSettingsForAdmin(refreshed),
      });
    }

    if (action === 'get-site-settings') {
      const settings = await resilientSingleSetting(supabaseAdmin, 'site_settings');
      const { normalizeTrustBadges } = await import('@/lib/site/siteSettings');
      return NextResponse.json({
        settings: {
          ...settings,
          trust_badges: normalizeTrustBadges(settings?.trust_badges),
          new_customer_purchases_open: settings?.new_customer_purchases_open !== false,
        },
      });
    }

    if (action === 'save-site-settings') {
      const { sanitizeSiteSettingsForSave } = await import('@/lib/site/siteSettings');
      const { row, error: siteError } = sanitizeSiteSettingsForSave(payload.settings);
      if (siteError) return NextResponse.json({ error: siteError }, { status: 400 });
      await resilientUpsertSetting(supabaseAdmin, 'site_settings', row as Record<string, unknown>);
      const refreshed = await resilientSingleSetting(supabaseAdmin, 'site_settings');
      return NextResponse.json({ ok: true, settings: refreshed });
    }

    if (action === 'get-provisioning-settings') {
      const settings = await resilientSingleSetting(supabaseAdmin, 'provisioning_settings');
      const { maskProvisioningSettingsForAdmin } = await import('@/lib/admin/provisioningSettings');
      return NextResponse.json({ settings: maskProvisioningSettingsForAdmin(settings) });
    }

    if (action === 'save-provisioning-settings') {
      const existing = await resilientSingleSetting(supabaseAdmin, 'provisioning_settings');
      const { mergeProvisioningSettingsForSave } = await import('@/lib/admin/provisioningSettings');
      const row = mergeProvisioningSettingsForSave(existing, payload.settings);
      const { registrarReadiness } = await import('@/lib/domains/registrarDesk');
      const registrar = registrarReadiness(row);
      if (registrar.enabled && !registrar.configured) {
        return NextResponse.json({ ok: false, error: registrar.message }, { status: 400 });
      }
      if (typeof row.litellm_master_key === 'string' && row.litellm_master_key) {
        const { normalizeLiteLLMMasterKey, looksLikeUnsubstitutedTemplate } = await import(
          '@/lib/ai/litellmConfig'
        );
        row.litellm_master_key = normalizeLiteLLMMasterKey(String(row.litellm_master_key));
        if (looksLikeUnsubstitutedTemplate(String(row.litellm_master_key))) {
          return NextResponse.json(
            {
              ok: false,
              error:
                'LiteLLM master key looks like an unsubstituted Coolify template. Paste the resolved secret value from the LiteLLM project.',
            },
            { status: 400 }
          );
        }
      }
      await resilientUpsertSetting(supabaseAdmin, 'provisioning_settings', row);
      const { maskProvisioningSettingsForAdmin } = await import('@/lib/admin/provisioningSettings');
      const refreshed = await resilientSingleSetting(supabaseAdmin, 'provisioning_settings');
      return NextResponse.json({ ok: true, settings: maskProvisioningSettingsForAdmin(refreshed) });
    }

    if (action === 'get-integrations') {
      const data = await resilientList(supabaseAdmin, 'integrations', 'key', true);
      const settings = (data || []).reduce((acc: any, curr: any) => ({ ...acc, [curr.key]: curr.value }), {});
      return NextResponse.json({ data: settings });
    }

    if (action === 'save-integrations') {
      const { settings } = payload;
      if (!settings || typeof settings !== 'object') {
        return NextResponse.json({ error: 'Invalid integrations payload' }, { status: 400 });
      }
      const odooUrl = String((settings as Record<string, unknown>).odoo_url || '').trim();
      if (odooUrl && !/^https?:\/\//i.test(odooUrl)) {
        return NextResponse.json({ error: 'Odoo URL must start with http(s)' }, { status: 400 });
      }
      const records = Object.entries(settings).map(([key, value]) => ({ key, value }));
      if (records.length > 0) {
        const { error } = await supabaseAdmin.from('integrations').upsert(records, { onConflict: 'key' });
        if (error) {
          if (isPostgrestUnavailable(error)) {
            healPostgrestSchema().catch(() => {});
            for (const rec of records) {
              await pgUpsertRow('integrations', rec, 'key');
            }
          } else {
            throw error;
          }
        }
      }
      const data = await resilientList(supabaseAdmin, 'integrations', 'key', true);
      const refreshed = (data || []).reduce((acc: Record<string, unknown>, curr: { key: string; value: unknown }) => ({ ...acc, [curr.key]: curr.value }), {});
      return NextResponse.json({ ok: true, data: refreshed });
    }

    if (action === 'get-nodes') {
      const {
        INFRA_NODE_KEY_PRESENCE_SELECT,
        INFRA_NODE_STAFF_SELECT,
        INFRA_NODE_STAFF_SELECT_CORE,
        isMissingNodeColumn,
        staffSafeNodeRow,
      } = await import('@/lib/admin/nodesDesk');

      const listStaffNodes = (selectCols: string) =>
        supabaseAdmin.from('infrastructure_nodes').select(selectCols).order('created_at', { ascending: true });

      let { data, error } = await listStaffNodes(INFRA_NODE_STAFF_SELECT);
      if (error && isMissingNodeColumn(error)) {
        ({ data, error } = await listStaffNodes(INFRA_NODE_STAFF_SELECT_CORE));
      }
      if (error && (isPostgrestUnavailable(error) || isMissingRelationError(error))) {
        healPostgrestSchema().catch(() => {});
        try {
          data = await pgListTable('infrastructure_nodes', 'created_at', true);
          error = null;
        } catch {
          data = [];
        }
      }

      const listedRows = (Array.isArray(data) ? data : []) as unknown as Record<string, unknown>[];
      const keyById = new Map<string, unknown>();
      const presence = await supabaseAdmin.from('infrastructure_nodes').select(INFRA_NODE_KEY_PRESENCE_SELECT);
      const presenceRows = (Array.isArray(presence.data) ? presence.data : []) as unknown as Record<string, unknown>[];
      if (presenceRows.length > 0) {
        for (const row of presenceRows) {
          if (row?.id) keyById.set(String(row.id), row.api_key);
        }
      } else {
        for (const row of listedRows) {
          if (row?.id && row.api_key != null) keyById.set(String(row.id), row.api_key);
        }
      }

      const safe = listedRows.map((row) =>
        staffSafeNodeRow(row, keyById.has(String(row.id || '')) ? keyById.get(String(row.id)) : row.api_key),
      );
      return NextResponse.json({ data: safe });
    }

    if (action === 'save-node') {
      const { sanitizeStaffNodeWrite } = await import('@/lib/admin/nodesDesk');
      const node = sanitizeStaffNodeWrite(payload.node);
      if (!node.id) node.id = payload.node?.id || crypto.randomUUID();
      if (!node.provider_type) {
        return NextResponse.json({ error: 'Provider type is required' }, { status: 400 });
      }
      if (!node.hostname) {
        return NextResponse.json({ error: 'Hostname is required' }, { status: 400 });
      }
      if (!node.api_key && !payload.node?.id) node.api_key = '';
      const { error } = await supabaseAdmin.from('infrastructure_nodes').upsert(node);
      if (error) {
        if (isPostgrestUnavailable(error)) {
          await pgUpsertRow('infrastructure_nodes', node, 'id');
        } else {
          return NextResponse.json({ error: 'Infrastructure node could not be saved' }, { status: 500 });
        }
      }
      return NextResponse.json({ ok: true });
    }

    if (action === 'set-node-api-key') {
      const { maskNodeSecret, readNodeSecretWrite } = await import('@/lib/admin/nodesDesk');
      const id = String(payload.id || payload.nodeId || '').trim();
      const nextKey = readNodeSecretWrite(payload);
      if (!id) return NextResponse.json({ error: 'Node id is required' }, { status: 400 });
      if (!nextKey) return NextResponse.json({ error: 'A new node key is required' }, { status: 400 });
      const { error } = await supabaseAdmin.from('infrastructure_nodes').update({ api_key: nextKey }).eq('id', id);
      if (error) {
        if (isPostgrestUnavailable(error)) {
          await pgUpdateWhere('infrastructure_nodes', { api_key: nextKey }, 'id', id);
        } else {
          throw error;
        }
      }
      return NextResponse.json({
        ok: true,
        data: {
          id,
          api_key_configured: true,
          api_key_label: 'Configured',
          api_key_masked: maskNodeSecret(nextKey),
        },
      });
    }

    if (action === 'delete-node') {
      const { id } = payload;
      const { error } = await supabaseAdmin.from('infrastructure_nodes').delete().eq('id', id);
      if (error) {
        if (isPostgrestUnavailable(error)) {
          await pgDeleteById('infrastructure_nodes', id, 'id');
        } else {
          throw error;
        }
      }
      return NextResponse.json({ ok: true });
    }

    if (action === 'test-node-connection') {
      const { id } = payload;
      const {
        INFRA_NODE_PROBE_SELECT,
        INFRA_NODE_PROBE_SELECT_CORE,
        isMissingNodeColumn,
      } = await import('@/lib/admin/nodesDesk');
      let probe = await supabaseAdmin.from('infrastructure_nodes').select(INFRA_NODE_PROBE_SELECT).eq('id', id).maybeSingle();
      if (probe.error && isMissingNodeColumn(probe.error)) {
        probe = await supabaseAdmin.from('infrastructure_nodes').select(INFRA_NODE_PROBE_SELECT_CORE).eq('id', id).maybeSingle();
      }
      const node = probe.data;
      if (!node) return NextResponse.json({ error: 'Node not found' }, { status: 404 });

      const { isLocalComputeProvider } = await import('@/lib/provisioning/nodeSelect');
      if (isLocalComputeProvider(node.provider_type)) {
        const startedAt = Date.now();
        const { probeComputeAgent } = await import('@/lib/infra/computeAgent');
        const health = await probeComputeAgent();
        const reachable = Boolean(health.ok && health.docker);
        const latencyMs = Date.now() - startedAt;
        await supabaseAdmin
          .from('infrastructure_nodes')
          .update({ status: reachable ? 'online' : 'offline' })
          .eq('id', id);
        return NextResponse.json({
          ok: reachable,
          reachable,
          latencyMs,
          statusCode: reachable ? 200 : 503,
          message: reachable
            ? `Local Docker compute answered in ${latencyMs}ms`
            : health.detail || 'Local Docker compute probe failed',
        });
      }

      const targetHost = (node.ip_address || node.hostname || '').trim();
      if (!targetHost) {
        return NextResponse.json({ error: 'Missing hostname or ip_address on node' }, { status: 400 });
      }

      const defaultPort =
        node.provider_type === 'proxmox' ? 8006
        : node.provider_type === 'hestiacp' ? 8083
        : node.provider_type === 'cyberpanel' ? 8090
        : node.port || 443;
      const scheme = targetHost.startsWith('http') ? '' : (defaultPort === 80 || defaultPort === 8081 || defaultPort === 7400 ? 'http://' : 'https://');
      const probeUrl = targetHost.startsWith('http') ? targetHost : `${scheme}${targetHost}:${defaultPort}/`;

      const startedAt = Date.now();
      let reachable = false;
      let statusCode = 0;
      let probeDetail = '';

      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        const res = await fetch(probeUrl, { method: 'GET', signal: controller.signal });
        clearTimeout(timer);
        reachable = true;
        statusCode = res.status;
        probeDetail = `HTTP ${res.status} reachable`;
      } catch (err: any) {
        probeDetail = err?.name === 'AbortError' ? 'Connection timed out (4s)' : (err?.message || 'Host unreachable');
      }

      const latencyMs = Date.now() - startedAt;
      await supabaseAdmin
        .from('infrastructure_nodes')
        .update({ status: reachable ? 'online' : 'offline' })
        .eq('id', id);

      return NextResponse.json({
        ok: reachable,
        reachable,
        latencyMs,
        statusCode,
        probeUrl,
        message: reachable
          ? `Connected to ${probeUrl} in ${latencyMs}ms (HTTP ${statusCode})`
          : `Probe failed for ${probeUrl}: ${probeDetail}`,
      });
    }

    if (action === 'bulk-update-orders') {
      const { orderIds, newStatus } = payload;
      if (!Array.isArray(orderIds)) throw new Error('orderIds must be an array');
      const status = String(newStatus || '');
      const fulfillStatuses = new Set(['paid', 'active', 'provisioning', 'approved']);
      const failed: Array<{ orderId: string; error: string }> = [];
      let updated = 0;

      for (const rawId of orderIds) {
        const orderId = String(rawId || '');
        if (!orderId) continue;
        if (fulfillStatuses.has(status)) {
          const { data: current } = await supabaseAdmin
            .from('hosting_orders')
            .select('id, status, payment_proof_url, payment_status')
            .eq('id', orderId)
            .maybeSingle();
          const currentStatus = String(current?.status || '');
          const paidAlready = ['paid', 'provisioning', 'active', 'approved'].includes(currentStatus)
            || String(current?.payment_status || '') === 'paid';
          const proofReady = currentStatus === 'pending_verification' && Boolean(String(current?.payment_proof_url || '').trim());
          if (!current) {
            failed.push({ orderId, error: 'Order not found' });
            continue;
          }
          if (!paidAlready && !proofReady) {
            failed.push({ orderId, error: 'Unpaid orders stay unpaid until Razorpay capture or a submitted proof.' });
            continue;
          }
          const res = await fulfillOrder(orderId, 'admin_bulk', `ADM-BULK-${Date.now()}`);
          if (!res.success) {
            failed.push({ orderId, error: res.error || 'Order fulfillment failed' });
            continue;
          }
          await supabaseAdmin.from('transactions').update({ status: 'approved' }).eq('order_id', orderId).eq('status', 'pending');
          updated += 1;
          continue;
        }
        const { error } = await supabaseAdmin
          .from('hosting_orders')
          .update({ status, updated_at: new Date().toISOString() })
          .eq('id', orderId);
        if (error) {
          failed.push({ orderId, error: 'Order status could not be updated' });
          continue;
        }
        if (status === 'cancelled') {
          await supabaseAdmin.from('transactions').update({ status: 'cancelled' }).eq('order_id', orderId).eq('status', 'pending');
        }
        updated += 1;
      }

      await logActivity('order_bulk_update', `Bulk set ${updated} orders to ${status}`, {
        orderIds,
        newStatus: status,
        updated,
        failed: failed.length,
      });
      if (failed.length && updated === 0) {
        return NextResponse.json({ error: failed[0].error, failed }, { status: 409 });
      }
      return NextResponse.json({ ok: true, updated, failed });
    }

    if (action === 'bulk-delete-orders') {
      if (staffRole !== 'master') {
        return NextResponse.json({ error: 'Bulk delete is limited to master admins' }, { status: 403 });
      }
      const { orderIds } = payload;
      if (!Array.isArray(orderIds)) throw new Error('orderIds must be an array');
      
      for (const orderId of orderIds) {
        await supabaseAdmin.from('hosting_orders').delete().eq('id', orderId);
      }
      await logActivity('order_bulk_delete', `Bulk deleted ${orderIds.length} orders`, { orderIds });
      return NextResponse.json({ ok: true });
    }

    if (action === 'log-activity') {
      const { type, description, metadata } = payload;
      const { error } = await supabaseAdmin.from('admin_activity_log').insert({
        admin_email: user.email,
        type,
        description,
        metadata: metadata || {},
        created_at: new Date().toISOString()
      });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (action === 'export-orders-csv') {
      const { data: orders } = await supabaseAdmin.from('hosting_orders').select('*').order('created_at', { ascending: false });
      if (!orders) return NextResponse.json({ csv: '' });
      
      const headers = ['ID', 'Plan', 'Domain', 'Status', 'Amount', 'Date'];
      const rows = orders.map(o => [
        o.id,
        o.plan_name || '',
        o.domain || '',
        o.status || '',
        o.total || '0',
        o.created_at ? new Date(o.created_at).toISOString() : ''
      ]);
      
      const csvContent = [
        headers.join(','),
        ...rows.map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
      ].join('\n');
      
      return NextResponse.json({ csv: csvContent });
    }

    if (action === 'global-search') {
      const { sanitizeAdminSearch, isUuidLike } = await import('@/lib/admin/ops-search');
      const query = sanitizeAdminSearch(payload.query);
      if (!query) {
        return NextResponse.json({ orders: [], users: [], tickets: [], invoices: [], services: [], leads: [] });
      }

      const like = `%${query}%`;
      const orderFilter = isUuidLike(query)
        ? `id.eq.${query},plan_name.ilike.${like},domain.ilike.${like}`
        : `plan_name.ilike.${like},domain.ilike.${like}`;

      const [ordersRes, ticketsRes, invoicesRes, servicesRes, leadsRes, authDataRes] = await Promise.all([
        supabaseAdmin.from('hosting_orders').select('id, plan_name, domain, status, user_id').or(orderFilter).limit(6),
        supabaseAdmin.from('support_tickets').select('id, subject, status').or(isUuidLike(query) ? `id.eq.${query},subject.ilike.${like}` : `subject.ilike.${like}`).limit(6),
        supabaseAdmin.from('hosting_invoices').select('id, invoice_number, status, amount').or(`invoice_number.ilike.${like},id.eq.${isUuidLike(query) ? query : '00000000-0000-0000-0000-000000000000'}`).limit(6),
        supabaseAdmin.from('hosting_services').select('id, plan_name, hostname, domain, status').or(`plan_name.ilike.${like},hostname.ilike.${like},domain.ilike.${like}`).limit(6),
        supabaseAdmin.from('leads').select('id, full_name, work_email, company, status').or(`full_name.ilike.${like},work_email.ilike.${like},company.ilike.${like}`).limit(6),
        (async () => {
          const { listAuthUsersPaged } = await import('@/lib/admin/ops-search');
          return listAuthUsersPaged((opts) => supabaseAdmin.auth.admin.listUsers(opts));
        })(),
      ]);

      const authUsers = Array.isArray(authDataRes) ? authDataRes : [];
      const users = authUsers
        .filter((u) => u.email?.toLowerCase().includes(query.toLowerCase()) || u.id === query)
        .slice(0, 6)
        .map((u) => ({ id: u.id, email: u.email }));

      return NextResponse.json({
        orders: ordersRes.data || [],
        tickets: ticketsRes.data || [],
        invoices: invoicesRes.error ? [] : invoicesRes.data || [],
        services: servicesRes.data || [],
        leads: leadsRes.error ? [] : leadsRes.data || [],
        users,
      });
    }

    if (action === 'ops-queue') {
      const { loadOpsQueue } = await import('@/lib/admin/overviewData');
      try {
        return NextResponse.json(await loadOpsQueue());
      } catch {
        return NextResponse.json({ error: 'Work queue could not be loaded' }, { status: 503 });
      }
    }

    if (action === 'update-lead') {
      const { isLeadStatus } = await import('@/lib/admin/ops-search');
      const id = String(payload.id || '');
      const status = String(payload.status || '');
      if (!id || !isLeadStatus(status)) {
        return NextResponse.json({ error: 'Lead id and a valid status are required' }, { status: 400 });
      }
      const { error: updErr } = await supabaseAdmin.from('leads').update({ status }).eq('id', id);
      if (updErr) {
        return NextResponse.json({ error: 'Lead update failed' }, { status: 503 });
      }
      await logActivity('lead_update', `Lead ${id} → ${status}`, { id, status });
      return NextResponse.json({ ok: true });
    }

    if (action === 'get-transactions') {
      const { parseListQuery, haystackMatch } = await import('@/lib/admin/listQuery');
      const query = parseListQuery(payload, { limit: 200 });
      const [ptRes, txRes] = await Promise.all([
        supabaseAdmin.from('payment_transactions').select('*').order('created_at', { ascending: false }).limit(query.limit),
        supabaseAdmin.from('transactions').select('*').order('created_at', { ascending: false }).limit(query.limit),
      ]);
      let paymentRows = (ptRes.data || []) as Record<string, unknown>[];
      let ledgerRows = (txRes.data || []) as Record<string, unknown>[];
      if (ptRes.error) {
        if (isDeskReadError(ptRes.error)) healPostgrestSchema().catch(() => {});
        paymentRows = await pgRowsOrEmpty('payment_transactions', query.limit);
      }
      if (txRes.error) {
        if (isDeskReadError(txRes.error)) healPostgrestSchema().catch(() => {});
        ledgerRows = await pgRowsOrEmpty('transactions', query.limit);
      }
      const failedListed = await supabaseAdmin
        .from('hosting_orders')
        .select('id, user_id, user_email, total, status, created_at, plan_name')
        .eq('status', 'payment_failed')
        .order('created_at', { ascending: false })
        .limit(50);
      let failedOrders = (failedListed.data || []) as Record<string, unknown>[];
      if (failedListed.error) {
        failedOrders = ((await pgRowsOrEmpty('hosting_orders', 800)) as Record<string, unknown>[])
          .filter((order) => String(order.status || '') === 'payment_failed')
          .slice(0, 50);
      }
      if (ptRes.error && txRes.error && paymentRows.length === 0 && ledgerRows.length === 0 && failedListed.error) {
        return NextResponse.json({ error: 'Unable to load transactions' }, { status: 503 });
      }
      const loggedFailures = new Set(ledgerRows.filter((row) => row.status === 'failed').map((row) => String(row.order_id)));
      const failedRows = (failedOrders || []).filter((order) => !loggedFailures.has(String(order.id))).map((order) => ({
        id: order.id,
        order_id: order.id,
        user_id: order.user_id,
        customer_email: order.user_email,
        amount: order.total,
        amount_paise: Math.round(Number(order.total || 0) * 100),
        status: 'failed',
        notes: `Order ${order.plan_name || order.id} payment_failed`,
        gateway: 'razorpay',
        created_at: order.created_at,
      }));
      let combined = [...failedRows, ...paymentRows, ...ledgerRows] as Record<string, unknown>[];
      const seenPay = new Set<string>();
      combined = combined.filter((row) => {
        const key = `${row.order_id || ''}|${row.gateway_transaction_id || row.id || ''}|${row.status || ''}`;
        if (seenPay.has(key)) return false;
        seenPay.add(key);
        return true;
      });
      if (query.status !== 'all') combined = combined.filter((row) => String(row.status || '') === query.status);
      if (query.q) {
        combined = combined.filter((row) =>
          haystackMatch(row, query.q, ['id', 'order_id', 'gateway', 'status', 'amount', 'customer_email', 'user_email', 'notes', 'user_id'])
        );
      }
      return NextResponse.json({ data: combined, meta: { q: query.q, status: query.status, count: combined.length } });
    }

    if (action === 'update-transaction') {
      const { transactionId, status } = payload;
      let orderId: string | null = null;

      const ptUpdate = await supabaseAdmin
        .from('payment_transactions')
        .update({ status })
        .eq('id', transactionId)
        .select('order_id')
        .maybeSingle();

      if (ptUpdate.data?.order_id) {
        orderId = ptUpdate.data.order_id;
      } else {
        const txUpdate = await supabaseAdmin
          .from('transactions')
          .update({ status })
          .eq('id', transactionId)
          .select('order_id')
          .maybeSingle();
        if (txUpdate.data?.order_id) {
          orderId = txUpdate.data.order_id;
        }
      }
      if (!orderId) {
        const { data: orderRow } = await supabaseAdmin
          .from('hosting_orders')
          .select('id')
          .eq('id', transactionId)
          .maybeSingle();
        if (orderRow?.id) orderId = String(orderRow.id);
      }
      if (status === 'approved' && !orderId) {
        return NextResponse.json({ error: 'No linked order was found for this payment.' }, { status: 404 });
      }

      if (status === 'approved' && orderId) {
        const { data: current } = await supabaseAdmin
          .from('hosting_orders')
          .select('id, status, payment_proof_url, payment_status')
          .eq('id', orderId)
          .maybeSingle();
        const orderStatus = String(current?.status || '');
        const paidAlready = ['paid', 'provisioning', 'active', 'approved'].includes(orderStatus)
          || String(current?.payment_status || '') === 'paid';
        const proofReady = orderStatus === 'pending_verification' && Boolean(String(current?.payment_proof_url || '').trim());
        if (!paidAlready && !proofReady) {
          return NextResponse.json(
            { error: 'Approve after Razorpay capture or a submitted UPI/bank proof. Unpaid orders stay unpaid.' },
            { status: 409 },
          );
        }
        const fulfilled = await fulfillOrder(orderId, 'manual_transfer', transactionId, {
          manualOnly: Boolean(payload.manualOnly),
        });
        if (!fulfilled.success) {
          return NextResponse.json(
            {
              error: fulfilled.error || fulfilled.message || 'Payment was recorded, but fulfillment did not complete.',
              orderId,
            },
            { status: fulfilled.failClosed ? 503 : 409 },
          );
        }
      }
      return NextResponse.json({ ok: true, orderId });
    }

    // Create / Provision Manual Dedicated Server or Service
    if (action === 'create-manual-service') {
      const {
        user_id,
        user_email,
        order_id,
        plan_name = 'Manual Dedicated Server',
        tier = 'dedicated',
        domain,
        hostname,
        ip_address,
        ipv6_address,
        ssh_port = 22,
        username = 'root',
        password,
        ssh_public_key,
        web_console_url,
        control_panel_url,
        os_template = 'ubuntu-22.04',
        location = 'Mumbai (ap-west-in)',
        node_id,
        adapter = 'manual',
        vcpu = 4,
        ram_gb = 8,
        disk_gb = 160,
        firewall_rules = [],
        access_endpoints = {},
        manual_setup_notes,
        renewal_days = 30,
      } = payload;

      let resolvedUserId = user_id;
      const { findAuthUserIdByEmail, loadAuthEmailsByUserId, normalizeCustomerEmail, ensureCustomerOrder } =
        await import('@/lib/admin/serviceCustomer');
      let customerEmail = normalizeCustomerEmail(user_email);
      if (!resolvedUserId && customerEmail) {
        resolvedUserId = await findAuthUserIdByEmail(supabaseAdmin, customerEmail);
      }
      if (resolvedUserId && !customerEmail) {
        const authEmails = await loadAuthEmailsByUserId(supabaseAdmin, [String(resolvedUserId)]);
        customerEmail = authEmails.get(String(resolvedUserId)) || '';
      }

      if (!resolvedUserId) {
        return NextResponse.json(
          {
            error: customerEmail
              ? 'No customer account exists for that email. Ask the customer to sign up first.'
              : 'Customer email is required',
          },
          { status: 400 }
        );
      }

      const linkedOrderId = await ensureCustomerOrder(supabaseAdmin, {
        userId: String(resolvedUserId),
        email: customerEmail,
        orderId: order_id || null,
        planName: String(plan_name),
        tier: String(tier),
        domain: domain || null,
        hostname: hostname || null,
      });

      const generatedPassword = password || `Vh#${crypto.randomBytes(8).toString('hex')}!`;
      const { buildGuacamoleLaunchUrl } = await import('@/lib/console/guacamole');
      const { normalizeSavedConsoleUrl } = await import('@/lib/console/guacamole');
      const savedConsoleUrl = normalizeSavedConsoleUrl(web_console_url || payload.guacamole_url);
      const guacUrl = buildGuacamoleLaunchUrl({
        absoluteUrl: savedConsoleUrl,
        connectionId: payload.guacamole_connection_id || payload.guacamole_connection,
      });
      const consoleUrl = savedConsoleUrl || guacUrl;
      const endpoints = {
        ...(typeof access_endpoints === 'object' && access_endpoints ? access_endpoints : {}),
        ...(ip_address ? { ssh: `ssh ${username}@${ip_address} -p ${Number(ssh_port) || 22}` } : {}),
        ...(consoleUrl ? { web_console: consoleUrl, guacamole: consoleUrl } : {}),
        ...(control_panel_url ? { control_panel: control_panel_url } : {}),
      };

      const renewalAt = new Date(Date.now() + (Number(renewal_days) || 30) * 24 * 60 * 60 * 1000).toISOString();

      const { SERVICES_STAFF_SELECT, staffSafeServiceRow } = await import('@/lib/admin/servicesDesk');
      const { consoleCredentialUpdates } = await import('@/lib/console/accessFields');
      const consoleLogin = Object.fromEntries(
        Object.entries(consoleCredentialUpdates(payload)).filter(([, value]) => value),
      );
      const { data: created, error: createErr } = await supabaseAdmin
        .from('hosting_services')
        .insert({
          user_id: resolvedUserId,
          order_id: linkedOrderId || order_id || null,
          plan_name,
          tier,
          domain: domain || hostname || null,
          hostname: hostname || domain || null,
          ip_address: ip_address || null,
          ipv6_address: ipv6_address || null,
          ssh_port: Number(ssh_port) || 22,
          username,
          password: generatedPassword,
          ...consoleLogin,
          ssh_public_key: ssh_public_key || null,
          web_console_url: consoleUrl,
          control_panel_url: control_panel_url || null,
          os_template,
          location,
          node_id: node_id || null,
          adapter,
          provisioning_mode: 'manual',
          setup_status: 'ready',
          status: 'active',
          specs_json: {
            vcpu: Number(vcpu) || 4,
            ram_gb: Number(ram_gb) || 8,
            disk_gb: Number(disk_gb) || 160,
            ...(payload.guacamole_connection_id
              ? { guacamole_connection_id: String(payload.guacamole_connection_id) }
              : {}),
            ...(consoleUrl ? { guacamole_url: consoleUrl } : {}),
          },
          firewall_rules: Array.isArray(firewall_rules) ? firewall_rules : [],
          access_endpoints: endpoints,
          manual_setup_notes: manual_setup_notes || 'Provisioned manually via VaultHost Admin Console.',
          next_renewal_at: renewalAt,
          renewal_date: renewalAt,
          issued_at: new Date().toISOString(),
        })
        .select(SERVICES_STAFF_SELECT)
        .single();

      if (createErr) throw createErr;

      if (linkedOrderId || order_id) {
        await supabaseAdmin
          .from('hosting_orders')
          .update({
            status: 'active',
            user_id: resolvedUserId,
            ...(customerEmail ? { user_email: customerEmail } : {}),
            updated_at: new Date().toISOString(),
          })
          .eq('id', linkedOrderId || order_id);
      }

      {
        const { data: owner } = await supabaseAdmin.auth.admin.getUserById(String(resolvedUserId));
        const to = owner?.user?.email || (typeof user_email === 'string' ? user_email : '');
        if (to && created?.id) {
          const { emitMailEvent } = await import('@/lib/mail');
          const consoleUrl =
            (created.web_console_url as string) ||
            (typeof endpoints.guacamole === 'string' ? endpoints.guacamole : null) ||
            null;
          void emitMailEvent('credentials_delivered', {
            to,
            serviceId: String(created.id),
            orderId: linkedOrderId || (order_id ? String(order_id) : ''),
            planName: String(plan_name),
            hostname: hostname || domain || null,
            ipAddress: ip_address || null,
            username,
            sshPort: Number(ssh_port) || 22,
            webConsoleUrl: consoleUrl,
            guacamoleUrl: consoleUrl,
            controlPanelUrl: control_panel_url || null,
          });
        }
        const { notifyUser } = await import('@/lib/notifications');
        void notifyUser({
          userId: String(resolvedUserId),
          type: 'billing',
          title: 'Service ready',
          message: `${plan_name} credentials are available in your portal.`,
          severity: 'success',
          href: `/portal/service/${created?.id}`,
          relatedType: 'service',
          relatedId: String(created?.id || ''),
        });
      }

      return NextResponse.json({
        ok: true,
        service: staffSafeServiceRow((created || null) as Record<string, unknown> | null),
      });
    }

    // Retry or trigger automated provisioning on an existing service
    if (action === 'trigger-provision') {
      const { serviceId } = payload;
      if (!serviceId) return NextResponse.json({ error: 'serviceId is required' }, { status: 400 });
      try {
        await ProvisioningEngine.provisionService(serviceId);
      } catch (provErr) {
        const detail = provErr instanceof Error ? provErr.message : 'Provisioning failed';
        return NextResponse.json(
          {
            error:
              'Auto-provisioning did not complete. Deliver credentials manually, or connect a node and retry.',
            detail,
          },
          { status: 409 }
        );
      }
      const { SERVICES_STAFF_SELECT, staffSafeServiceRow } = await import('@/lib/admin/servicesDesk');
      const { data: updated } = await supabaseAdmin
        .from('hosting_services')
        .select(SERVICES_STAFF_SELECT)
        .eq('id', serviceId)
        .single();
      await logActivity('trigger_provision', `Provision triggered for ${serviceId}`, { serviceId });
      return NextResponse.json({
        ok: true,
        service: staffSafeServiceRow((updated || null) as Record<string, unknown> | null),
        message: 'Provisioning completed.',
      });
    }

    // Admin power & snapshot control on any service
    if (action === 'admin-service-power') {
      const { serviceId, command, snapshotName } = payload;
      if (!serviceId || !command) {
        return NextResponse.json({ error: 'serviceId and command are required' }, { status: 400 });
      }
      const { runAdminServiceCommand } = await import('@/lib/admin/serviceOps');
      const result = await runAdminServiceCommand(supabaseAdmin, {
        serviceId: String(serviceId),
        command: String(command),
        snapshotName: snapshotName ? String(snapshotName) : undefined,
      });
      if (!result.ok) {
        return NextResponse.json({ error: result.error || result.message, ...result }, { status: result.status });
      }
      await logActivity('admin_service_power', `${command} ${serviceId} (${result.applied})`, {
        serviceId,
        command,
        applied: result.applied,
      });
      return NextResponse.json(result);
    }

    // Live health & authentication probe across all backend platforms
    if (action === 'get-agent-control-plane') {
      const { getAgentControlPlane } = await import('@/lib/ai/agents/control-plane');
      const plane = await getAgentControlPlane();
      return NextResponse.json({ ok: true, ...plane });
    }

    if (action === 'set-agent-autonomy') {
      const { setAutonomyMode, listAutonomyModes } = await import('@/lib/ai/agents/autonomy');
      const raw = String(payload.mode || '').trim().toLowerCase().replace(/-/g, '_');
      const allowed = new Set(['observe', 'assist', 'propose', 'execute_gated']);
      if (!allowed.has(raw)) {
        return NextResponse.json(
          {
            error: 'mode must be observe | assist | propose | execute_gated',
            modes: listAutonomyModes(),
          },
          { status: 400 }
        );
      }
      const policy = await setAutonomyMode(
        raw as 'observe' | 'assist' | 'propose' | 'execute_gated'
      );
      await logActivity('ai_autonomy', `Autonomy mode → ${policy.mode}`, { mode: policy.mode });
      return NextResponse.json({ ok: true, autonomy: policy });
    }

    if (action === 'sync-litellm-models') {
      const { LiteLLMClient } = await import('@/lib/ai/litellm');
      const { probeLiteLLM } = await import('@/lib/ai/litellmConfig');
      const { data: cfgRow } = await supabaseAdmin
        .from('provisioning_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle();
      const probe = await probeLiteLLM((cfgRow || {}) as Record<string, unknown>);
      if (!probe.ok) {
        return NextResponse.json({
          ok: false,
          synced: 0,
          message: probe.message,
          probe,
        });
      }
      const litellm = new LiteLLMClient(cfgRow || {});
      const modelsRes = await litellm.listModels();
      if (!modelsRes.success || !modelsRes.data?.length) {
        return NextResponse.json({
          ok: false,
          synced: 0,
          message: modelsRes.error || 'No models returned from LiteLLM',
          probe,
        });
      }
      let synced = 0;
      let failed = 0;
      let lastWriteError = '';
      for (const model of modelsRes.data.slice(0, 80)) {
        const modelId = String(model.id || '').trim();
        if (!modelId) continue;
        const row = {
          tenant_id: 'platform',
          provider_id: `litellm:${modelId}`.slice(0, 180),
          provider_name: modelId.slice(0, 180),
          default_model: modelId.slice(0, 180),
          spend_limit_usd: 500,
          spend_current_usd: 0,
          rate_limit_tpm: 'proxy',
          rate_limit_rpm: 'proxy',
          api_key_masked: 'sk-••••platform',
          // Canonical CHECK value (also accept active after widen migration).
          status: 'operational',
          updated_at: new Date().toISOString(),
        };
        const { error } = await supabaseAdmin
          .from('cloud_ai_providers')
          .upsert(row, { onConflict: 'tenant_id,provider_id' });
        if (!error) synced += 1;
        else {
          failed += 1;
          lastWriteError = error.message || 'write failed';
        }
      }

      await logActivity('litellm', `Synced ${synced} model(s) into cloud_ai_providers`, {
        synced,
        failed,
      });
      return NextResponse.json({
        ok: synced > 0 || failed === 0,
        synced,
        failed,
        message:
          failed > 0 && synced === 0
            ? `Inventory write failed (${failed}). ${lastWriteError || 'Check cloud_ai_providers status constraint.'}`
            : `Synced ${synced} LiteLLM model(s) into platform inventory${failed ? ` (${failed} failed)` : ''}.`,
        probe,
      });
    }

    if (action === 'register-domain') {
      const serviceId = String(payload.serviceId || payload.service_id || '').trim();
      if (!serviceId) return NextResponse.json({ error: 'serviceId is required' }, { status: 400 });
      const { registerPaidDomain } = await import('@/lib/domains/registrarDesk');
      const result = await registerPaidDomain(supabaseAdmin, serviceId);
      await logActivity('register-domain', `register-domain ${serviceId}: ${result.message}`, { serviceId, ok: result.ok });
      if (!result.ok) return NextResponse.json({ error: result.message }, { status: 409 });
      return NextResponse.json({ ok: true, message: result.message });
    }

    if (action === 'list-domain-services') {
      const { isDomainService, registrarSummary } = await import('@/lib/domains/registrarDesk');
      const { domainLifecycle, domainLifecycleLabel } = await import('@/lib/domains/lifecycle');
      const { pgListTable } = await import('@/lib/db/pgFallback');
      let rows: Record<string, unknown>[] = [];
      const listed = await supabaseAdmin
        .from('hosting_services')
        .select('id, user_id, domain, hostname, plan_id, plan_name, tier, status, setup_status, specs_json, created_at, issued_at, renewal_date, next_renewal_at, billing_cycle')
        .order('created_at', { ascending: false })
        .limit(400);
      if (listed.error) {
        try {
          rows = ((await pgListTable('hosting_services', 'created_at', false)) || []) as Record<string, unknown>[];
        } catch {
          return NextResponse.json({ error: 'Domain services could not be loaded.' }, { status: 503 });
        }
      } else {
        rows = (listed.data || []) as Record<string, unknown>[];
      }
      const services = rows.filter((row) => isDomainService(row)).map((row) => {
        const registrar = registrarSummary(row);
        const lifecycle = domainLifecycle({ registrarStatus: registrar?.status, expires: registrar?.expires });
        return {
          id: row.id,
          user_id: row.user_id,
          domain: row.domain || row.hostname || null,
          plan_name: row.plan_name || null,
          status: row.status || null,
          setup_status: row.setup_status || null,
          expires_at: registrar?.expires || null,
          created_at: row.created_at || null,
          issued_at: row.issued_at || row.created_at || null,
          renewal_date: row.renewal_date || row.next_renewal_at || null,
          billing_cycle: row.billing_cycle || null,
          registrar,
          lifecycle,
          lifecycleLabel: domainLifecycleLabel(lifecycle),
        };
      });
      return NextResponse.json({ ok: true, services });
    }

    if (action === 'list-domain-operations') {
      const { publicDomainOperation } = await import('@/lib/domains/domainControl');
      const { pgListTable } = await import('@/lib/db/pgFallback');
      const listed = await supabaseAdmin
        .from('domain_operations')
        .select('id, service_id, user_id, domain, operation, status, response_code, response_detail, actor, created_at, completed_at')
        .order('created_at', { ascending: false })
        .limit(100);
      let rows: Record<string, unknown>[] = [];
      if (listed.error) {
        try {
          rows = ((await pgListTable('domain_operations', 'created_at', false)) || []) as Record<string, unknown>[];
        } catch {
          return NextResponse.json({ error: 'Domain operations could not be loaded.' }, { status: 503 });
        }
      } else {
        rows = (listed.data || []) as Record<string, unknown>[];
      }
      return NextResponse.json({ ok: true, operations: rows.slice(0, 100).map((row) => publicDomainOperation(row)) });
    }

    if (action === 'domain-control') {
      const serviceId = String(payload.serviceId || '').trim();
      const domainAction = String(payload.domainAction || '').trim();
      if (!serviceId || !domainAction) return NextResponse.json({ error: 'serviceId and domainAction are required' }, { status: 400 });
      const { runDomainControl } = await import('@/lib/domains/domainControl');
      const result = await runDomainControl({
        serviceId,
        action: domainAction as 'sync' | 'lock' | 'unlock' | 'nameservers' | 'email-auth-code',
        nameservers: Array.isArray(payload.nameservers) ? payload.nameservers.map(String) : [],
        actor: 'staff',
        admin: supabaseAdmin,
      });
      await logActivity('domain-control', `${domainAction} ${serviceId}: ${result.message}`, { serviceId, ok: result.ok });
      if (!result.ok) return NextResponse.json({ error: result.message }, { status: 409 });
      return NextResponse.json({ ok: true, message: result.message, registrar: result.registrar || null });
    }

    if (['get-domain-pricing', 'save-domain-pricing', 'sync-domain-costs', 'save-domain-account-policy'].includes(action)) {
      const { handleDomainPricingAdmin } = await import('@/lib/domains/pricingAdmin');
      const result = await handleDomainPricingAdmin(action, payload, supabaseAdmin, String(user.email || ''));
      if (action !== 'get-domain-pricing' && result.status === 200) {
        await logActivity(action, String(result.body.message || action), { action });
      }
      return NextResponse.json(result.body, { status: result.status });
    }

    if (action === 'get-domain-console') {
      const { handleDomainConsoleAdmin } = await import('@/lib/domains/consoleAdmin');
      const result = await handleDomainConsoleAdmin(action, payload, supabaseAdmin);
      return NextResponse.json(result.body, { status: result.status });
    }

    if (action === 'domain-console') {
      const op = String(payload.op || '');
      const readOp = /(-list|^detail|^health|^balance|^reconcile|^transfer-status|^transfer-check|^search-ops|^quote|^api-calls)$/.test(op);
      if (!readOp && staffRole !== 'master' && !hasAdminPermission(staffRole, 'admin.provision')) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const { handleDomainConsoleAdmin } = await import('@/lib/domains/consoleAdmin');
      const result = await handleDomainConsoleAdmin(action, payload, supabaseAdmin);
      if (result.status === 200 && !/(-list|^detail|^health|^balance|^reconcile|^transfer-status|^transfer-check|^search-ops|^quote|^api-calls)$/.test(op)) {
        await logActivity('domain-console', `${op}: ${String(result.body.message || 'done')}`, {
          op, serviceId: payload.serviceId || result.body.serviceId || null,
          ...(op === 'bulk' ? { operation: payload.operation, serviceIds: payload.serviceIds } : {}),
          ...(payload.operationId ? { operationId: payload.operationId } : {}),
          ...(payload.keyId ? { keyId: payload.keyId } : {}),
        });
      }
      return NextResponse.json(result.body, { status: result.status });
    }

    if (action === 'execute-domain-transfer') {
      const operationId = String(payload.operationId || '').trim();
      if (!operationId) return NextResponse.json({ error: 'operationId is required' }, { status: 400 });
      const { executeDomainTransfer } = await import('@/lib/domains/domainControl');
      const result = await executeDomainTransfer({ operationId, admin: supabaseAdmin });
      await logActivity('execute-domain-transfer', `${operationId}: ${result.message}`, { operationId, ok: result.ok });
      if (!result.ok) return NextResponse.json({ error: result.message }, { status: 409 });
      return NextResponse.json({ ok: true, message: result.message });
    }

    if (action === 'sync-domain') {
      const serviceId = String(payload.serviceId || payload.service_id || '').trim();
      if (!serviceId) return NextResponse.json({ error: 'serviceId is required' }, { status: 400 });
      const { syncDomainService } = await import('@/lib/domains/registrarDesk');
      const result = await syncDomainService(supabaseAdmin, serviceId);
      await logActivity('sync-domain', `sync-domain ${serviceId}: ${result.message}`, { serviceId, ok: result.ok });
      if (!result.ok) return NextResponse.json({ error: result.message }, { status: 409 });
      return NextResponse.json({ ok: true, message: result.message });
    }

    if (action === 'test-backend-service') {
      const { backend } = payload;
      const { data: settings } = await supabaseAdmin
        .from('provisioning_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle();
      const cfg = settings || {};
      const backendKeyEarly = String(backend || '').toLowerCase();
      if (backendKeyEarly === 'namesilo' || backendKeyEarly === 'namecheap' || backendKeyEarly === 'resellerclub' || backendKeyEarly === 'registrar') {
        const { probeRegistrar } = await import('@/lib/domains/registrarDesk');
        return NextResponse.json(await probeRegistrar(cfg as Record<string, unknown>, backendKeyEarly));
      }

      const targets: Record<
        string,
        {
          url?: string;
          fallbackUrls?: string[];
          headers?: Record<string, string>;
          label: string;
          warnUnsubstitutedSecret?: boolean;
        }
      > = {
        proxmox: {
          label: 'Proxmox VE',
          url: cfg.proxmox_url ? `${cfg.proxmox_url.replace(/\/+$/, '')}/api2/json/version` : '',
          headers: cfg.proxmox_token_id && (cfg.proxmox_token_secret || cfg.proxmox_secret)
            ? { Authorization: `PVEAPIToken=${cfg.proxmox_token_id}=${cfg.proxmox_token_secret || cfg.proxmox_secret}` }
            : undefined,
        },
        hestiacp: {
          label: 'HestiaCP',
          url: cfg.hestiacp_url ? `${cfg.hestiacp_url.replace(/\/+$/, '')}/api/` : '',
        },
        cyberpanel: {
          label: 'CyberPanel',
          url: cfg.cyberpanel_url ? `${cfg.cyberpanel_url.replace(/\/+$/, '')}/api/` : '',
        },
        pterodactyl: {
          label: 'Pterodactyl',
          url: cfg.pterodactyl_url ? `${cfg.pterodactyl_url.replace(/\/+$/, '')}/api/application/nodes` : '',
          headers: cfg.pterodactyl_api_key ? { Authorization: `Bearer ${cfg.pterodactyl_api_key}`, Accept: 'application/json' } : undefined,
        },
        powerdns: {
          label: 'PowerDNS',
          url: (cfg.powerdns_url || process.env.POWERDNS_URL)
            ? `${(cfg.powerdns_url || process.env.POWERDNS_URL).replace(/\/+$/, '')}/api/v1/servers/localhost`
            : '',
          headers: (cfg.powerdns_api_key || process.env.POWERDNS_API_KEY)
            ? { 'X-API-Key': cfg.powerdns_api_key || process.env.POWERDNS_API_KEY || '' }
            : undefined,
        },
        minio: {
          label: 'MinIO S3',
          url: (cfg.minio_endpoint || process.env.MINIO_ENDPOINT)
            ? `${(cfg.minio_endpoint || process.env.MINIO_ENDPOINT).replace(/\/+$/, '')}/minio/health/live`
            : '',
        },
        litellm: {
          label: 'LiteLLM AI Proxy',
          // Handled by dedicated probeLiteLLM() below — placeholder so unknown-backend check passes.
          url: (cfg.litellm_base_url || process.env.LITELLM_BASE_URL) || 'litellm-dedicated',
        },
        frp: {
          label: 'FRP Tunnel Admin',
          url: (cfg.frp_server_url || process.env.FRP_SERVER_URL)
            ? `${(cfg.frp_server_url || process.env.FRP_SERVER_URL).replace(/\/+$/, '')}/api/proxy/tcp`
            : '',
        },
        rabbitmq: {
          label: 'RabbitMQ Management',
          url: (cfg.rabbitmq_management_url || process.env.RABBITMQ_MANAGEMENT_URL)
            ? `${(cfg.rabbitmq_management_url || process.env.RABBITMQ_MANAGEMENT_URL).replace(/\/+$/, '')}/api/overview`
            : '',
        },
        coolify: {
          label: 'Coolify Pages',
          url: (cfg.coolify_base_url || process.env.COOLIFY_BASE_URL)
            ? `${(cfg.coolify_base_url || process.env.COOLIFY_BASE_URL).replace(/\/+$/, '')}/api/v1/healthcheck`
            : '',
          headers: (cfg.coolify_api_key || process.env.COOLIFY_API_KEY)
            ? { Authorization: `Bearer ${cfg.coolify_api_key || process.env.COOLIFY_API_KEY}` }
            : undefined,
        },
        k3s: {
          label: 'K3s Kubernetes',
          url: (cfg.k3s_api_url || process.env.K3S_API_URL)
            ? `${(cfg.k3s_api_url || process.env.K3S_API_URL).replace(/\/+$/, '')}/readyz`
            : '',
          headers: (cfg.k3s_bearer_token || process.env.K3S_BEARER_TOKEN)
            ? { Authorization: `Bearer ${cfg.k3s_bearer_token || process.env.K3S_BEARER_TOKEN}` }
            : undefined,
        },
        workerd: {
          label: 'Cloudflare Workerd',
          url: (cfg.workerd_api_url || process.env.WORKERD_API_URL)
            ? `${(cfg.workerd_api_url || process.env.WORKERD_API_URL).replace(/\/+$/, '')}/health`
            : '',
        },
        namecheap: {
          label: 'Namecheap API',
          url: cfg.namecheap_api_user ? 'https://api.sandbox.namecheap.com/xml.response' : '',
        },
        odoo: {
          label: 'Odoo ERP / CRM',
          url: cfg.odoo_url ? `${cfg.odoo_url.replace(/\/+$/, '')}/web/health` : '',
        },
      };

      const backendKey = String(backend || '').toLowerCase();
      const target = targets[backendKey];
      if (!target) {
        return NextResponse.json({ error: `Unknown backend: ${backend}` }, { status: 400 });
      }

      // LiteLLM: dedicated reachability + /models auth check (401 must not report ok=true).
      if (backendKey === 'litellm') {
        const { probeLiteLLM } = await import('@/lib/ai/litellmConfig');
        const result = await probeLiteLLM(cfg as Record<string, unknown>);
        return NextResponse.json(result);
      }

      if (!target.url) {
        return NextResponse.json({
          ok: false,
          configured: false,
          reachable: false,
          message: `${target.label} URL is not configured yet. Enter endpoint credentials above or deploy via Docker/Ansible.`,
        });
      }

      const start = Date.now();
      let reachable = false;
      let statusCode = 0;
      let msg = '';
      const probeUrls = [target.url, ...(target.fallbackUrls || [])].filter(Boolean);

      for (const probeUrl of probeUrls) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 4500);
          const res = await fetch(probeUrl, {
            method: 'GET',
            headers: target.headers,
            signal: controller.signal,
          });
          clearTimeout(timer);
          reachable = true;
          statusCode = res.status;
          msg = `${target.label} responded HTTP ${res.status} in ${Date.now() - start}ms`;
          break;
        } catch (err: any) {
          const cause = err?.cause;
          const causeCode = cause?.code || cause?.errno || '';
          const causeMsg = cause?.message ? String(cause.message) : '';
          const detail =
            err?.name === 'AbortError'
              ? 'timeout after 4.5s'
              : [err?.message, causeCode, causeMsg].filter(Boolean).join(' — ');
          msg = `${target.label} probe failed: ${detail}`;
        }
      }

      const authOk = statusCode >= 200 && statusCode < 300;
      return NextResponse.json({
        ok: reachable && authOk,
        configured: true,
        reachable,
        statusCode,
        latencyMs: Date.now() - start,
        message: msg,
      });
    }

    if (action === 'save-platform-controls') {
      const { loadPlatformControls, clearPlatformControlsCache } = await import('@/lib/platform/controls');
      const current = await loadPlatformControls();
      const incomingPass = String(payload.smtp_pass || '');
      const smtpPort = Number(payload.smtp_port || current.smtp_port || 587);
      if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
        return NextResponse.json({ error: 'SMTP port must be a number between 1 and 65535' }, { status: 400 });
      }
      const smtpFrom = String(payload.smtp_from ?? current.smtp_from).trim();
      if (smtpFrom && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(smtpFrom)) {
        return NextResponse.json({ error: 'From email must be a valid address' }, { status: 400 });
      }
      const guacamoleUrl = String(payload.guacamole_public_url || 'https://lab.elsxglobal.com/guacamole').trim();
      if (guacamoleUrl && !/^https?:\/\//i.test(guacamoleUrl)) {
        return NextResponse.json({ error: 'Console URL must start with http(s)' }, { status: 400 });
      }
      const mailProviderRaw = String(payload.mail_provider ?? current.mail_provider ?? process.env.MAIL_PROVIDER ?? 'auto').trim().toLowerCase();
      const mailProvider = mailProviderRaw === 'smtp' || mailProviderRaw === 'resend' || mailProviderRaw === 'postal' ? mailProviderRaw : 'auto';
      const row = {
        id: 1,
        smtp_host: String(payload.smtp_host ?? current.smtp_host).trim(),
        smtp_port: smtpPort,
        smtp_user: String(payload.smtp_user ?? current.smtp_user).trim(),
        smtp_pass: incomingPass ? incomingPass : current.smtp_pass,
        smtp_from: smtpFrom,
        smtp_sender_name: String(payload.smtp_sender_name ?? current.smtp_sender_name).trim(),
        guacamole_public_url: guacamoleUrl,
        mail_provider: mailProvider,
        updated_at: new Date().toISOString(),
      };
      const { error: saveErr } = await supabaseAdmin.from('platform_controls').upsert(row, { onConflict: 'id' });
      if (saveErr) throw saveErr;
      clearPlatformControlsCache();
      await loadPlatformControls();
      await logActivity('platform_controls', 'Updated email and console controls', {
        smtp_host: row.smtp_host,
        guacamole_public_url: row.guacamole_public_url,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === 'get-platform-connectivity') {
      const { loadPlatformControls, maskPlatformControls } = await import('@/lib/platform/controls');
      const controls = maskPlatformControls(await loadPlatformControls());
      const { guacamoleConfigured, getGuacamolePublicUrl } = await import('@/lib/console/guacamole');
      const smtpHost = (process.env.SMTP_HOST || '').trim();
      const restUrl = (process.env.SUPABASE_URL || 'http://api-gw:8000').replace(/\/+$/, '');
      let restStatus = 'unknown';
      let restLatency = -1;
      try {
        const started = Date.now();
        const restRes = await fetch(`${restUrl}/rest/v1/`, {
          headers: {
            apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.ANON_KEY || '',
            Authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.ANON_KEY || ''}`,
          },
          signal: AbortSignal.timeout(4000),
        });
        restLatency = Date.now() - started;
        restStatus = restRes.ok || restRes.status === 200 || restRes.status === 404 ? 'reachable' : `http ${restRes.status}`;
      } catch {
        restStatus = 'unreachable';
      }
      return NextResponse.json({
        email: {
          smtpHostSet: Boolean(controls.smtp_host || smtpHost),
          smtpHost: controls.smtp_host || smtpHost || null,
          smtpPort: String(controls.smtp_port || process.env.SMTP_PORT || '587'),
          sender: controls.smtp_from || process.env.SMTP_ADMIN_EMAIL || process.env.SMTP_FROM || null,
          passwordSet: Boolean(controls.smtp_pass_configured || process.env.SMTP_PASS),
        },
        rest: {
          status: restStatus,
          latencyMs: restLatency,
          internalUrlUsesGateway: !/elsxglobal\.com/i.test(restUrl),
        },
        console: {
          configured: guacamoleConfigured(),
          publicUrl: getGuacamolePublicUrl(),
        },
        controls,
        completeInCoolify: [
          'SMTP_HOST',
          'SMTP_PORT',
          'SMTP_USER',
          'SMTP_PASS',
          'SMTP_ADMIN_EMAIL',
          'GUACAMOLE_PUBLIC_URL=https://lab.elsxglobal.com/guacamole',
        ],
      });
    }

    if (action === 'repair-postgrest') {
      const result = await healPostgrestSchema();
      return NextResponse.json(result);
    }

    // Sync enterprise catalog plans into PostgreSQL hosting_plans
    if (action === 'sync-catalog-plans') {
      const records: any[] = [];
      let sortIdx = 1;

      for (const p of Object.values(CORE_HOSTING_PLANS)) {
        if (!PLAN_MAP[p.id]) continue;
        const registry = PLAN_MAP[p.id];
        const feats = Array.isArray(p.features) ? p.features : [];
        records.push({
          id: p.id,
          slug: p.id,
          name: p.name,
          tier: p.tier,
          category: registry.category,
          price_monthly: registry.price_monthly_paise / 100,
          price_annual: getAnnualPricing(registry.price_monthly_paise / 100, registry.price_annual_paise / 100).annualTotal,
          price_monthly_paise: registry.price_monthly_paise,
          price_annual_paise: registry.price_annual_paise,
          cpu: feats.find((f) => /vcpu|core/i.test(f)) || null,
          ram: feats.find((f) => /\bram\b/i.test(f)) || null,
          storage: feats.find((f) => /nvme|ssd|storage|raid/i.test(f)) || null,
          bandwidth: feats.find((f) => /bandwidth|unmetered|tb/i.test(f)) || null,
          short_description: p.short_description,
          features: feats,
          is_popular: Boolean(registry.is_popular) || p.id === 'vps-pro' || p.id.endsWith('-pro') || p.id.endsWith('-business'),
          is_active: registry.is_active !== false,
          sort_order: registry.sort_order ?? sortIdx++,
        });
      }

      for (const prod of Object.values(CLOUD_PRICING)) {
        for (const t of prod.tiers) {
          const planId = t.ctaPlanId || t.id;
          const registry = PLAN_MAP[planId];
          records.push({
            id: planId,
            slug: planId,
            name: `${prod.productName} ${t.name}`,
            tier: prod.productId,
            category: registry?.category || prod.productId,
            price_monthly: registry ? registry.price_monthly_paise / 100 : t.monthlyPrice,
            price_annual: registry
              ? getAnnualPricing(registry.price_monthly_paise / 100, registry.price_annual_paise / 100).annualTotal
              : t.monthlyPrice === 0
                ? 0
                : getAnnualPricing(t.monthlyPrice, t.annualPrice * 12).annualTotal,
            price_monthly_paise: registry ? registry.price_monthly_paise : Math.round(Number(t.monthlyPrice) * 100),
            price_annual_paise: registry ? registry.price_annual_paise : Math.round(Number(t.annualPrice || 0) * 100),
            short_description: t.description,
            features: t.features,
            is_popular: Boolean(t.highlighted),
            is_active: registry ? registry.is_active !== false : true,
            sort_order: sortIdx++,
          });
        }
      }

      const uniqueRecords = [...new Map(records.map((row) => [String(row.id), row])).values()];
      const { error } = await supabaseAdmin.from('hosting_plans').upsert(uniqueRecords, { onConflict: 'id' });
      if (error) {
        if (isPostgrestUnavailable(error)) {
          healPostgrestSchema().catch(() => {});
          for (const rec of uniqueRecords) {
            await pgUpsertRow('hosting_plans', rec, 'id');
          }
        } else {
          throw error;
        }
      }

      return NextResponse.json({
        ok: true,
        syncedCount: uniqueRecords.length,
        message: `Synchronized ${uniqueRecords.length} calibrated enterprise plans into hosting_plans.`,
      });
    }

    if (action === 'system-terminal') {
      const line = String(payload.command || payload.line || '').trim().toLowerCase();
      const [cmd] = line.split(/\s+/);
      const allowed = ['help', 'health', 'mail', 'console', 'rest', 'orders', 'whoami'];
      if (!cmd || !allowed.includes(cmd)) {
        return NextResponse.json({
          ok: false,
          output: `Unknown command. Type help. This terminal does not run shell or SQL.`,
        });
      }
      if (cmd === 'help') {
        return NextResponse.json({
          ok: true,
          output: [
            'help     commands',
            'whoami   signed-in staff',
            'health   plan, order, and service counts',
            'orders   order counts by status',
            'mail     whether SMTP is set (no password)',
            'console  Guacamole URL',
            'rest     reload the API schema',
          ].join('\n'),
        });
      }
      if (cmd === 'whoami') {
        return NextResponse.json({
          ok: true,
          output: `${user.email || 'staff'}  role=${staffRole}`,
        });
      }
      if (cmd === 'mail') {
        const { loadPlatformControls } = await import('@/lib/platform/controls');
        const controls = await loadPlatformControls();
        const host = controls.smtp_host || process.env.SMTP_HOST || '';
        return NextResponse.json({
          ok: true,
          output: host
            ? `smtp host ${host}  password ${controls.smtp_pass || process.env.SMTP_PASS ? 'set' : 'missing'}`
            : 'smtp is not set. Open Email & API or set SMTP_HOST on the app and auth services.',
        });
      }
      if (cmd === 'console') {
        const { getGuacamolePublicUrl } = await import('@/lib/console/guacamole');
        return NextResponse.json({ ok: true, output: getGuacamolePublicUrl() });
      }
      if (cmd === 'rest') {
        const healed = await healPostgrestSchema();
        return NextResponse.json({
          ok: healed.ok,
          output: healed.ok ? 'PostgREST schema reload requested.' : 'Schema reload failed.',
        });
      }
      const [plansRes, ordersRes, servicesRes] = await Promise.all([
        supabaseAdmin.from('hosting_plans').select('id', { count: 'exact', head: true }),
        supabaseAdmin.from('hosting_orders').select('status'),
        supabaseAdmin.from('hosting_services').select('id', { count: 'exact', head: true }),
      ]);
      if (cmd === 'orders') {
        const counts: Record<string, number> = {};
        for (const row of ordersRes.data || []) {
          const status = String((row as { status?: string }).status || 'unknown');
          counts[status] = (counts[status] || 0) + 1;
        }
        const lines = Object.entries(counts).map(([status, count]) => `${status}  ${count}`);
        return NextResponse.json({ ok: true, output: lines.join('\n') || 'no orders' });
      }
      return NextResponse.json({
        ok: true,
        output: `plans ${plansRes.count || 0}\norders ${(ordersRes.data || []).length}\nservices ${servicesRes.count || 0}`,
      });
    }

    // Live platform telemetry & config diagnostics
    if (action === 'system-diagnostics') {
      const { loadDiagnostics } = await import('@/lib/admin/overviewData');
      let diag: Awaited<ReturnType<typeof loadDiagnostics>>;
      try {
        diag = await loadDiagnostics();
      } catch {
        return NextResponse.json({ error: 'Diagnostics could not be loaded' }, { status: 503 });
      }
      const { counts } = diag;
      const cfg = diag.cfg as Record<string, any>; /* provisioning_settings row */

      const { resolveMailTransportReady } = await import('@/lib/mail/transport');
      const smtpReady = await resolveMailTransportReady();
      const { guacamoleConfigured, guacamoleEmbedEnabled } = await import('@/lib/console/guacamole');
      const { webPushConfigured } = await import('@/lib/notifications/push');

      return NextResponse.json({
        counts,
        backendsConfigured: {
          proxmox: Boolean(cfg.proxmox_url && (cfg.proxmox_token_secret || cfg.proxmox_secret)),
          hestiacp: Boolean(cfg.hestiacp_url && (cfg.hestiacp_user || cfg.hestiacp_username)),
          cyberpanel: Boolean(cfg.cyberpanel_url),
          pterodactyl: Boolean(cfg.pterodactyl_url && cfg.pterodactyl_api_key),
          powerdns: Boolean(cfg.powerdns_url || process.env.POWERDNS_URL),
          minio: Boolean(cfg.minio_endpoint || process.env.MINIO_ENDPOINT),
          litellm: Boolean(cfg.litellm_base_url || process.env.LITELLM_BASE_URL),
          frp: Boolean(cfg.frp_server_url || process.env.FRP_SERVER_URL),
          rabbitmq: Boolean(cfg.rabbitmq_management_url || process.env.RABBITMQ_MANAGEMENT_URL),
          coolify: Boolean(cfg.coolify_base_url || process.env.COOLIFY_BASE_URL),
          k3s: Boolean(cfg.k3s_api_url || process.env.K3S_API_URL),
          workerd: Boolean(cfg.workerd_api_url || process.env.WORKERD_API_URL),
          namecheap: Boolean(cfg.namecheap_api_user),
          namesilo: Boolean(cfg.domains_enabled && cfg.domains_api_key && (cfg.domains_provider || 'namesilo') === 'namesilo'),
          odoo: Boolean(cfg.odoo_url),
          smtp: smtpReady,
          guacamole: guacamoleConfigured(),
          guacamoleEmbed: guacamoleEmbedEnabled(),
          webPush: webPushConfigured(),
          twilioSms: Boolean(
            process.env.TWILIO_ACCOUNT_SID &&
              process.env.TWILIO_AUTH_TOKEN &&
              process.env.TWILIO_FROM_NUMBER
          ),
          notificationCronHint:
            'Daily POST /api/platform/notifications/collect via scripts/notification-collect.mjs',
        },
      });
    }

    if (action === 'list-access-rates') {
      const { listAccessRatePolicies } = await import('@/lib/access/rates');
      const policies = await listAccessRatePolicies(supabaseAdmin);
      return NextResponse.json({ ok: true, policies });
    }

    if (action === 'save-access-rate') {
      if (staffRole !== 'master') return NextResponse.json({ error: 'Forbidden: master admin required' }, { status: 403 });
      const { saveAccessRatePolicy } = await import('@/lib/access/rates');
      try {
        const policy = await saveAccessRatePolicy(supabaseAdmin, {
          scope: String(payload.scope || 'global') as never,
          scope_key: String(payload.scope_key || '*'),
          checkout_rpm: payload.checkout_rpm as never,
          payment_rpm: payload.payment_rpm as never,
          api_rpm: payload.api_rpm as never,
          seat_limit: payload.seat_limit as never,
          usage_cap_paise: payload.usage_cap_paise as never,
          notes: payload.notes ? String(payload.notes) : null,
          updatedBy: user.id,
        });
        await logActivity('access_rate_saved', `Saved access rate ${policy.scope}:${policy.scope_key}`, policy as never);
        const { publishBusEvent } = await import('@/lib/bus/eventBus');
        await publishBusEvent(supabaseAdmin, {
          channel: 'access.rate',
          eventType: 'access_rate.saved',
          modelId: 'access.rate',
          recordId: String(policy.id || ''),
          actorUserId: user.id,
          payload: { scope: policy.scope, scope_key: policy.scope_key },
        });
        return NextResponse.json({ ok: true, policy });
      } catch (rateErr) {
        return NextResponse.json({ error: rateErr instanceof Error ? rateErr.message : 'Access rate could not be saved' }, { status: 400 });
      }
    }

    if (action === 'delete-access-rate') {
      if (staffRole !== 'master') return NextResponse.json({ error: 'Forbidden: master admin required' }, { status: 403 });
      const { deleteAccessRatePolicy } = await import('@/lib/access/rates');
      const id = String(payload.id || '');
      if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
      await deleteAccessRatePolicy(supabaseAdmin, id);
      await logActivity('access_rate_deleted', `Deleted access rate ${id}`, { id });
      return NextResponse.json({ ok: true });
    }

    if (action === 'list-allocations') {
      const { listAllocations, scopedAllocationKinds } = await import('@/lib/allocations/service');
      const kinds = scopedAllocationKinds(staffRole);
      if (kinds && kinds.length === 0) return NextResponse.json({ ok: true, allocations: [] });
      let allocations = await listAllocations(supabaseAdmin, {
        recipientUserId: payload.recipientUserId ? String(payload.recipientUserId) : null,
        resourceKind: payload.resourceKind ? String(payload.resourceKind) : null,
        q: payload.q ? String(payload.q) : null,
      });
      if (kinds) allocations = allocations.filter((row) => kinds.includes(String((row as { resource_kind?: string }).resource_kind || '') as never));
      return NextResponse.json({ ok: true, allocations });
    }

    if (action === 'create-allocation') {
      if (staffRole !== 'master') return NextResponse.json({ error: 'Forbidden: master admin required' }, { status: 403 });
      const { createAllocation } = await import('@/lib/allocations/service');
      try {
        const allocation = await createAllocation(supabaseAdmin, {
          recipientUserId: String(payload.recipientUserId || ''),
          recipientKind: payload.recipientKind === 'staff' ? 'staff' : 'customer',
          resourceKind: String(payload.resourceKind || '') as never,
          grantMode: String(payload.grantMode || 'one_time') as never,
          quantity: Number(payload.quantity),
          unit: payload.unit ? String(payload.unit) : undefined,
          cycle: payload.cycle ? String(payload.cycle) : null,
          startsAt: payload.startsAt ? String(payload.startsAt) : null,
          expiresAt: payload.expiresAt ? String(payload.expiresAt) : null,
          reason: String(payload.reason || ''),
          actorUserId: user.id,
          actorEmail: user.email,
        });
        await logActivity('allocation_granted', `Granted ${payload.resourceKind} to ${payload.recipientUserId}`, {
          allocationId: allocation.id,
          reason: payload.reason,
        });
        const { publishBusEvent } = await import('@/lib/bus/eventBus');
        await publishBusEvent(supabaseAdmin, {
          channel: 'resource.allocation',
          eventType: 'allocation.granted',
          modelId: 'resource.allocation',
          recordId: String(allocation.id),
          actorUserId: user.id,
          payload: { userId: payload.recipientUserId, resourceKind: payload.resourceKind },
        });
        return NextResponse.json({ ok: true, allocation });
      } catch (allocErr) {
        return NextResponse.json({ error: allocErr instanceof Error ? allocErr.message : 'Allocation could not be saved' }, { status: 400 });
      }
    }

    if (action === 'revoke-allocation') {
      if (staffRole !== 'master') return NextResponse.json({ error: 'Forbidden: master admin required' }, { status: 403 });
      const { revokeAllocation } = await import('@/lib/allocations/service');
      try {
        const allocation = await revokeAllocation(supabaseAdmin, String(payload.allocationId || ''), {
          reason: String(payload.reason || ''),
          actorUserId: user.id,
          actorEmail: user.email,
        });
        await logActivity('allocation_revoked', `Revoked allocation ${payload.allocationId}`, { reason: payload.reason });
        const { publishBusEvent } = await import('@/lib/bus/eventBus');
        await publishBusEvent(supabaseAdmin, {
          channel: 'resource.allocation',
          eventType: 'allocation.revoked',
          modelId: 'resource.allocation',
          recordId: String(payload.allocationId || ''),
          actorUserId: user.id,
        });
        return NextResponse.json({ ok: true, allocation });
      } catch (allocErr) {
        return NextResponse.json({ error: allocErr instanceof Error ? allocErr.message : 'Allocation could not be revoked' }, { status: 400 });
      }
    }

    if (action === 'override-allocation') {
      if (staffRole !== 'master') return NextResponse.json({ error: 'Forbidden: master admin required' }, { status: 403 });
      const { overrideAllocation } = await import('@/lib/allocations/service');
      try {
        const allocation = await overrideAllocation(supabaseAdmin, String(payload.allocationId || ''), {
          remaining: payload.remaining != null ? Number(payload.remaining) : undefined,
          expiresAt: payload.expiresAt !== undefined ? (payload.expiresAt ? String(payload.expiresAt) : null) : undefined,
          reason: String(payload.reason || ''),
          actorUserId: user.id,
          actorEmail: user.email,
        });
        await logActivity('allocation_overridden', `Overrode allocation ${payload.allocationId}`, { reason: payload.reason });
        const { publishBusEvent } = await import('@/lib/bus/eventBus');
        await publishBusEvent(supabaseAdmin, {
          channel: 'resource.allocation',
          eventType: 'allocation.overridden',
          modelId: 'resource.allocation',
          recordId: String(payload.allocationId || ''),
          actorUserId: user.id,
        });
        return NextResponse.json({ ok: true, allocation });
      } catch (allocErr) {
        return NextResponse.json({ error: allocErr instanceof Error ? allocErr.message : 'Allocation could not be overridden' }, { status: 400 });
      }
    }

    if (action === 'list-allocation-events') {
      const { loadAllocationEvents } = await import('@/lib/allocations/service');
      const allocationId = String(payload.allocationId || '');
      if (!allocationId) return NextResponse.json({ error: 'allocationId required' }, { status: 400 });
      const events = await loadAllocationEvents(supabaseAdmin, allocationId);
      return NextResponse.json({ ok: true, events });
    }

    if (action === 'list-automation-rules') {
      const { listAutomationRules } = await import('@/lib/automation/engine');
      try {
        const data = await listAutomationRules(supabaseAdmin);
        return NextResponse.json({ ok: true, ...data });
      } catch (autoErr) {
        return NextResponse.json({ error: autoErr instanceof Error ? autoErr.message : 'Automation rules could not be loaded' }, { status: 503 });
      }
    }

    if (action === 'save-automation-rule') {
      if (staffRole !== 'master') return NextResponse.json({ error: 'Forbidden: master admin required' }, { status: 403 });
      const { saveAutomationRule } = await import('@/lib/automation/engine');
      try {
        const rule = await saveAutomationRule(supabaseAdmin, {
          id: payload.id ? String(payload.id) : undefined,
          name: String(payload.name || ''),
          enabled: payload.enabled !== false,
          trigger_event: String(payload.trigger_event || ''),
          condition: (payload.condition || {}) as Record<string, unknown>,
          action_type: String(payload.action_type || ''),
          action_payload: (payload.action_payload || {}) as Record<string, unknown>,
          createdBy: user.id,
        });
        await logActivity('automation_rule_saved', `Saved automation rule ${rule.name}`, { id: rule.id });
        const { publishBusEvent } = await import('@/lib/bus/eventBus');
        await publishBusEvent(supabaseAdmin, {
          channel: 'automation.rule',
          eventType: 'automation.rule_saved',
          modelId: 'automation.rule',
          recordId: String(rule.id),
          actorUserId: user.id,
        });
        return NextResponse.json({ ok: true, rule });
      } catch (autoErr) {
        return NextResponse.json({ error: autoErr instanceof Error ? autoErr.message : 'Rule could not be saved' }, { status: 400 });
      }
    }

    if (action === 'delete-automation-rule') {
      if (staffRole !== 'master') return NextResponse.json({ error: 'Forbidden: master admin required' }, { status: 403 });
      const { deleteAutomationRule } = await import('@/lib/automation/engine');
      const id = String(payload.id || '');
      if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
      await deleteAutomationRule(supabaseAdmin, id);
      await logActivity('automation_rule_deleted', `Deleted automation rule ${id}`, { id });
      return NextResponse.json({ ok: true });
    }

    if (action === 'list-model-records') {
      const { getModel } = await import('@/lib/models/registry');
      const modelId = String(payload.modelId || '');
      const model = getModel(modelId);
      if (!model) return NextResponse.json({ error: 'Unknown model' }, { status: 404 });
      if (model.table === 'auth.users') {
        const listed = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 20 });
        const records = (listed.data?.users || []).map((row) => ({
          id: row.id,
          email: row.email,
          created_at: row.created_at,
        }));
        return NextResponse.json({ ok: true, modelId, records });
      }
      const cols = (model.fields || [])
        .map((field) => field.name)
        .filter((name) => /^[a-z_][a-z0-9_]*$/i.test(name) && !/password|secret|api_key|token|hash|credential/i.test(name));
      const select = cols.length ? cols.join(',') : 'id';
      const { data, error } = await supabaseAdmin.from(model.table).select(select).limit(20);
      if (error) return NextResponse.json({ error: 'Model records could not be loaded' }, { status: 503 });
      return NextResponse.json({ ok: true, modelId, records: data || [] });
    }

    if (action === 'ops-health-dashboard') {
      const { collectHealthSnapshot } = await import('@/lib/health/snapshot');
      const { listBusEventsSince } = await import('@/lib/bus/eventBus');
      const { activateDueAllocations } = await import('@/lib/allocations/service');
      await activateDueAllocations(supabaseAdmin);
      const snap = await collectHealthSnapshot({ heal: false });
      const { collectEcosystemMonitors, summarizeEcosystem } = await import('@/lib/health/ecosystem');
      const ecosystem = summarizeEcosystem(await collectEcosystemMonitors());
      const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const busEvents = await listBusEventsSince(supabaseAdmin, since, 100);
      const { data: jobs } = await supabaseAdmin.from('orchestration_jobs').select('id, state').limit(300);
      const queued = (jobs || []).filter((job: { state?: string }) => ['queued', 'pending', 'claimed'].includes(String(job.state || ''))).length;
      const failed = (jobs || []).filter((job: { state?: string }) => String(job.state || '') === 'failed').length;
      return NextResponse.json({
        ok: true,
        health: snap.body,
        ecosystem,
        bus: { recent: busEvents.length, lastEventAt: busEvents.length ? busEvents[busEvents.length - 1].created_at : null },
        queue: { queued, failed },
        cron: [
          { id: 'backup', schedule: '0 2 * * *', path: 'scripts/backup.sh', purpose: 'Nightly database dump' },
          { id: 'health', schedule: '*/5 * * * *', path: 'scripts/health-monitor.sh', purpose: 'Health check and auto-heal' },
          { id: 'meter', schedule: '0 * * * *', path: 'scripts/meter-collect.mjs', purpose: 'Hourly usage meters' },
          { id: 'notifications', schedule: '15 6 * * *', path: 'scripts/notification-collect.mjs', purpose: 'Renewal and offer notices' },
          { id: 'mail', schedule: '*/5 * * * *', path: 'scripts/mail-drain.mjs', purpose: 'Retry failed transactional mail' },
          { id: 'orchestration', schedule: '*/5 * * * *', path: 'scripts/orchestration-drain.mjs', purpose: 'Reclaim stuck jobs and process the outbox' },
          { id: 'usage-invoice', schedule: '45 6 * * *', path: 'scripts/usage-invoice.mjs', purpose: 'Unbilled usage invoices' },
          { id: 'alerts', schedule: '*/15 * * * *', path: 'scripts/alert-collect.mjs', purpose: 'Portal alert rule evaluation' },
          { id: 'ecosystem', schedule: '*/5 * * * *', path: 'scripts/ecosystem-collect.mjs', purpose: 'Desk, portal, admin, and add-on monitors' },
          { id: 'dns', schedule: '15 * * * *', path: 'scripts/dns-collect.mjs', purpose: 'VaultDNS delegation, reconcile, and meter' },
          { id: 'domain-sync', schedule: '30 */2 * * *', path: 'scripts/domain-sync.mjs', purpose: 'Registrar domain sync' },
          { id: 'worker-cron', schedule: '* * * * *', path: 'scripts/worker-cron-collect.mjs', purpose: 'Worker cron triggers' },
          { id: 'bus', schedule: '*/5 * * * *', path: 'scripts/bus-drain.mjs', purpose: 'Retry failed event bus deliveries' },
        ],
      });
    }

    if (action === 'bulk-suspend-users') {
      if (staffRole !== 'master') return NextResponse.json({ error: 'Bulk suspend is limited to master admins' }, { status: 403 });
      const userIds = Array.isArray(payload.userIds) ? payload.userIds.map(String) : [];
      if (!userIds.length) return NextResponse.json({ error: 'userIds required' }, { status: 400 });
      let updated = 0;
      for (const userId of userIds) {
        if (userId === user.id) continue;
        const { data: existing } = await supabaseAdmin.auth.admin.getUserById(userId);
        if (!existing?.user) continue;
        await supabaseAdmin.auth.admin.updateUserById(userId, {
          app_metadata: { ...(existing.user.app_metadata || {}), suspended: true, suspended_at: new Date().toISOString(), suspended_by: user.email },
          ban_duration: '876000h',
        } as never);
        updated += 1;
      }
      await logActivity('bulk_suspend_users', `Suspended ${updated} accounts`, { userIds });
      return NextResponse.json({ ok: true, updated });
    }

    if (action === 'bulk-assign-tickets') {
      const ticketIds = Array.isArray(payload.ticketIds) ? payload.ticketIds.map(String) : [];
      const assignedTo = String(payload.assigned_to || payload.assignedTo || '').trim();
      if (!ticketIds.length || !assignedTo) return NextResponse.json({ error: 'ticketIds and assigned_to required' }, { status: 400 });
      const { error } = await supabaseAdmin.from('support_tickets').update({ assigned_to: assignedTo, updated_at: new Date().toISOString() }).in('id', ticketIds);
      if (error) return NextResponse.json({ error: 'Tickets could not be assigned' }, { status: 400 });
      await logActivity('bulk_assign_tickets', `Assigned ${ticketIds.length} tickets to ${assignedTo}`, { ticketIds, assignedTo });
      return NextResponse.json({ ok: true, updated: ticketIds.length });
    }

    if (action === 'bulk-export-desk') {
      const desk = String(payload.desk || '');
      if (desk === 'users') {
        const listed = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
        const rows = (listed.data?.users || []).map((row) => [row.id, row.email || '', row.created_at || '']);
        const csv = ['id,email,created_at', ...rows.map((cols) => cols.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n');
        return NextResponse.json({ ok: true, csv, filename: 'users.csv' });
      }
      if (desk === 'orders') {
        const { data } = await supabaseAdmin.from('hosting_orders').select('id, plan_name, status, user_email, total, created_at').order('created_at', { ascending: false }).limit(1000);
        const rows = (data || []).map((row: Record<string, unknown>) => [row.id, row.plan_name, row.status, row.user_email, row.total, row.created_at]);
        const csv = ['id,plan,status,email,total,created_at', ...rows.map((cols: unknown[]) => cols.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
        return NextResponse.json({ ok: true, csv, filename: 'orders.csv' });
      }
      if (desk === 'tickets') {
        const { data } = await supabaseAdmin.from('support_tickets').select('id, subject, status, user_email, assigned_to, created_at').order('created_at', { ascending: false }).limit(1000);
        const rows = (data || []).map((row: Record<string, unknown>) => [row.id, row.subject, row.status, row.user_email, row.assigned_to, row.created_at]);
        const csv = ['id,subject,status,email,assigned_to,created_at', ...rows.map((cols: unknown[]) => cols.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
        return NextResponse.json({ ok: true, csv, filename: 'tickets.csv' });
      }
      return NextResponse.json({ error: 'desk must be users, orders, or tickets' }, { status: 400 });
    }

    return NextResponse.json({ error: 'Unknown action: ' + action }, { status: 400 });

  } catch (err: any) {
    console.error('Admin API Error:', err);
    return NextResponse.json({ error: publicDbErrorMessage(err) }, { status: 500 });
  }
}
