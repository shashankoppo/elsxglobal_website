import type { SupabaseClient } from '@supabase/supabase-js';
import { asRecord } from '@/lib/catalog/names';
import { listCatalogResources } from '@/lib/catalog/runtime';
import { parseCustomerHostname, parseOrigin } from './names';
import { probeCustomHostname, type HostnameProbe } from './probe';

export type HostnameRow = {
  id: string;
  user_id: string;
  hostname: string;
  origin: string | null;
  environment: string | null;
  status: string;
  dns_status: string;
  dns_detail: string | null;
  cname_records: string[] | null;
  addresses: string[] | null;
  cert_status: string;
  cert_detail: string | null;
  cert_subject: string | null;
  cert_issuer: string | null;
  cert_not_after: string | null;
  cert_fingerprint: string | null;
  last_checked_at: string | null;
  created_at: string;
  updated_at: string;
};

export type HostnameEvent = {
  id: string;
  action: string;
  outcome: string;
  detail: string | null;
  created_at: string;
};

const SELECT =
  'id, user_id, hostname, origin, environment, status, dns_status, dns_detail, cname_records, addresses, cert_status, cert_detail, cert_subject, cert_issuer, cert_not_after, cert_fingerprint, last_checked_at, created_at, updated_at';

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map((item) => String(item)) : [];
}

export function presentHostname(row: HostnameRow) {
  return {
    id: row.id,
    name: row.hostname,
    hostname: row.hostname,
    origin: row.origin || '',
    environment: row.environment,
    status: row.status,
    dnsStatus: row.dns_status,
    dnsDetail: row.dns_detail || '',
    cnameRecords: asStringArray(row.cname_records),
    addresses: asStringArray(row.addresses),
    certificate: row.cert_status,
    certDetail: row.cert_detail || '',
    certSubject: row.cert_subject || '',
    certIssuer: row.cert_issuer || '',
    certNotAfter: row.cert_not_after,
    certFingerprint: row.cert_fingerprint || '',
    lastCheckedAt: row.last_checked_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    metadata: {
      hostname: row.hostname,
      origin: row.origin || '',
      certificate: row.cert_status,
      environment: row.environment || '',
      dnsStatus: row.dns_status,
    },
  };
}

async function writeEvent(
  supabase: SupabaseClient,
  userId: string,
  hostnameId: string | null,
  action: string,
  outcome: string,
  detail: string,
) {
  await supabase.from('custom_hostname_events').insert({
    user_id: userId,
    hostname_id: hostnameId,
    action,
    outcome,
    detail: detail.slice(0, 400),
  });
}

function probePatch(probe: HostnameProbe, disabled: boolean) {
  return {
    status: disabled ? 'disabled' : probe.status,
    dns_status: probe.dnsStatus,
    dns_detail: probe.dnsDetail,
    cname_records: probe.cnameRecords,
    addresses: probe.addresses,
    cert_status: probe.certStatus,
    cert_detail: probe.certDetail,
    cert_subject: probe.certSubject || null,
    cert_issuer: probe.certIssuer || null,
    cert_not_after: probe.certNotAfter,
    cert_fingerprint: probe.certFingerprint || null,
    last_checked_at: probe.checkedAt,
    updated_at: new Date().toISOString(),
  };
}

async function importCatalogRows(supabase: SupabaseClient, userId: string) {
  const listed = await listCatalogResources(supabase, userId, 'custom-hostnames');
  if (listed.error || !listed.data?.length) return;
  for (const raw of listed.data as Array<{ name?: string; environment?: string | null; metadata?: unknown; status?: string }>) {
    const metadata = asRecord(raw.metadata);
    const hostname = parseCustomerHostname(metadata.hostname || raw.name);
    if (!hostname) continue;
    const origin = parseOrigin(metadata.origin);
    await supabase.from('custom_hostnames').insert({
      user_id: userId,
      hostname,
      origin: origin || null,
      environment: String(raw.environment || metadata.environment || '') || null,
      status: raw.status === 'disabled' ? 'disabled' : 'pending',
      dns_status: 'pending',
      cert_status: 'pending',
      cert_detail: 'Imported from the catalog record. Run a DNS and TLS check to observe live status.',
    });
  }
}

