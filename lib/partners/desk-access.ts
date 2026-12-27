/**
 * Signed-in partner desk lookup. Uses the caller's user-scoped rows only.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { partnerOpsDeskOpen } from '@/lib/partners/ops';
import type { PartnerProgramId } from '@/lib/partners/programs';

export async function loadPartnerDeskAccess(
  supabase: SupabaseClient,
  userId: string
): Promise<{
  resellerStatus: string | null;
  applications: Array<{
    id: string;
    program: string;
    company_name: string;
    status: string;
    review_note: string | null;
    regions: string | null;
    capacity_summary: string | null;
    message: string | null;
    deskOpen: boolean;
  }>;
  openPrograms: PartnerProgramId[];
}> {
  const [{ data: applications }, { data: reseller }] = await Promise.all([
    supabase
      .from('partner_applications')
      .select('id, program, company_name, status, review_note, regions, capacity_summary, message')
      .order('created_at', { ascending: false }),
    supabase.from('resellers').select('status').eq('user_id', userId).maybeSingle(),
  ]);

  const resellerStatus = (reseller as { status?: string } | null)?.status || null;
  const rows = (applications || []).map((row) => ({
    id: String(row.id),
    program: String(row.program || ''),
    company_name: String(row.company_name || ''),
    status: String(row.status || ''),
    review_note: row.review_note ? String(row.review_note) : null,
    regions: row.regions ? String(row.regions) : null,
    capacity_summary: row.capacity_summary ? String(row.capacity_summary) : null,
    message: row.message ? String(row.message) : null,
    deskOpen: partnerOpsDeskOpen({
      program: String(row.program || ''),
      status: String(row.status || ''),
      resellerStatus,
    }),
  }));

  const openPrograms = Array.from(
    new Set(rows.filter((row) => row.deskOpen).map((row) => row.program))
  ).filter((program): program is PartnerProgramId =>
    program === 'reseller' || program === 'infra' || program === 'delivery'
  );

  return { resellerStatus, applications: rows, openPrograms };
}

export async function partnerHasOpenDesk(
  supabase: SupabaseClient,
  userId: string,
  program?: PartnerProgramId
): Promise<boolean> {
  const access = await loadPartnerDeskAccess(supabase, userId);
  if (!program) return access.openPrograms.length > 0;
  return access.openPrograms.includes(program);
}
