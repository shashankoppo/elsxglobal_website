/** Client-safe description of the public domain API. */

export type DomainApiEndpoint = { method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; path: string; scope: 'read' | 'write' | 'transfer'; summary: string; body?: Record<string, unknown> };

export const DOMAIN_API_BASE = '/api/v1/domains';

export const DOMAIN_API_ENDPOINTS: DomainApiEndpoint[] = [
  { method: 'GET', path: '', scope: 'read', summary: 'List domains. Filter with q, status, tag; page with limit and offset.' },
  { method: 'GET', path: 'pricing', scope: 'read', summary: 'Your domain price list in paise.' },
  { method: 'GET', path: 'quote', scope: 'read', summary: 'Quote a purchase: ?domain=example.com&kind=register&years=1' },
  { method: 'GET', path: 'availability', scope: 'read', summary: 'Check availability: ?domains=a.com,b.in' },
  { method: 'GET', path: 'analytics', scope: 'read', summary: 'Portfolio analytics and recommended actions.' },
  { method: 'GET', path: 'activity', scope: 'read', summary: 'Recent domain operations.' },
  { method: 'GET', path: 'transfers', scope: 'read', summary: 'List transfer requests.' },
  { method: 'POST', path: 'transfers', scope: 'transfer', summary: 'Request a transfer in.', body: { domain: 'example.com', auth_code: 'CODE' } },
  { method: 'DELETE', path: 'transfers/{transferId}', scope: 'transfer', summary: 'Cancel an unpaid transfer request.' },
  { method: 'GET', path: 'watchlist', scope: 'read', summary: 'List watched domains.' },
  { method: 'POST', path: 'watchlist', scope: 'write', summary: 'Watch a domain.', body: { domain: 'example.com' } },
  { method: 'DELETE', path: 'watchlist/{domain}', scope: 'write', summary: 'Stop watching a domain.' },
  { method: 'GET', path: 'preferences', scope: 'read', summary: 'Read defaults for new domains.' },
  { method: 'PUT', path: 'preferences', scope: 'write', summary: 'Update defaults for new domains.', body: { privacy: true, lockOnRegister: true } },
  { method: 'GET', path: 'templates', scope: 'read', summary: 'List DNS and nameserver templates.' },
  { method: 'POST', path: 'templates', scope: 'write', summary: 'Create or replace a template.', body: { kind: 'nameservers', name: 'Primary', nameservers: ['ns1.example.net', 'ns2.example.net'] } },
  { method: 'DELETE', path: 'templates/{templateId}', scope: 'write', summary: 'Delete a template.' },
  { method: 'POST', path: 'bulk', scope: 'write', summary: 'Apply one action to up to 20 domains.', body: { operation: 'lock', domains: ['example.com'] } },
  { method: 'GET', path: '{domain}', scope: 'read', summary: 'Get one domain by name or id.' },
  { method: 'PATCH', path: '{domain}', scope: 'write', summary: 'Update lock, privacy, nameservers, renewal billing, tags, or note.', body: { locked: true, auto_renew: true, tags: ['production'] } },
  { method: 'POST', path: '{domain}/sync', scope: 'write', summary: 'Refresh from the registrar.' },
  { method: 'GET', path: '{domain}/health', scope: 'read', summary: 'Run a live DNS health check.' },
  { method: 'GET', path: '{domain}/renewal', scope: 'read', summary: 'Renewal quote and checkout link: ?years=1' },
  { method: 'POST', path: '{domain}/auth-code', scope: 'transfer', summary: 'Email the transfer code to the administrative contact.' },
  { method: 'GET', path: '{domain}/dns', scope: 'read', summary: 'List DNS records. Add ?format=zone for a zone file.' },
  { method: 'POST', path: '{domain}/dns', scope: 'write', summary: 'Add a DNS record.', body: { type: 'A', host: '@', value: '203.0.113.10', ttl: 3600 } },
  { method: 'PUT', path: '{domain}/dns/{recordId}', scope: 'write', summary: 'Update a DNS record.', body: { type: 'A', host: '@', value: '203.0.113.11', ttl: 3600 } },
  { method: 'DELETE', path: '{domain}/dns/{recordId}', scope: 'write', summary: 'Delete a DNS record.' },
  { method: 'POST', path: '{domain}/dns/import', scope: 'write', summary: 'Import records or a zone file.', body: { records: [{ type: 'TXT', host: '@', value: 'v=spf1 -all' }] } },
  { method: 'POST', path: '{domain}/templates/{templateId}', scope: 'write', summary: 'Apply a template to this domain.' },
  { method: 'GET', path: '{domain}/dnssec', scope: 'read', summary: 'List DNSSEC DS records.' },
  { method: 'POST', path: '{domain}/dnssec', scope: 'write', summary: 'Add a DS record.', body: { keyTag: 12345, algorithm: 13, digestType: 2, digest: 'HEX' } },
  { method: 'DELETE', path: '{domain}/dnssec', scope: 'write', summary: 'Remove a DS record.' },
  { method: 'GET', path: '{domain}/hosts', scope: 'read', summary: 'List child nameservers.' },
  { method: 'POST', path: '{domain}/hosts', scope: 'write', summary: 'Add a child nameserver.', body: { host: 'ns1', ips: ['203.0.113.53'] } },
  { method: 'PUT', path: '{domain}/hosts/{host}', scope: 'write', summary: 'Update a child nameserver.', body: { host: 'ns1', ips: ['203.0.113.54'] } },
  { method: 'DELETE', path: '{domain}/hosts/{host}', scope: 'write', summary: 'Remove a child nameserver.' },
  { method: 'PUT', path: '{domain}/forwarding', scope: 'write', summary: 'Set URL forwarding.', body: { url: 'https://example.org', method: '301' } },
  { method: 'DELETE', path: '{domain}/forwarding/{subdomain}', scope: 'write', summary: 'Remove subdomain forwarding.' },
  { method: 'GET', path: '{domain}/email-forwards', scope: 'read', summary: 'List email forwards.' },
  { method: 'PUT', path: '{domain}/email-forwards/{mailbox}', scope: 'write', summary: 'Create or update an email forward.', body: { forwardsTo: ['you@example.org'] } },
  { method: 'DELETE', path: '{domain}/email-forwards/{mailbox}', scope: 'write', summary: 'Remove an email forward.' },
  { method: 'GET', path: '{domain}/transfer-status', scope: 'read', summary: 'Registrar status of an in-progress transfer.' },
];

export function matchDomainEndpoint(method: string, segments: string[]): DomainApiEndpoint | undefined {
  const candidates = DOMAIN_API_ENDPOINTS.filter((e) => e.method === method);
  const score = (e: DomainApiEndpoint) => {
    const parts = e.path ? e.path.split('/') : [];
    if (parts.length !== segments.length) return -1;
    let s = 0;
    for (let i = 0; i < parts.length; i += 1) {
      if (parts[i].startsWith('{')) continue;
      if (parts[i] !== segments[i]) return -1;
      s += 1;
    }
    return s;
  };
  return candidates.map((e) => [e, score(e)] as const).filter(([, s]) => s >= 0).sort((a, b) => b[1] - a[1])[0]?.[0];
}
