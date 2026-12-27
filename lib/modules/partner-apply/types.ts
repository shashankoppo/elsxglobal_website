/**
 * Partner application domain types — dedicated apply / authorize slice.
 * Review and reseller authorization stay separate states.
 */

import type { PartnerProgramId } from '@/lib/partners/programs';

export type { PartnerProgramId };

export type PartnerApplicationStatus =
  | 'pending'
  | 'review'
  | 'approved'
  | 'authorized'
  | 'rejected';

export type PartnerDeskState =
  | 'pending'
  | 'approved'
  | 'authorized'
  | 'rejected';

export interface PartnerApplicationRecord {
  id: string;
  program: PartnerProgramId | string;
  company_name: string;
  contact_name?: string | null;
  contact_email: string;
  jurisdiction: string;
  tax_id: string;
  website?: string | null;
  regions?: string | null;
  capacity_summary?: string | null;
  message?: string | null;
  status: PartnerApplicationStatus | string;
  user_id?: string | null;
  review_note?: string | null;
  reseller_id?: string | null;
  authorized_at?: string | null;
  created_at: string;
  updated_at?: string | null;
}

export interface PartnerResellerLink {
  id: string;
  status: string;
  jurisdiction?: string | null;
  gst_number?: string | null;
  tax_id?: string | null;
}

export interface PartnerApplyDeskRow {
  id: string;
  program: string;
  company_name: string;
  jurisdiction: string;
  taxIdentityLabel: string;
  taxIdentity: string;
  status: string;
  deskState: PartnerDeskState;
  review_note: string | null;
  created_at: string;
  officeOpen: boolean;
  deskOpen: boolean;
}

export interface PartnerApplyDeskSnapshot {
  email: string;
  reseller: PartnerResellerLink | null;
  applications: PartnerApplyDeskRow[];
}

export interface PartnerAuthorizeInput {
  applicationId: string;
  marginPercent?: number;
  creditLimitInr?: number;
}
