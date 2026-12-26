import { NextRequest, NextResponse } from 'next/server';
import { ok, err } from '@/lib/core/api-response';
import { DomainError, problemFromDomainError } from '@/lib/modules/errors';
import { acceptVdrShareNda, loadVdrShareDocument, redeemVdrShareToken } from '@/lib/modules/vdr';
import { applyVdrWatermark, vdrWatermarkLabel } from '@/lib/modules/vdr/watermark';
import { getStoredObject } from '@/lib/storage/objectStore';
import { getServiceRoleClient } from '@/lib/supabase/service-role';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const token = url.searchParams.get('token') || '';
    const documentId = url.searchParams.get('document_id') || '';
    if (documentId) {
      const doc = await loadVdrShareDocument(token, documentId);
      if (!doc.storageKey) {
        return err('NOT_FOUND', 'Document bytes are not stored for this file', { status: 404 });
      }
      const stored = await getStoredObject({
        supabase: getServiceRoleClient(),
        tenantId: doc.ownerUserId,
        bucketName: 'vdr',
        objectKey: doc.storageKey,
      });
      if (!stored.ok) return err('UNAVAILABLE', stored.message, { status: 503 });
      const viewedAt = new Date().toISOString();
      const label = vdrWatermarkLabel({
        tokenPrefix: doc.tokenPrefix,
        email: url.searchParams.get('email'),
        viewedAt,
      });
      const served = doc.watermark
        ? applyVdrWatermark({
            body: stored.body,
            contentType: stored.contentType,
            label,
            download: url.searchParams.get('download') === '1',
          })
        : { body: stored.body, contentType: stored.contentType, headers: { 'Cache-Control': 'no-store' } };
      return new NextResponse(new Uint8Array(served.body), {
        status: 200,
        headers: {
          'Content-Type': served.contentType,
          ...served.headers,
        },
      });
    }
    const redeemed = await redeemVdrShareToken(token);
    return ok({
      room: redeemed.room,
      documents: redeemed.documents,
      nda_accepted: redeemed.ndaAccepted,
      expires_at: redeemed.expiresAt,
      watermark: redeemed.room.watermark,
      notice: redeemed.room.watermark
        ? 'This view is watermarked. VaultVDR is a first-party room, not a certified government VDR.'
        : 'VaultVDR is a first-party room, not a certified government VDR.',
    });
  } catch (e) {
    if (e instanceof DomainError) {
      const p = problemFromDomainError(e);
      return err(p.code.toUpperCase(), p.detail, { status: e.status });
    }
    return err('INTERNAL', 'Share redeem failed', { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { token?: string; action?: string };
    if (String(body.action || '') !== 'accept_nda') {
      return err('VALIDATION', 'Unknown share action', { status: 400 });
    }
    await acceptVdrShareNda(String(body.token || ''));
    const redeemed = await redeemVdrShareToken(String(body.token || ''));
    return ok({
      room: redeemed.room,
      documents: redeemed.documents,
      nda_accepted: true,
      expires_at: redeemed.expiresAt,
    });
  } catch (e) {
    if (e instanceof DomainError) {
      const p = problemFromDomainError(e);
      return err(p.code.toUpperCase(), p.detail, { status: e.status });
    }
    return err('INTERNAL', 'NDA accept failed', { status: 500 });
  }
}
