/**
 * Domain lifecycle labels derived from registrar expiry and local fulfillment.
 * These are operational states for the NameSilo reseller desk.
 * They are not ICANN EPP status codes and not a registry grace-period engine.
 */

export type DomainLifecycle =
  | 'pending_registration'
  | 'active'
  | 'expiring_soon'
  | 'expired'
  | 'renew_failed'
  | 'transfer_pending'
  | 'unconfirmed';

export function domainLifecycle(input: {
  registrarStatus?: string | null;
  expires?: string | null;
  now?: number;
}): DomainLifecycle {
  const status = String(input.registrarStatus || '').toLowerCase();
  if (status === 'renew_failed') return 'renew_failed';
  if (status === 'transfer_pending') return 'transfer_pending';
  if (status === 'pending' || status === 'failed' || status === 'staff') return 'pending_registration';
  if (!status) return 'unconfirmed';
  if (status !== 'registered') return 'unconfirmed';

  const expires = String(input.expires || '').trim();
  if (!expires) return 'active';
  const at = Date.parse(expires);
  if (Number.isNaN(at)) return 'unconfirmed';
  const days = (at - (input.now ?? Date.now())) / 86_400_000;
  if (days < 0) return 'expired';
  if (days <= 30) return 'expiring_soon';
  return 'active';
}

export function domainLifecycleLabel(state: DomainLifecycle): string {
  switch (state) {
    case 'pending_registration':
      return 'Waiting for NameSilo or staff to register the name';
    case 'active':
      return 'Registered and inside the paid term';
    case 'expiring_soon':
      return 'Expires within 30 days';
    case 'expired':
      return 'Registry expiry has passed';
    case 'renew_failed':
      return 'Paid renewal did not complete at NameSilo';
    case 'transfer_pending':
      return 'Transfer request is waiting for staff';
    default:
      return 'Registrar state is not confirmed';
  }
}
