/**
 * Public apply responses stay generic. Do not echo schema, host, or validator internals.
 */

export const PUBLIC_APPLY_INVALID =
  'Application could not be accepted. Check the program, company, email, and tax identity.';

export const PUBLIC_APPLY_UNAVAILABLE = 'Partner applications are temporarily unavailable.';

export const PUBLIC_APPLY_RECEIVED =
  'Application received. Staff will review the pending row. An approved application does not by itself open the reseller office.';

export function publicApplyClientError(status: number): string {
  if (status === 503) return PUBLIC_APPLY_UNAVAILABLE;
  return PUBLIC_APPLY_INVALID;
}
