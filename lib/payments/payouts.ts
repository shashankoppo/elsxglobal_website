/**
 * Partner / reseller payout ledger helpers.
 * Auto-rail to banks is intentionally NOT implemented — UTR remains human-entered.
 */

export type PayoutRail = 'manual_utr' | 'future_bank_api';

export function payoutRailStatus(): {
  rail: PayoutRail;
  automated: false;
  message: string;
} {
  return {
    rail: 'manual_utr',
    automated: false,
    message:
      'Payouts are recorded in ledger tables. Bank auto-transfer requires a regulated rail + DPA — not enabled.',
  };
}
