/**
 * Client-safe reseller domain desk presentation.
 * DNS lookup and DB writes stay in domain.ts (server only).
 */

import { DOMAIN_CNAME_TARGET, DOMAIN_TXT_PREFIX } from './hosts';

export type ResellerDomainDesk = {
  customDomain: string | null;
  domainStatus: 'none' | 'pending' | 'verified';
  txtHost: string | null;
  txtValue: string | null;
  cnameTarget: string;
  note: string;
};

export function presentResellerDomain(row: {
  customDomain?: string | null;
  domainStatus?: string | null;
  domainVerifyToken?: string | null;
}): ResellerDomainDesk {
  const domain = row.customDomain ? String(row.customDomain) : null;
  const statusRaw = String(row.domainStatus || 'none');
  const domainStatus = statusRaw === 'pending' || statusRaw === 'verified' ? statusRaw : 'none';
  const token = row.domainVerifyToken ? String(row.domainVerifyToken) : null;
  return {
    customDomain: domain,
    domainStatus,
    txtHost: domain ? `${DOMAIN_TXT_PREFIX}.${domain}` : null,
    txtValue: token ? `vh-site-verify=${token}` : null,
    cnameTarget: DOMAIN_CNAME_TARGET,
    note:
      'Point a CNAME from this hostname to the platform, then verify the TXT record. Certificate issuance happens after the hostname is attached on the edge. Apex domains need ALIAS/ANAME at the DNS host. Checkout stays on VaultHost.',
  };
}
