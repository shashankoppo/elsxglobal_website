import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { registrarProvider, registrarReadiness } from '@/lib/domains/registrarSelect';
import { mailProviderChoice } from '@/lib/mail/transport';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('registrar provider selection', () => {
  it('keeps live adapters off the desk module so the import graph stays acyclic', () => {
    const live = read('lib/domains/registrarLive.ts');
    expect(live).toMatch(/from '@\/lib\/domains\/registrarSelect'/);
    expect(live).not.toMatch(/from '@\/lib\/domains\/registrarDesk'/);
  });

  it('does not treat incomplete ResellerClub settings as live', () => {
    expect(registrarProvider({ domains_provider: 'resellerclub' })).toBe('resellerclub');
    expect(registrarReadiness({
      domains_enabled: true,
      domains_provider: 'resellerclub',
      domains_api_key: 'k',
      domains_username: '12',
    }).configured).toBe(true);
    expect(registrarReadiness({
      domains_enabled: true,
      domains_provider: 'resellerclub',
      domains_api_key: 'k',
      domains_username: '12',
    }).live).toBe(false);
  });

  it('routes search and availability through the selected registrar', () => {
    expect(read('app/api/domains/search/route.ts')).toMatch(/checkRegistrarAvailability/);
    expect(read('app/api/domains/search/route.ts')).toMatch(/source = 'registrar'/);
    expect(read('app/api/domains/search/route.ts')).toMatch(/if \(source === 'registry'\)/);
    expect(read('app/api/domains/availability/route.ts')).toMatch(/checkRegistrarAvailability/);
    expect(read('lib/domains/registrarLive.ts')).toMatch(/domains\/register\.json/);
    expect(read('lib/domains/registrarLive.ts')).not.toMatch(/customer-id': text\(settings.domains_customer_id\) \|\| '0'/);
  });
});

describe('mail provider choice', () => {
  it('accepts smtp, resend, and auto only', () => {
    expect(mailProviderChoice('smtp')).toBe('smtp');
    expect(mailProviderChoice('resend')).toBe('resend');
    expect(mailProviderChoice('postal')).toBe('postal');
    expect(mailProviderChoice('auto')).toBe('auto');
    expect(mailProviderChoice('other')).toBe('auto');
  });
});
