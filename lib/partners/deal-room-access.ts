/**
 * Deal-room create/manage gate.
 * Marketplace hosting plans are not the deal-room product.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { moduleLicenseBlocks } from '@/lib/licensing/gate';
import { partnerHasOpenDesk } from '@/lib/partners/desk-access';

export const DEAL_ROOM_GATE_ERROR =
  'A deal-room license or an approved partner desk is required. A marketplace hosting plan is not the deal-room gate.';

export async function dealRoomOwnerMayAct(
  supabase: SupabaseClient,
  user: { id: string; app_metadata?: Record<string, unknown> | null }
): Promise<boolean> {
  if (isStaffAdminFromAppMetadata(user)) return true;
  if (await partnerHasOpenDesk(supabase, user.id)) return true;
  const blocked = await moduleLicenseBlocks({
    productId: 'deal_room',
    holderType: 'user',
    holderId: user.id,
  });
  return !blocked;
}
