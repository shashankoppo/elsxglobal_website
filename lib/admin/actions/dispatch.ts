/**
 * W1.4 — sliced admin action registry (reporting / read-only first batch).
 * Auth MUST run in the route before calling dispatchSlicedAdminAction.
 */
import type { AdminActionContext, AdminActionHandler } from '@/lib/admin/actions/types';
import {
  getTickets,
  listSupportMacros,
  getLeads,
  listSalesQuotes,
  marketplaceListListings,
  ossListIntegrations,
  listDealRooms,
  listReferralRewards,
  getActivityLog,
  getEmailLog,
} from '@/lib/admin/actions/reportingReads';

/** Exact action names moved in this PR — parity fixture locks this set. */
export const SLICED_ADMIN_ACTIONS = [
  'get-tickets',
  'list-support-macros',
  'get-leads',
  'list-sales-quotes',
  'marketplace-list-listings',
  'oss-list-integrations',
  'list-deal-rooms',
  'list-referral-rewards',
  'get-activity-log',
  'get-email-log',
] as const;

export type SlicedAdminAction = (typeof SLICED_ADMIN_ACTIONS)[number];

export const SLICED_ADMIN_HANDLERS: Record<SlicedAdminAction, AdminActionHandler> = {
  'get-tickets': getTickets,
  'list-support-macros': listSupportMacros,
  'get-leads': getLeads,
  'list-sales-quotes': listSalesQuotes,
  'marketplace-list-listings': marketplaceListListings,
  'oss-list-integrations': ossListIntegrations,
  'list-deal-rooms': listDealRooms,
  'list-referral-rewards': listReferralRewards,
  'get-activity-log': getActivityLog,
  'get-email-log': getEmailLog,
};

export function isSlicedAdminAction(action: unknown): action is SlicedAdminAction {
  return typeof action === 'string' && action in SLICED_ADMIN_HANDLERS;
}

/**
 * Dispatch a sliced action. Returns null if action is not in this batch
 * (caller continues monolith switch). Never authenticates — caller must.
 */
export async function dispatchSlicedAdminAction(
  action: string,
  ctx: AdminActionContext
): Promise<Awaited<ReturnType<AdminActionHandler>> | null> {
  if (!isSlicedAdminAction(action)) return null;
  return SLICED_ADMIN_HANDLERS[action](ctx);
}
