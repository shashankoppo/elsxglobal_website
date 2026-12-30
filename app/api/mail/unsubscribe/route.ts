export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { persistOfferUnsubscribe, verifyUnsubscribeToken } from '@/lib/mail/unsubscribe';
import { mailAdminClient } from '@/lib/mail/client';

/**
 * One-click offer unsubscribe. Token is HMAC-signed; no session required.
 * GET is the human link. POST is RFC 8058 List-Unsubscribe=One-Click.
 */
async function handleUnsubscribe(request: Request) {
  const token = new URL(request.url).searchParams.get('token') || '';
  const email = verifyUnsubscribeToken(token);
  if (!email) {
    return new NextResponse('This unsubscribe link is invalid or expired.', {
      status: 400,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  const admin = mailAdminClient();
  if (admin) {
    const saved = await persistOfferUnsubscribe(admin, email);
    if (!saved.ok) {
      return new NextResponse('Unsubscribe could not be saved. Email support to stop offer mail.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  }

  return new NextResponse(`Offer mail to ${email} is stopped. Transactional billing and security mail still send.`, {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

export async function GET(request: Request) {
  return handleUnsubscribe(request);
}

export async function POST(request: Request) {
  return handleUnsubscribe(request);
}