export async function listHostnames(supabase: SupabaseClient, userId: string) {
  let { data, error } = await supabase.from('custom_hostnames').select(SELECT).eq('user_id', userId).order('updated_at', { ascending: false }).limit(100);
  if (error) return { error: 'Custom hostname storage is not available.', status: 503 as const };
  if (!data?.length) {
    await importCatalogRows(supabase, userId);
    const again = await supabase.from('custom_hostnames').select(SELECT).eq('user_id', userId).order('updated_at', { ascending: false }).limit(100);
    if (again.error) return { error: 'Custom hostname storage is not available.', status: 503 as const };
    data = again.data;
  }
  const events = await supabase
    .from('custom_hostname_events')
    .select('id, action, outcome, detail, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);
  return {
    resources: ((data || []) as HostnameRow[]).map(presentHostname),
    events: (events.data || []) as HostnameEvent[],
  };
}

export async function createHostname(
  supabase: SupabaseClient,
  userId: string,
  input: { hostname: unknown; origin?: unknown; environment?: unknown },
) {
  const hostname = parseCustomerHostname(input.hostname);
  if (!hostname) return { error: 'Enter a public hostname such as app.example.com.', status: 400 as const };
  const origin = parseOrigin(input.origin);
  if (origin === null) return { error: 'Origin must be a hostname when provided.', status: 400 as const };
  const environment = String(input.environment || 'production').trim().slice(0, 40) || 'production';
  const { data, error } = await supabase
    .from('custom_hostnames')
    .insert({
      user_id: userId,
      hostname,
      origin: origin || null,
      environment,
      status: 'pending',
      dns_status: 'pending',
      cert_status: 'pending',
      cert_detail: 'Saved. Point DNS at this deployment, then check TLS.',
    })
    .select(SELECT)
    .maybeSingle();
  if (error) {
    if (error.code === '23505') return { error: 'That hostname is already stored.', status: 409 as const };
    return { error: 'The hostname could not be saved.', status: 503 as const };
  }
  if (!data) return { error: 'The hostname could not be saved.', status: 503 as const };
  const probe = await probeCustomHostname(hostname);
  const { data: updated, error: updateError } = await supabase
    .from('custom_hostnames')
    .update(probePatch(probe, false))
    .eq('id', data.id)
    .eq('user_id', userId)
    .select(SELECT)
    .maybeSingle();
  const row = (updated || data) as HostnameRow;
  await writeEvent(
    supabase,
    userId,
    row.id,
    'create',
    updateError ? 'saved' : probe.certStatus === 'present' ? 'present' : probe.status,
    `${hostname}: ${probe.dnsDetail} ${probe.certDetail}`.trim(),
  );
  return { resource: presentHostname(row), probe };
}

export async function checkHostname(supabase: SupabaseClient, userId: string, id: string) {
  const { data, error } = await supabase.from('custom_hostnames').select(SELECT).eq('id', id).eq('user_id', userId).maybeSingle();
  if (error) return { error: 'Custom hostname storage is not available.', status: 503 as const };
  if (!data) return { error: 'That hostname is not on this account.', status: 404 as const };
  const row = data as HostnameRow;
  const probe = await probeCustomHostname(row.hostname);
  const { data: updated, error: updateError } = await supabase
    .from('custom_hostnames')
    .update(probePatch(probe, row.status === 'disabled'))
    .eq('id', id)
    .eq('user_id', userId)
    .select(SELECT)
    .maybeSingle();
  if (updateError || !updated) return { error: 'The hostname check could not be saved.', status: 503 as const };
  await writeEvent(supabase, userId, id, 'check', probe.certStatus === 'present' ? 'present' : probe.certStatus, `${row.hostname}: ${probe.dnsDetail} ${probe.certDetail}`.trim());
  return { resource: presentHostname(updated as HostnameRow), probe };
}

export async function updateHostname(
  supabase: SupabaseClient,
  userId: string,
  id: string,
  input: { origin?: unknown; environment?: unknown; status?: 'disabled' | 'pending' },
) {
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.origin !== undefined) {
    const origin = parseOrigin(input.origin);
    if (origin === null) return { error: 'Origin must be a hostname when provided.', status: 400 as const };
    patch.origin = origin || null;
  }
  if (input.environment !== undefined) {
    patch.environment = String(input.environment || '').trim().slice(0, 40) || null;
  }
  if (input.status === 'disabled' || input.status === 'pending') {
    patch.status = input.status;
  }
  const { data, error } = await supabase.from('custom_hostnames').update(patch).eq('id', id).eq('user_id', userId).select(SELECT).maybeSingle();
  if (error) return { error: 'The hostname could not be updated.', status: 503 as const };
  if (!data) return { error: 'That hostname is not on this account.', status: 404 as const };
  await writeEvent(supabase, userId, id, input.status === 'disabled' ? 'disable' : input.status === 'pending' ? 'enable' : 'settings', 'saved', (data as HostnameRow).hostname);
  if (input.status === 'pending') {
    return checkHostname(supabase, userId, id);
  }
  return { resource: presentHostname(data as HostnameRow) };
}

export async function deleteHostname(supabase: SupabaseClient, userId: string, id: string) {
  const { data, error } = await supabase.from('custom_hostnames').delete().eq('id', id).eq('user_id', userId).select('id, hostname').maybeSingle();
  if (error) return { error: 'The hostname could not be deleted.', status: 503 as const };
  if (!data) return { error: 'That hostname is not on this account.', status: 404 as const };
  await writeEvent(supabase, userId, null, 'delete', 'saved', String((data as { hostname?: string }).hostname || id));
  return { deleted: true };
}
