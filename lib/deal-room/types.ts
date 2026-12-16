export type DealRoomKind =
  | 'general'
  | 'partner'
  | 'reseller'
  | 'infra'
  | 'delivery'
  | 'sales_quote'
  | 'marketplace'
  | 'investor'
  | 'procurement';

export type DealRoomStatus =
  | 'draft'
  | 'active'
  | 'negotiating'
  | 'accepted'
  | 'closed'
  | 'archived';

export type ParticipantRole =
  | 'owner'
  | 'seller'
  | 'buyer'
  | 'partner'
  | 'counsel'
  | 'investor'
  | 'viewer'
  | 'staff';

export type DocKind =
  | 'note'
  | 'term_sheet'
  | 'nda'
  | 'sow'
  | 'quote'
  | 'invoice'
  | 'claims'
  | 'brand_kit'
  | 'other';

export interface DealRoom {
  id: string;
  slug: string;
  title: string;
  summary?: string | null;
  kind: DealRoomKind;
  status: DealRoomStatus;
  owner_user_id: string;
  org_id?: string | null;
  reseller_id?: string | null;
  partner_application_id?: string | null;
  quote_id?: string | null;
  private_offer_id?: string | null;
  nda_required: boolean;
  nda_version?: string | null;
  amount_paise?: number | null;
  currency: string;
  closes_at?: string | null;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at?: string;
}

export interface DealRoomParticipant {
  id: string;
  room_id: string;
  user_id?: string | null;
  email: string;
  role: ParticipantRole;
  invite_status: 'pending' | 'accepted' | 'revoked';
  nda_accepted_at?: string | null;
}

export interface DealRoomDocument {
  id: string;
  room_id: string;
  title: string;
  doc_kind: DocKind;
  body?: string | null;
  storage_path?: string | null;
  external_url?: string | null;
  visibility: 'participants' | 'staff_only' | 'public_claims';
  created_at: string;
}

export interface CreateDealRoomInput {
  title: string;
  summary?: string;
  kind?: DealRoomKind;
  ownerUserId: string;
  ownerEmail: string;
  orgId?: string | null;
  resellerId?: string | null;
  partnerApplicationId?: string | null;
  quoteId?: string | null;
  privateOfferId?: string | null;
  amountPaise?: number | null;
  ndaRequired?: boolean;
  inviteEmails?: Array<{ email: string; role?: ParticipantRole }>;
}
