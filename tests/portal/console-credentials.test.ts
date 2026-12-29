import { describe, expect, it } from 'vitest';
import { consoleCredentialUpdates, resolveConsoleAccess, resolveServerAccess } from '@/lib/console/accessFields';
import { mapRevealedCredentials, staffSafeServiceRow, staffServicesPayloadLeaksSecret } from '@/lib/admin/servicesDesk';
import { assembleCustomerServiceConsole, customerSafeServiceRow, customerServicesPayloadLeaksSecret } from '@/lib/portal/customerServices';

const OWNER = '22222222-2222-4222-8222-222222222222';
const row = {
  id: '33333333-3333-4333-8333-333333333333',
  user_id: OWNER,
  plan_name: 'VPS Standard',
  hostname: 'vps.example',
  status: 'active',
  setup_status: 'ready',
  username: 'root',
  password: 'server-secret',
  console_username: 'gateway-user',
  console_password: 'gateway-secret',
  web_console_url: 'https://console.example/guacamole',
};

describe('separate console credentials', () => {
  it('keeps the server and console logins apart', () => {
    const payload = assembleCustomerServiceConsole(row, OWNER);
    expect(payload.login).toBe('root');
    expect(payload.password).toBe('server-secret');
    expect(payload.consoleLogin).toBe('gateway-user');
    expect(payload.consolePassword).toBe('gateway-secret');
  });

  it('withholds console credentials from other users and before delivery', () => {
    expect(assembleCustomerServiceConsole(row, 'other').consolePassword).toBeNull();
    const pending = assembleCustomerServiceConsole({ ...row, setup_status: 'awaiting_credentials' }, OWNER);
    expect(pending.consoleLogin).toBeNull();
    expect(pending.consolePassword).toBeNull();
  });

  it('never reuses the server login as the console login', () => {
    expect(resolveConsoleAccess({ username: 'root', password: 'x' })).toEqual({ login: '', password: '' });
    expect(resolveServerAccess({ ...row, manual_setup_notes: 'console login: gateway-user' }).login).toBe('root');
  });

  it('strips console credentials from list payloads', () => {
    expect(staffServicesPayloadLeaksSecret(staffSafeServiceRow(row))).toBe(false);
    expect(customerServicesPayloadLeaksSecret(customerSafeServiceRow(row))).toBe(false);
    expect(mapRevealedCredentials(row).console_password).toBe('gateway-secret');
  });

  it('only writes fields that were sent', () => {
    expect(consoleCredentialUpdates({})).toEqual({});
    expect(consoleCredentialUpdates({ console_username: ' gw ', console_password: '' })).toEqual({
      console_username: 'gw',
      console_password: null,
    });
  });
});
