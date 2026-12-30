import { describe, expect, it } from 'vitest';
import {
  billingCycleLabel,
  credentialState,
  credentialStateLabel,
  isUuid,
  liveHypervisorAdapter,
  serviceCapabilities,
  serviceConsoleBound,
  staffManagedService,
} from '@/lib/portal/serviceDetail';
import { resolveServiceConsole } from '@/lib/console/guacamole';

describe('portal service detail honesty', () => {
  it('treats manual fulfillment as staff-managed with no live power', () => {
    const service = {
      provisioning_mode: 'manual',
      adapter: 'manual',
      status: 'active',
      setup_status: 'awaiting_credentials',
    };
    expect(staffManagedService(service)).toBe(true);
    expect(liveHypervisorAdapter(service)).toBeNull();
    expect(serviceCapabilities(service).powerLive).toBe(false);
    expect(serviceCapabilities(service).metricsPossible).toBe(false);
    expect(credentialState(service)).toBe('awaiting_credentials');
    expect(credentialStateLabel('awaiting_credentials')).toMatch(/staff/i);
  });

  it('marks credentials delivered only when staff saved access fields', () => {
    expect(
      credentialState({
        status: 'active',
        setup_status: 'ready',
        password: 'saved-secret',
        hostname: 'node.example',
      })
    ).toBe('delivered');
    expect(
      credentialState({
        status: 'active',
        setup_status: 'ready',
        hostname: 'node.example',
      })
    ).toBe('incomplete');
  });

  it('does not wait for SSH credentials on desk products', () => {
    expect(
      credentialState({
        plan_id: 'storage-starter',
        plan_name: 'Storage Starter',
        status: 'pending_provisioning',
        setup_status: 'awaiting_credentials',
      })
    ).toBe('not_applicable');
    expect(
      credentialState({
        plan_id: 'tunnel-starter',
        status: 'active',
        setup_status: 'ready',
      })
    ).toBe('not_applicable');
  });

  it('does not invent a console URL when none is saved on the service', () => {
    expect(serviceConsoleBound({ hostname: 'node.example' })).toBe(false);
    const launch = resolveServiceConsole({ web_console_url: null, access_endpoints: null, specs_json: null });
    expect(launch.url).toBeNull();
    expect(launch.mode).toBe('none');
  });

  it('launches a staff-saved console URL even when it is the Guacamole homepage', () => {
    expect(serviceConsoleBound({ web_console_url: 'https://lab.elsxglobal.com/guacamole' })).toBe(true);
    const generic = resolveServiceConsole({
      web_console_url: 'https://lab.elsxglobal.com/guacamole',
      access_endpoints: null,
      specs_json: null,
    });
    expect(generic.url).toBe('https://lab.elsxglobal.com/guacamole');
    expect(generic.mode).toBe('link');
  });

  it('binds console only when the service has a URL or connection id', () => {
    expect(
      serviceConsoleBound({
        web_console_url: 'https://console.example/guacamole/#/client/abc',
      })
    ).toBe(true);
    expect(
      serviceConsoleBound({
        specs_json: { guacamole_connection_id: '42' },
      })
    ).toBe(true);
  });

  it('enables live power only for a named hypervisor adapter', () => {
    const live = {
      provisioning_mode: 'auto',
      adapter: 'proxmox',
      status: 'active',
    };
    expect(serviceCapabilities(live).powerLive).toBe(true);
    expect(liveHypervisorAdapter(live)).toBe('proxmox');
  });

  it('accepts UUID ids and formats billing cycles', () => {
    expect(isUuid('11111111-1111-4111-8111-111111111111')).toBe(true);
    expect(isUuid('not-an-id')).toBe(false);
    expect(billingCycleLabel('annual')).toBe('Annual');
    expect(billingCycleLabel('')).toBe('Not recorded');
  });
});
