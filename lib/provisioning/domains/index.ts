import { createClient } from '@/lib/supabase/resilientClient';
import { registrarProvider, registrarReadiness } from '@/lib/domains/registrarDesk';

export interface DomainRegistrarAdapter {
  id: string;
  name: string;
  registerDomain(domain: string, contactData: Record<string, any>): Promise<{ success: boolean; data?: any; error?: string }>;
  renewDomain(domain: string, years: number): Promise<{ success: boolean; data?: any; error?: string }>;
}

export class NameSiloAdapter implements DomainRegistrarAdapter {
  id = 'namesilo';
  name = 'NameSilo';
  private config: Record<string, any>;

  constructor(config: Record<string, any>) {
    this.config = config;
  }

  async registerDomain(domain: string, _contactData: Record<string, any>) {
    const { nameSiloFromSettings } = await import('@/lib/domains/namesilo');
    const client = nameSiloFromSettings(this.config);
    const result = await client.registerDomain(domain, 1);
    if (!result.ok) return { success: false, error: result.detail || 'Registration failed' };
    return { success: true, data: { status: 'active', domain, code: result.code } };
  }

  async renewDomain(domain: string, years: number) {
    const { nameSiloFromSettings } = await import('@/lib/domains/namesilo');
    const client = nameSiloFromSettings(this.config);
    const result = await client.renewDomain(domain, years);
    if (!result.ok) return { success: false, error: result.detail || 'Renewal failed' };
    return { success: true, data: { domain, years } };
  }
}

export class SelectedRegistrarAdapter implements DomainRegistrarAdapter {
  id: string;
  name: string;
  private config: Record<string, any>;

  constructor(config: Record<string, any>) {
    this.config = config;
    this.id = registrarProvider(config);
    this.name = this.id === 'namecheap' ? 'Namecheap' : this.id === 'resellerclub' ? 'ResellerClub' : 'NameSilo';
  }

  async registerDomain(domain: string, _contactData: Record<string, any>) {
    const { registerSelectedDomain } = await import('@/lib/domains/registrarLive');
    const result = await registerSelectedDomain(this.config, domain, 1);
    if (!result.ok) return { success: false, error: result.message || 'Registration failed' };
    return { success: true, data: { status: 'active', domain } };
  }

  async renewDomain(domain: string, years: number) {
    const { renewSelectedDomain } = await import('@/lib/domains/registrarLive');
    const result = await renewSelectedDomain(this.config, domain, years);
    if (!result.ok) return { success: false, error: result.message || 'Renewal failed' };
    return { success: true, data: { domain, years } };
  }
}

export async function provisionDomain(orderId: string, domainName: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error('Server configuration error');
  }

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

  const { data: settings } = await supabaseAdmin
    .from('provisioning_settings')
    .select('*')
    .eq('id', 1)
    .single();

  const config = settings || {};
  const ready = registrarReadiness(config);
  if (!ready.enabled) {
    console.log(`Domain provisioning is disabled. Skipping registration for ${domainName}.`);
    return;
  }
  if (!ready.live) {
    throw new Error(ready.message);
  }

  const adapter: DomainRegistrarAdapter =
    ready.provider === 'namesilo' ? new NameSiloAdapter(config) : new SelectedRegistrarAdapter(config);

  const result = await adapter.registerDomain(domainName, {});

  if (result.success) {
    console.log(`Domain ${domainName} registered via ${adapter.name}.`);
  } else {
    console.error(`Domain registration failed for ${domainName}: ${result.error}`);
    throw new Error(result.error || `${adapter.name} registration did not complete`);
  }
}
