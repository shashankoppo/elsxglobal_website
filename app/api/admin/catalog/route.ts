export const dynamic = 'force-dynamic';

import { NextRequest } from 'next/server';
import { err, ok } from '@/lib/core/api-response';
import { createUserScopedClient } from '@/lib/supabase/server';
import { getServiceRoleClient } from '@/lib/supabase/service-role';
import {
  hasAdminPermission,
  resolveAdminRoleFromAppMetadata,
  type AdminRole,
} from '@/lib/billing/adminPrivilege';
import {
  CATALOG_EVENT_LIMIT,
  CATALOG_EVENT_SELECT,
  CATALOG_INVENTORY_LIMIT,
  CATALOG_STAFF_SELECT,
  catalogAdminDesk,
  catalogAdminDesks,
  isCatalogKind,
  isCatalogStaffAction,
  isUuid,
  mapAdminCatalogEvent,
  mapAdminCatalogRecord,
  staffCatalogBackendCopy,
  summarizeCatalogRecords,
} from '@/lib/admin/catalogDesk';

type StaffGate =
  | { ok: true; role: AdminRole; userId: string }
  | { ok: false; response: ReturnType<typeof err> };

async function requireStaff(permission: 'admin.read' | 'admin.cloud.write'): Promise<StaffGate> {
  let supabase;
  try {
    supabase = createUserScopedClient();
  } catch {
    return { ok: false, response: err('UNAVAILABLE', 'Staff catalog is unavailable.', { status: 503 }) };
  }

  const { data, error } = await supabase.auth.getUser();
  const user = !error && data?.user ? data.user : null;
  if (!user) return { ok: false, response: err('UNAUTHORIZED', 'Sign in required.', { status: 401 }) };

  const role = resolveAdminRoleFromAppMetadata(user);
  if (role === 'none' || !hasAdminPermission(role, permission)) {
    return { ok: false, response: err('FORBIDDEN', 'Staff access required.', { status: 403 }) };
  }
  return { ok: true, role, userId: user.id };
}

async function ownerEmails(userIds: string[]): Promise<Map<string, string>> {
  const emails = new Map<string, string>();
  const unique = [...new Set(userIds.filter((id) => isUuid(id)))];
  if (!unique.length) return emails;
  const admin = getServiceRoleClient();
  for (let i = 0; i < unique.length; i += 20) {
    const batch = unique.slice(i, i + 20);
    await Promise.all(
      batch.map(async (id) => {
        try {
          const { data } = await admin.auth.admin.getUserById(id);
          if (data?.user?.email) emails.set(id, data.user.email);
        } catch {
          /* owner email is optional enrichment */
        }
      }),
    );
  }
  return emails;
}

