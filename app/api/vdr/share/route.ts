import { NextRequest } from 'next/server';
import { ok, err } from '@/lib/core/api-response';
import { DomainError, problemFromDomainError } from '@/lib/modules/errors';
import { acceptVdrShareNda, redeemVdrShareToken } from '@/lib/modules/vdr';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const token = new URL(req.url).searchParams.get('token') || '';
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
