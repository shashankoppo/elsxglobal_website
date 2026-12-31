/**
 * Domain list, lock, nameserver, auth-code, renew, and transfer desk helpers.
 * VaultHost is a NameSilo reseller. These labels are operational desk states,
 * not ICANN EPP status codes, and expiry is shown only when the registrar
 * or service record already stored it.
 */

import { daysUntil } from '@/lib/domains/catalog';
import type { DomainLifecycle } from '@/lib/domains/lifecycle';
import { isHostname } from '@/lib/domains/portfolio';
import type { RegistrarActionCapability, RegistrarCapabilities } from '@/lib/domains/registrarCapabilities';
import type { RegistrarProvider } from '@/lib/domains/registrarSelect';

export const DOMAIN_DESK_LEAVES = ['overview', 'records', 'domains', 'lock', 'nameservers', 'transfer', 'events', 'settings'] as const;
export type DomainDeskLeaf = (typeof DOMAIN_DESK_LEAVES)[number];

export const TRANSFER_STATUS_LABEL: Record<string, string> = {
  awaiting_payment: 'Awaiting payment',
  cancelled: 'Cancelled',
  rejected: 'Rejected',
  pending: 'In review',
  completed: 'Submitted to registrar',
  failed: 'Needs attention',
};

export type NameserverParse =
  | { ok: true; hosts: string[] }
  | { ok: false; message: string };

export function isDomainDeskLeaf(value: string): value is DomainDeskLeaf {
  return (DOMAIN_DESK_LEAVES as readonly string[]).includes(value);
}

export function registrarProviderLabel(provider?: string | null): string {
  if (provider === 'namecheap') return 'Namecheap';
  if (provider === 'resellerclub') return 'ResellerClub';
  return 'NameSilo';
}

export function recordedExpiry(registrarExpires?: string | null, renewalDate?: string | null): string | null {
  const recorded = String(registrarExpires || renewalDate || '').trim();
  return recorded || null;
}

export function formatRecordedDate(value?: string | null): string {
  if (!value) return 'Not recorded';
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? value : at.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function lockLabel(locked: boolean | null | undefined): string {
  if (locked == null) return 'Unknown';
  return locked ? 'Locked' : 'Unlocked';
}

export function privacyLabel(privacy: boolean | null | undefined): string {
  if (privacy == null) return 'Unknown';
  return privacy ? 'On' : 'Off';
}

export function parseNameserverInput(raw: string | string[]): NameserverParse {
  const hosts = (Array.isArray(raw) ? raw : String(raw || '').split(/[\s,]+/))
    .map((item) => String(item || '').trim().toLowerCase().replace(/\.$/, ''))
    .filter(Boolean);
  const unique = Array.from(new Set(hosts));
  if (unique.length < 2) return { ok: false, message: 'Enter at least two nameserver hostnames.' };
  if (unique.length > 13) return { ok: false, message: 'Use at most 13 nameservers.' };
  if (unique.some((host) => !isHostname(host))) {
    return { ok: false, message: 'Each nameserver must be a hostname such as ns1.example.net.' };
  }
  return { ok: true, hosts: unique };
}

export function capabilityOf(
  capabilities: RegistrarCapabilities | null | undefined,
  action: keyof RegistrarCapabilities,
): RegistrarActionCapability {
  return capabilities?.[action] || { supported: false, reason: 'Registrar capabilities are not loaded yet.' };
}

export function authCodeNeedsUnlock(provider: RegistrarProvider | string | null | undefined, locked: boolean | null | undefined): boolean {
  return (provider === 'namesilo' || !provider) && locked === true;
}

export function authCodeActionLabel(capabilities: RegistrarCapabilities | null | undefined): string {
  const cap = capabilityOf(capabilities, 'email-auth-code');
  if (!cap.supported) return 'Transfer code unavailable';
  return cap.reason.includes('shown once') ? 'Get transfer code' : 'Email transfer code';
}

export function canMutateRegistrar(input: {
  connected: boolean;
  registered: boolean;
  manageable?: boolean;
  frozen?: string | null;
}): boolean {
  return Boolean(input.connected && input.registered && input.manageable !== false && !input.frozen);
}

export function mutationBlockReason(input: {
  connected: boolean;
  registered: boolean;
  manageable?: boolean;
  frozen?: string | null;
  connectedMessage?: string | null;
}): string | null {
  if (input.manageable === false) return 'Only the account owner can change this domain.';
  if (input.frozen) return `Changes are paused by staff: ${input.frozen}`;
  if (!input.connected) return input.connectedMessage || 'Registrar credentials are missing. Local inventory stays visible.';
  if (!input.registered) return 'Sync the domain after the registrar confirms registration.';
  return null;
}

export function renewCheckoutReady(planId?: string | null, options?: Array<{ years: number; paise: number }> | null): boolean {
  return Boolean(planId && Array.isArray(options) && options.length > 0);
}

export function expiryHint(expires?: string | null, now = Date.now()): string | null {
  const days = daysUntil(expires, now);
  if (days == null) return null;
  if (days >= 0) return `${days} days left`;
  return `${-days} days ago`;
}

export function lifecycleNeedsAttention(state: DomainLifecycle): boolean {
  return state === 'expiring_soon' || state === 'expired' || state === 'renew_failed';
}

export function transferStatusLabel(status?: string | null): string {
  const key = String(status || '');
  return TRANSFER_STATUS_LABEL[key] || key || 'Unknown';
}

export function deskHonesty(provider?: string | null): string {
  return `VaultHost is a ${registrarProviderLabel(provider)} reseller, not an ICANN or registry operator. Expiry is shown only when the registrar or service record stored it.`;
}