export async function GET(req: NextRequest) {
  const gate = await requireStaff('admin.read');
  if (!gate.ok) return gate.response;

  const url = new URL(req.url);
  const kind = String(url.searchParams.get('kind') || '').trim();
  const id = String(url.searchParams.get('id') || '').trim();
  const status = String(url.searchParams.get('status') || '').trim().toLowerCase();
  const owner = String(url.searchParams.get('owner') || '').trim();
  const q = String(url.searchParams.get('q') || '').trim().toLowerCase();

  if (!kind) {
    return ok({
      desks: catalogAdminDesks(),
      honesty: staffCatalogBackendCopy('Catalog'),
    });
  }
  if (!isCatalogKind(kind)) return err('BAD_REQUEST', 'Unknown catalog desk.', { status: 400 });

  const desk = catalogAdminDesk(kind);
  const honesty = staffCatalogBackendCopy(desk?.label || kind);

  let admin;
  try {
    admin = getServiceRoleClient();
  } catch {
    return err('UNAVAILABLE', 'Catalog inventory could not be loaded.', { status: 503 });
  }

  if (id) {
    if (!isUuid(id)) return err('BAD_REQUEST', 'Record id is not valid.', { status: 400 });
    const { data: row, error } = await admin
      .from('cloud_catalog_resources')
      .select(CATALOG_STAFF_SELECT)
      .eq('id', id)
      .eq('kind', kind)
      .maybeSingle();
    if (error) return err('UNAVAILABLE', 'Catalog inventory could not be loaded.', { status: 503 });
    if (!row) return err('NOT_FOUND', 'Catalog record not found.', { status: 404 });
    const emails = await ownerEmails([String((row as { user_id?: string }).user_id || '')]);
    const record = mapAdminCatalogRecord(row as Record<string, unknown>, emails.get(String((row as { user_id?: string }).user_id || '')) || '');
    const { data: events } = await admin
      .from('cloud_catalog_events')
      .select(CATALOG_EVENT_SELECT)
      .eq('resource_id', id)
      .eq('kind', kind)
      .order('created_at', { ascending: false })
      .limit(CATALOG_EVENT_LIMIT);
    return ok({
      desk,
      record,
      events: (events || []).map((event) => mapAdminCatalogEvent(event as Record<string, unknown>)),
      honesty,
      canWrite: hasAdminPermission(gate.role, 'admin.cloud.write'),
    });
  }

  let query = admin
    .from('cloud_catalog_resources')
    .select(CATALOG_STAFF_SELECT)
    .eq('kind', kind)
    .order('created_at', { ascending: false })
    .limit(CATALOG_INVENTORY_LIMIT);

  if (status && status !== 'all') query = query.eq('status', status);
  if (owner && isUuid(owner)) query = query.eq('user_id', owner);

  const { data, error } = await query;
  if (error) return err('UNAVAILABLE', 'Catalog inventory could not be loaded.', { status: 503 });

  const rows = (data || []) as Record<string, unknown>[];
  const emails = await ownerEmails(rows.map((row) => String(row.user_id || '')));
  let records = rows.map((row) =>
    mapAdminCatalogRecord(row, emails.get(String(row.user_id || '')) || ''),
  );
  if (q) {
    records = records.filter((record) =>
      [record.name, record.id, record.ownerId, record.ownerEmail, record.status, record.environment]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }

  return ok({
    desk,
    records,
    stats: summarizeCatalogRecords(records),
    honesty,
    canWrite: hasAdminPermission(gate.role, 'admin.cloud.write'),
  });
}

export async function POST(req: NextRequest) {
  const gate = await requireStaff('admin.cloud.write');
  if (!gate.ok) return gate.response;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return err('BAD_REQUEST', 'JSON body is required.', { status: 400 });

  const kind = String((body as { kind?: string }).kind || '').trim();
  const id = String((body as { id?: string }).id || '').trim();
  const action = String((body as { action?: string }).action || '').trim().toLowerCase();

  if (!isCatalogKind(kind)) return err('BAD_REQUEST', 'Unknown catalog desk.', { status: 400 });
  if (!isUuid(id)) return err('BAD_REQUEST', 'Record id is not valid.', { status: 400 });
  if (!isCatalogStaffAction(action)) {
    return err('BAD_REQUEST', 'Staff can view, disable, enable, or delete a stored catalog record.', { status: 400 });
  }

  let admin;
  try {
    admin = getServiceRoleClient();
  } catch {
    return err('UNAVAILABLE', 'The catalog action was not saved.', { status: 503 });
  }

  const { data: current, error: loadError } = await admin
    .from('cloud_catalog_resources')
    .select(CATALOG_STAFF_SELECT)
    .eq('id', id)
    .eq('kind', kind)
    .maybeSingle();
  if (loadError) return err('UNAVAILABLE', 'The catalog action was not saved.', { status: 503 });
  if (!current) return err('NOT_FOUND', 'Catalog record not found.', { status: 404 });

  const ownerId = String((current as { user_id?: string }).user_id || '');

  if (action === 'delete') {
    await admin.from('cloud_catalog_events').insert({
      user_id: ownerId || gate.userId,
      resource_id: id,
      kind,
      action: 'staff_delete',
      outcome: 'saved',
      detail: 'staff deleted catalog record',
    });
    const { error } = await admin.from('cloud_catalog_resources').delete().eq('id', id).eq('kind', kind);
    if (error) return err('UNAVAILABLE', 'The record was not deleted.', { status: 503 });
    return ok({ deleted: true, id, kind });
  }

  const nextStatus = action === 'disable' ? 'disabled' : 'recorded';
  const { data: updated, error: writeError } = await admin
    .from('cloud_catalog_resources')
    .update({
      status: nextStatus,
      actor_id: gate.userId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('kind', kind)
    .select(CATALOG_STAFF_SELECT)
    .maybeSingle();
  if (writeError || !updated) return err('UNAVAILABLE', 'The catalog action was not saved.', { status: 503 });

  await admin.from('cloud_catalog_events').insert({
    user_id: ownerId || gate.userId,
    resource_id: id,
    kind,
    action: `staff_${action}`,
    outcome: 'saved',
    detail: `staff ${action} catalog record`,
  });

  const emails = await ownerEmails([ownerId]);
  return ok({
    record: mapAdminCatalogRecord(updated as Record<string, unknown>, emails.get(ownerId) || ''),
  });
}
