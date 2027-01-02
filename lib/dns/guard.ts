import { NextResponse } from 'next/server';
import { err } from '@/lib/core/api-response';
import { apiKeyScopeAllows, type CloudRequestUser } from '@/lib/auth/cloudRequestUser';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { loadCustomerEntitlements } from '@/lib/portal/loadEntitlements';
import { checkoutForApp } from '@/lib/portal/entitlements';

type QueryClient = {
  from: (table: string) => any; /* PostgREST builder — TODO: generate types */
};

export async function blockIfDnsDeskBlocked(
  supabase: QueryClient,
  user: CloudRequestUser | null,
  method: string
): Promise<NextResponse | null> {
  if (!user?.id) return err('UNAUTHORIZED', 'Sign in to manage DNS.', { status: 401 });

  if (user.authMode === 'api_key') {
    const write = method !== 'GET' && method !== 'HEAD';
    if (!apiKeyScopeAllows(user.apiKeyScopes, 'dns', write ? 'POST' : 'GET')) {
      return err('FORBIDDEN', `API key is missing scope for dns.`, { status: 403 });
    }
  }

  if (!isStaffAdminFromAppMetadata(user)) {
    const entitled = await loadCustomerEntitlements(supabase, user.id);
    if (!entitled.has('dns')) {
      return NextResponse.json(
        {
          error: 'This module is not on your account. Purchase the matching plan before opening it.',
          checkout: checkoutForApp('dns'),
        },
        { status: 402 }
      );
    }
  }

  if (await dnsLicenseBlocks(supabase, user)) {
    return err('FORBIDDEN', 'VaultDNS license is not active', { status: 403 });
  }
  return null;
}

async function dnsLicenseBlocks(supabase: QueryClient, user: CloudRequestUser): Promise<boolean> {
  if (isStaffAdminFromAppMetadata(user)) return false;
  const { loadHolderLicense } = await import('@/lib/licensing/gate');
  const { evaluateLicense } = await import('@/lib/licensing/evaluate');
  const holderIds = [user.id];
  const seats = await supabase
    .from('iam_bindings')
    .select('entity_id, status')
    .eq('user_id', user.id)
    .eq('entity_type', 'customer')
    .limit(50);
  for (const row of Array.isArray(seats.data) ? seats.data : []) {
    const ownerId = String((row as { entity_id?: string }).entity_id || '');
    const status = String((row as { status?: string }).status || 'active').toLowerCase();
    if (ownerId && status === 'active' && !holderIds.includes(ownerId)) holderIds.push(ownerId);
  }

  let sawLicense = false;
  for (const holderId of holderIds) {
    const loaded = await loadHolderLicense({ productId: 'dns', holderType: 'user', holderId });
    if (!loaded.tableReady) return false;
    if (!loaded.license) continue;
    sawLicense = true;
    if (evaluateLicense(loaded.license).allowed === true) return false;
  }
  // dns-starter entitles the desk without issuing a license SKU.
  // A present but inactive license still blocks.
  return sawLicense;
}
