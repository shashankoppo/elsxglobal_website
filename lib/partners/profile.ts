/**
 * Partner program profile — signed-in capacity / delivery desk fields.
 * Approval does not attach nodes or start unsupervised delivery.
 */

import type { PartnerProgramId } from '@/lib/partners/programs';
import { isPartnerOpsProgram } from '@/lib/partners/ops';

export const PARTNER_PROFILE_SELECT =
  'id, user_id, application_id, program, regions, capacity_summary, facilities_note, noc_contact, named_leads, security_contact, delivery_scope, escalation_email, timezone, updated_at';

export type PartnerProgramProfile = {
  id?: string;
  user_id: string;
  application_id?: string | null;
  program: PartnerProgramId;
  regions?: string | null;
  capacity_summary?: string | null;
  facilities_note?: string | null;
  noc_contact?: string | null;
  named_leads?: string | null;
  security_contact?: string | null;
  delivery_scope?: string | null;
  escalation_email?: string | null;
  timezone?: string | null;
  updated_at?: string | null;
};

function clip(value: unknown, max: number): string | null {
  const text = String(value ?? '').trim();
  if (!text) return null;
  return text.slice(0, max);
}

export function emptyPartnerProfile(userId: string, program: PartnerProgramId): PartnerProgramProfile {
  return {
    user_id: userId,
    program,
    regions: null,
    capacity_summary: null,
    facilities_note: null,
    noc_contact: null,
    named_leads: null,
    security_contact: null,
    delivery_scope: null,
    escalation_email: null,
    timezone: 'Asia/Kolkata',
  };
}

export function validatePartnerProfile(
  program: string,
  input: Record<string, unknown>
): { ok: true; value: Omit<PartnerProgramProfile, 'user_id' | 'id'> } | { ok: false; error: string } {
  if (!isPartnerOpsProgram(program)) {
    return { ok: false, error: 'Choose reseller, infrastructure, or delivery' };
  }
  const escalation = clip(input.escalation_email, 160);
  if (escalation && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(escalation)) {
    return { ok: false, error: 'Escalation email must be a valid address' };
  }
  return {
    ok: true,
    value: {
      program,
      application_id: clip(input.application_id, 36),
      regions: clip(input.regions, 240),
      capacity_summary: clip(input.capacity_summary, 2000),
      facilities_note: clip(input.facilities_note, 2000),
      noc_contact: clip(input.noc_contact, 160),
      named_leads: clip(input.named_leads, 400),
      security_contact: clip(input.security_contact, 160),
      delivery_scope: clip(input.delivery_scope, 2000),
      escalation_email: escalation,
      timezone: clip(input.timezone, 64) || 'Asia/Kolkata',
    },
  };
}

export function partnerDeskStatusCopy(input: {
  program: PartnerProgramId;
  applied: boolean;
  status?: string | null;
  deskOpen: boolean;
}): string {
  if (input.deskOpen) {
    if (input.program === 'reseller') return 'Desk open';
    if (input.program === 'infra') return 'Infrastructure desk open';
    return 'Delivery desk open';
  }
  if (!input.applied) return 'Not applied';
  const status = String(input.status || 'pending').toLowerCase();
  if (status === 'rejected') return 'Rejected';
  if (status === 'approved' && input.program === 'reseller') return 'Approved — office authorization still required';
  if (status === 'review') return 'In staff review';
  return 'Pending staff review';
}
