/**
 * Shared registrar selector. Kept separate from registrarDesk so live
 * Namecheap / ResellerClub adapters can read the selected provider without
 * importing the desk (and without a circular dependency).
 * VaultHost is a reseller, not an ICANN registrar.
 */

export type RegistrarProvider = 'namesilo' | 'resellerclub' | 'namecheap';

export type RegistrarReadiness = {
  enabled: boolean;
  provider: RegistrarProvider;
  configured: boolean;
  live: boolean;
  sandbox: boolean;
  message: string;
};

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
}

export function registrarProvider(settings: Record<string, unknown> | null | undefined): RegistrarProvider {
  const raw = text(settings?.domains_provider).toLowerCase();
  if (raw === 'resellerclub' || raw === 'namecheap') return raw;
  return 'namesilo';
}

export function resellerClubNameservers(settings: Record<string, unknown> | null | undefined): string[] {
  const raw = text(settings?.domains_nameservers);
  return raw
    .split(/[\s,]+/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export function registrarReadiness(settings: Record<string, unknown> | null | undefined): RegistrarReadiness {
  const row = settings || {};
  const enabled = row.domains_enabled === true || row.domains_enabled === 'true';
  const provider = registrarProvider(row);
  const sandbox = row.namesilo_sandbox === true || row.namesilo_sandbox === 'true';
  if (!enabled) {
    return {
      enabled: false,
      provider,
      configured: false,
      live: false,
      sandbox,
      message: 'Domain purchasing is disabled. Staff complete registration.',
    };
  }
  if (provider === 'namesilo') {
    const configured = Boolean(text(row.domains_api_key));
    return {
      enabled: true,
      provider,
      configured,
      live: configured,
      sandbox,
      message: configured
        ? `NameSilo ${sandbox ? 'sandbox' : 'live'} API key is saved.`
        : 'NameSilo is selected, but the API key is not saved.',
    };
  }
  if (provider === 'namecheap') {
    const configured = Boolean(text(row.namecheap_api_user) && text(row.namecheap_api_key));
    return {
      enabled: true,
      provider,
      configured,
      live: configured,
      sandbox: row.namecheap_sandbox !== false && row.namecheap_sandbox !== 'false',
      message: configured
        ? 'Namecheap credentials are saved. Automatic registration runs on Namecheap.'
        : 'Namecheap is selected, but API user or key is missing.',
    };
  }
  const resellerId = text(row.domains_reseller_id) || text(row.domains_username);
  const contactsReady = Boolean(
    text(row.domains_customer_id) &&
      text(row.domains_reg_contact_id) &&
      text(row.domains_admin_contact_id) &&
      text(row.domains_tech_contact_id) &&
      text(row.domains_billing_contact_id)
  );
  const nameserversReady = resellerClubNameservers(row).length >= 2;
  const configured = Boolean(text(row.domains_api_key) && resellerId);
  const live = configured && contactsReady && nameserversReady;
  const resellerSandbox = row.resellerclub_sandbox === true || row.resellerclub_sandbox === 'true';
  let message = 'ResellerClub is selected, but reseller id or API key is missing.';
  if (configured && !contactsReady) {
    message = 'ResellerClub is selected, but customer id or contact ids are missing.';
  } else if (configured && !nameserversReady) {
    message = 'ResellerClub is selected, but at least two nameservers are not saved.';
  } else if (live) {
    message = `ResellerClub ${resellerSandbox ? 'sandbox' : 'live'} credentials are saved. Automatic registration runs on ResellerClub.`;
  }
  return {
    enabled: true,
    provider,
    configured,
    live,
    sandbox: resellerSandbox,
    message,
  };
}
