import type { DealRoomKind, DealRoomStatus, DocKind, ParticipantRole } from '@/lib/deal-room/types';

export const DEAL_ROOM_KINDS: Array<{
  id: DealRoomKind;
  label: string;
  summary: string;
}> = [
  { id: 'partner', label: 'Partner', summary: 'Share scope, commercials, and delivery notes with a partner.' },
  { id: 'reseller', label: 'Reseller', summary: 'Work a reseller opportunity with pricing and onboarding files.' },
  { id: 'investor', label: 'Investor diligence', summary: 'Open a confidential room and attach the published claims pack.' },
  { id: 'sales_quote', label: 'Sales quote', summary: 'Keep a quote, questions, and acceptance in one place.' },
  { id: 'procurement', label: 'Procurement', summary: 'Collect vendor questions, security notes, and purchase documents.' },
  { id: 'infra', label: 'Infrastructure', summary: 'Coordinate architecture, access, and cutover with another team.' },
  { id: 'delivery', label: 'Delivery', summary: 'Track a live engagement: SOW, notes, and handoff documents.' },
  { id: 'marketplace', label: 'Marketplace', summary: 'Discuss a module listing, private offer, or integration.' },
  { id: 'general', label: 'General workspace', summary: 'A private room when none of the other purposes fit.' },
];

export function dealRoomKindLabel(kind: unknown): string {
  return DEAL_ROOM_KINDS.find((item) => item.id === kind)?.label || String(kind || 'Room');
}

export function dealRoomStatusLabel(status: unknown): string {
  const value = String(status || 'active');
  if (value === 'draft') return 'Draft';
  if (value === 'active') return 'Open';
  if (value === 'negotiating') return 'In discussion';
  if (value === 'accepted') return 'Accepted';
  if (value === 'closed') return 'Closed';
  if (value === 'archived') return 'Archived';
  return value;
}

export function participantRoleLabel(role: unknown): string {
  const value = String(role || 'viewer') as ParticipantRole | string;
  if (value === 'owner') return 'Owner';
  if (value === 'seller') return 'Seller';
  if (value === 'buyer') return 'Buyer';
  if (value === 'partner') return 'Partner';
  if (value === 'counsel') return 'Counsel';
  if (value === 'investor') return 'Investor';
  if (value === 'staff') return 'Staff';
  return 'Viewer';
}

export function documentKindLabel(kind: unknown): string {
  const value = String(kind || 'note') as DocKind | string;
  if (value === 'term_sheet') return 'Term sheet';
  if (value === 'nda') return 'NDA';
  if (value === 'sow') return 'Statement of work';
  if (value === 'quote') return 'Quote';
  if (value === 'invoice') return 'Invoice';
  if (value === 'claims') return 'Published claims';
  if (value === 'brand_kit') return 'Brand kit';
  if (value === 'other') return 'File';
  return 'Note';
}

export const DEAL_ROOM_STATUSES: DealRoomStatus[] = [
  'active',
  'negotiating',
  'accepted',
  'closed',
  'archived',
];
