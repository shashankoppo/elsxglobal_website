import type { SupabaseClient } from '@supabase/supabase-js';
import type { DocKind } from './types';
import { logDealActivity } from './activity';
import { getPublishedClaims } from '@/lib/claims';

export async function listDocuments(
  admin: SupabaseClient,
  roomId: string,
  viewerEmail?: string | null,
  opts?: { isOwner?: boolean; isStaff?: boolean }
) {
  const { data } = await admin
    .from('deal_room_documents')
    .select('*')
    .eq('room_id', roomId)
    .order('created_at', { ascending: false });
  let docs = data || [];
  if (!opts?.isOwner && !opts?.isStaff) {
    docs = docs.filter((row: { visibility?: string }) => String(row.visibility || 'participants') !== 'staff_only');
  }
  if (!viewerEmail) return docs;
  const ids = docs.map((row: { id?: string }) => row.id).filter(Boolean);
  if (!ids.length) return docs;
  const { data: acl } = await admin
    .from('deal_room_document_acl')
    .select('document_id, email, can_view')
    .in('document_id', ids);
  if (!acl?.length) return docs;
  const email = viewerEmail.trim().toLowerCase();
  return docs.filter((doc: { id?: string }) => {
    const rows = acl.filter((row: { document_id?: string }) => row.document_id === doc.id);
    if (!rows.length) return true;
    return rows.some(
      (row: { email?: string; can_view?: boolean }) =>
        String(row.email || '').toLowerCase() === email && row.can_view !== false
    );
  });
}

export async function addDocument(
  admin: SupabaseClient,
  input: {
    roomId: string;
    title: string;
    docKind?: DocKind;
    body?: string;
    externalUrl?: string;
    storagePath?: string;
    visibility?: 'participants' | 'staff_only' | 'public_claims';
    uploadedBy: string;
  }
) {
  const title = String(input.title || '').trim();
  if (!title) throw new Error('title required');

  const { data, error } = await admin
    .from('deal_room_documents')
    .insert({
      room_id: input.roomId,
      title,
      doc_kind: input.docKind || 'note',
      body: input.body || null,
      external_url: input.externalUrl || null,
      storage_path: input.storagePath || null,
      visibility: input.visibility || 'participants',
      uploaded_by: input.uploadedBy,
    })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message || 'Document add failed');

  await logDealActivity(admin, {
    roomId: input.roomId,
    actorUserId: input.uploadedBy,
    eventType: 'document.added',
    message: `Added document “${title}”`,
  });
  return data;
}

/** Seed attested claims pack into an investor deal room (honest registry only). */
export async function seedClaimsPack(
  admin: SupabaseClient,
  roomId: string,
  uploadedBy: string
) {
  const claims = getPublishedClaims().filter((c) =>
    ['verified', 'estimated', 'target'].includes(c.status)
  );
  const body = claims
    .map(
      (c) =>
        `- ${c.label}: ${String(c.value)} (${c.status}, as of ${c.asOf}, owner ${c.owner})`
    )
    .join('\n');

  return addDocument(admin, {
    roomId,
    title: 'Published claims pack',
    docKind: 'claims',
    body:
      body ||
      'No published claims. Cap table, financials, and decks are not in this room.',
    visibility: 'public_claims',
    uploadedBy,
  });
}
