/**
 * Map stored application status + reseller row onto the signed-in desk states.
 */

import { partnerTaxIdentityLabel } from './tax-labels';
import type {
  PartnerApplicationRecord,
  PartnerApplyDeskRow,
  PartnerDeskState,
  PartnerResellerLink,
} from './types';

const REVIEW_STATUSES = new Set(['pending', 'review', 'approved', 'rejected']);

export function isPartnerReviewStatus(status: string): boolean {
  return REVIEW_STATUSES.has(status);
}

export function deskStateForApplication(
  application: Pick<PartnerApplicationRecord, 'status' | 'program'>,
  reseller: PartnerResellerLink | null
): PartnerDeskState {
  const status = String(application.status || 'pending').toLowerCase();
  if (status === 'rejected') return 'rejected';
  if (status === 'authorized') return 'authorized';
  const resellerActive = reseller?.status === 'active';
  if (application.program === 'reseller' && resellerActive && (status === 'approved' || status === 'authorized')) {
    return 'authorized';
  }
  if (status === 'approved') return 'approved';
  return 'pending';
}

export function presentApplyDeskRow(
  application: PartnerApplicationRecord,
  reseller: PartnerResellerLink | null
): PartnerApplyDeskRow {
  const deskState = deskStateForApplication(application, reseller);
  return {
    id: application.id,
    program: String(application.program || ''),
    company_name: application.company_name,
    jurisdiction: String(application.jurisdiction || 'IN'),
    taxIdentityLabel: partnerTaxIdentityLabel(application.jurisdiction),
    taxIdentity: String(application.tax_id || ''),
    status: String(application.status || 'pending'),
    deskState,
    review_note: application.review_note || null,
    created_at: application.created_at,
    officeOpen: deskState === 'authorized' && application.program === 'reseller',
  };
}

export function deskStateCopy(state: PartnerDeskState): string {
  if (state === 'rejected') {
    return 'Staff rejected this application. The reseller office stays closed.';
  }
  if (state === 'authorized') {
    return 'Staff authorized an active reseller on this portal user. Open the reseller office.';
  }
  if (state === 'approved') {
    return 'Staff approved the application. Authorization is a separate staff action and still required before the office opens.';
  }
  return 'The application is pending staff review. Approval and authorization are separate steps.';
}

export function canStaffAuthorize(application: Pick<PartnerApplicationRecord, 'program' | 'status'>): boolean {
  return application.program === 'reseller' && String(application.status) === 'approved';
}
