/**
 * Honest registrar action matrix. VaultHost is a reseller, not an ICANN registrar.
 * A button is enabled only when lib/domains can call that provider API.
 */

import type { RegistrarProvider } from '@/lib/domains/registrarSelect';

export type RegistrarActionId = 'sync' | 'lock' | 'privacy' | 'nameservers' | 'dns' | 'email-auth-code';

export type RegistrarActionCapability = {
  supported: boolean;
  reason: string;
};

export type RegistrarCapabilities = Record<RegistrarActionId, RegistrarActionCapability>;

const NAMESILO: RegistrarCapabilities = {
  sync: { supported: true, reason: 'NameSilo domain info is the live sync path.' },
  lock: { supported: true, reason: 'NameSilo registrar lock and unlock.' },
  privacy: { supported: true, reason: 'NameSilo WHOIS privacy.' },
  nameservers: { supported: true, reason: 'NameSilo nameserver updates.' },
  dns: { supported: true, reason: 'NameSilo DNS record list and edits while the domain uses NameSilo nameservers.' },
  'email-auth-code': { supported: true, reason: 'NameSilo emails the transfer code to the administrative contact. The code is not shown here.' },
};

const NAMECHEAP: RegistrarCapabilities = {
  sync: { supported: true, reason: 'Namecheap domain info sync.' },
  lock: { supported: true, reason: 'Namecheap registrar lock via domains.setRegistrarLock.' },
  privacy: { supported: true, reason: 'Namecheap WhoisGuard enable and disable.' },
  nameservers: { supported: true, reason: 'Namecheap custom nameservers.' },
  dns: { supported: true, reason: 'Namecheap DNS getHosts and setHosts. Records apply only while Namecheap DNS is in use.' },
  'email-auth-code': {
    supported: false,
    reason: 'Namecheap XML API has no command that returns or emails a transfer code. namecheap.domains.transfer.create only accepts an EPP code for inbound transfers. Contact staff for the code.',
  },
};

const RESELLERCLUB: RegistrarCapabilities = {
  sync: { supported: true, reason: 'ResellerClub domain details sync.' },
  lock: { supported: true, reason: 'ResellerClub theft protection lock and unlock.' },
  privacy: { supported: true, reason: 'ResellerClub privacy protection.' },
  nameservers: { supported: true, reason: 'ResellerClub nameserver updates.' },
  dns: { supported: true, reason: 'ResellerClub DNS zone records.' },
  'email-auth-code': {
    supported: true,
    reason: 'ResellerClub returns the domain secret on details. The code is shown once to the domain owner.',
  },
};

export function registrarCapabilities(provider: RegistrarProvider): RegistrarCapabilities {
  if (provider === 'namecheap') return NAMECHEAP;
  if (provider === 'resellerclub') return RESELLERCLUB;
  return NAMESILO;
}

export function registrarActionReason(provider: RegistrarProvider, action: RegistrarActionId): string {
  return registrarCapabilities(provider)[action].reason;
}

export function registrarActionSupported(provider: RegistrarProvider, action: RegistrarActionId): boolean {
  return registrarCapabilities(provider)[action].supported;
}
