/**
 * Reseller custom hostname attach + DNS TXT verification.
 * Server only — this module imports Node dns. Client UI uses domain-desk.ts.
 */

import crypto from 'crypto';
import { promises as dns } from 'dns';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '@/lib/modules/errors';
import { DOMAIN_TXT_PREFIX, assertCustomDomain } from './hosts';
import { presentResellerDomain, type ResellerDomainDesk } from './domain-desk';

export type { ResellerDomainDesk };
export { presentResellerDomain };

export async function attachResellerDomain(
  admin: SupabaseClient,
  opts: { resellerId: string; domain: string; customDomainAllowed: boolean }
): Promise<ResellerDomainDesk> {
  if (!opts.customDomainAllowed) {
    throw new DomainError('forbidden', 'Custom domains require a Pro or Business panel license', 403);
  }
  let host: string;
  try {
    host = assertCustomDomain(opts.domain);
  } catch (e) {
    throw new DomainError('validation', e instanceof Error ? e.message : 'Invalid hostname', 400);
  }
  const { data: taken } = await admin
    .from('resellers')
    .select('id')
    .eq('custom_domain', host)
    .neq('id', opts.resellerId)
    .maybeSingle();
  if (taken) throw new DomainError('validation', 'That hostname is already attached to another office', 409);

  const token = crypto.randomBytes(16).toString('hex');
  const { error } = await admin
    .from('resellers')
    .update({
      custom_domain: host,
      domain_status: 'pending',
      domain_verify_token: token,
    })
    .eq('id', opts.resellerId);
  if (error) throw new DomainError('unavailable', 'Hostname could not be saved', 503);

  await admin
    .from('module_licenses')
    .update({ white_label_domain: host })
    .eq('product_id', 'reseller_panel')
    .eq('holder_type', 'reseller')
    .eq('holder_id', opts.resellerId);

  return presentResellerDomain({
    customDomain: host,
    domainStatus: 'pending',
    domainVerifyToken: token,
  });
}

export async function verifyResellerDomain(
  admin: SupabaseClient,
  opts: { resellerId: string }
): Promise<ResellerDomainDesk> {
  const { data, error } = await admin
    .from('resellers')
    .select('custom_domain, domain_status, domain_verify_token')
    .eq('id', opts.resellerId)
    .maybeSingle();
  if (error || !data?.custom_domain || !data.domain_verify_token) {
    throw new DomainError('validation', 'Attach a hostname before verifying DNS', 400);
  }
  const host = String(data.custom_domain);
  const expected = `vh-site-verify=${data.domain_verify_token}`;
  let records: string[][] = [];
  try {
    records = await dns.resolveTxt(`${DOMAIN_TXT_PREFIX}.${host}`);
  } catch {
    throw new DomainError('validation', 'TXT record was not found yet. Wait for DNS, then retry.', 400);
  }
  const flat = records.map((parts) => parts.join(''));
  if (!flat.some((value) => value.trim() === expected)) {
    throw new DomainError('validation', 'TXT record does not match the verification token', 400);
  }
  const { error: updateError } = await admin
    .from('resellers')
    .update({ domain_status: 'verified' })
    .eq('id', opts.resellerId);
  if (updateError) throw new DomainError('unavailable', 'Hostname could not be marked verified', 503);
  return presentResellerDomain({
    customDomain: host,
    domainStatus: 'verified',
    domainVerifyToken: String(data.domain_verify_token),
  });
}

export async function clearResellerDomain(
  admin: SupabaseClient,
  opts: { resellerId: string }
): Promise<ResellerDomainDesk> {
  const { error } = await admin
    .from('resellers')
    .update({
      custom_domain: null,
      domain_status: 'none',
      domain_verify_token: null,
    })
    .eq('id', opts.resellerId);
  if (error) throw new DomainError('unavailable', 'Hostname could not be removed', 503);
  await admin
    .from('module_licenses')
    .update({ white_label_domain: null })
    .eq('product_id', 'reseller_panel')
    .eq('holder_type', 'reseller')
    .eq('holder_id', opts.resellerId);
  return presentResellerDomain({
    customDomain: null,
    domainStatus: 'none',
    domainVerifyToken: null,
  });
}
