/**
 * Partner operations desk — work items after staff review.
 * Approval opens a signed-in desk. It does not attach infrastructure nodes
 * or start unsupervised delivery.
 */

import type { PartnerProgramId } from '@/lib/partners/programs';

export const PARTNER_OPS_KINDS = ['capacity_update', 'work_request', 'escalation', 'support'] as const;
export const PARTNER_OPS_STATUSES = ['open', 'in_progress', 'waiting', 'closed'] as const;
export const PARTNER_OPS_PROGRAMS = ['reseller', 'infra', 'delivery'] as const;

export type PartnerOpsKind = (typeof PARTNER_OPS_KINDS)[number];
export type PartnerOpsStatus = (typeof PARTNER_OPS_STATUSES)[number];

export interface PartnerOpsItem {
  id: string;
  user_id: string;
  application_id?: string | null;
  program: PartnerProgramId | string;
  kind: PartnerOpsKind | string;
  title: string;
  body: string;
  region?: string | null;
  status: PartnerOpsStatus | string;
  staff_note?: string | null;
  created_at: string;
  updated_at?: string | null;
}

const KINDS_BY_PROGRAM: Record<PartnerProgramId, readonly PartnerOpsKind[]> = {
  reseller: ['escalation', 'support'],
  infra: ['capacity_update', 'escalation', 'support'],
  delivery: ['work_request', 'escalation', 'support'],
};

export function isPartnerOpsKind(value: string): value is PartnerOpsKind {
  return (PARTNER_OPS_KINDS as readonly string[]).includes(value);
}

export function isPartnerOpsStatus(value: string): value is PartnerOpsStatus {
  return (PARTNER_OPS_STATUSES as readonly string[]).includes(value);
}

export function isPartnerOpsProgram(value: string): value is PartnerProgramId {
  return (PARTNER_OPS_PROGRAMS as readonly string[]).includes(value);
}

export function kindsForProgram(program: PartnerProgramId): readonly PartnerOpsKind[] {
  return KINDS_BY_PROGRAM[program];
}

export function partnerOpsDeskOpen(input: {
  program: string;
  status: string;
  resellerStatus?: string | null;
}): boolean {
  const program = String(input.program || '');
  const status = String(input.status || '').toLowerCase();
  if (status === 'rejected') return false;
  if (program === 'reseller') {
    return status === 'authorized' || (status === 'approved' && input.resellerStatus === 'active');
  }
  return status === 'approved' || status === 'authorized';
}

export function validatePartnerOpsCreate(input: {
  program: string;
  kind: string;
  title: string;
  body: string;
  region?: string;
}): { ok: true; value: { program: PartnerProgramId; kind: PartnerOpsKind; title: string; body: string; region: string | null } } | { ok: false; error: string } {
  const program = String(input.program || '').trim();
  const kind = String(input.kind || '').trim();
  const title = String(input.title || '').trim();
  const body = String(input.body || '').trim();
  const region = String(input.region || '').trim();

  if (!isPartnerOpsProgram(program)) {
    return { ok: false, error: 'Choose reseller, infrastructure, or delivery' };
  }
  if (!isPartnerOpsKind(kind) || !kindsForProgram(program).includes(kind)) {
    return { ok: false, error: 'That work-item type is not available for this program' };
  }
  if (title.length < 4 || title.length > 120) {
    return { ok: false, error: 'Title must be 4–120 characters' };
  }
  if (body.length < 12 || body.length > 4000) {
    return { ok: false, error: 'Details must be 12–4000 characters' };
  }
  if (region.length > 80) {
    return { ok: false, error: 'Region is too long' };
  }
  return { ok: true, value: { program, kind, title, body, region: region || null } };
}

export function partnerMaySetOpsStatus(status: string): boolean {
  return status === 'waiting' || status === 'closed' || status === 'open';
}
