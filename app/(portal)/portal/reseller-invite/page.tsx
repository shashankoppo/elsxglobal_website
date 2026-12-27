'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CONTACT } from '@/lib/contact';
import { newResellerIdempotencyKey } from '@/lib/modules/reseller/console-session';

type Preview = {
  email: string;
  expiresAt: string;
  accepted: boolean;
  expired: boolean;
  companyName: string;
};

function InviteContent() {
  const searchParams = useSearchParams();
  const token = (searchParams.get('token') || '').trim();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) {
      setMsg('This invite link is missing a token.');
      return;
    }
    let cancelled = false;
    (async () => {
      const res = await fetch('/api/reseller/console/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': newResellerIdempotencyKey(),
        },
        body: JSON.stringify({ action: 'preview_invite', token }),
      });
      const json = (await res.json().catch(() => ({}))) as Partial<Preview> & { error?: string; detail?: string };
      if (cancelled) return;
      if (res.status === 401) {
        window.location.href = `/portal/login/?redirect=${encodeURIComponent(`/portal/reseller-invite/?token=${token}`)}`;
        return;
      }
      if (!res.ok) {
        setMsg(json.detail || json.error || 'Invite could not be loaded.');
        return;
      }
      setPreview({
        email: String(json.email || ''),
        expiresAt: String(json.expiresAt || ''),
        accepted: Boolean(json.accepted),
        expired: Boolean(json.expired),
        companyName: String(json.companyName || 'Reseller'),
      });
    })().catch(() => {
      if (!cancelled) setMsg('Invite could not be loaded.');
    });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function accept() {
    setBusy(true);
    setMsg('');
    const res = await fetch('/api/reseller/console/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': newResellerIdempotencyKey(),
      },
      body: JSON.stringify({ action: 'accept_invite', token }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string; detail?: string; message?: string };
    setBusy(false);
    if (!res.ok) {
      setMsg(json.detail || json.error || 'Invite was not accepted.');
      return;
    }
    setDone(true);
    setMsg(json.message || 'Invite accepted.');
  }

  return (
    <div className="max-w-lg space-y-4">
      <h1 className="text-2xl font-semibold">Reseller customer invite</h1>
      <p className="text-sm text-muted-foreground">
        Accepting links this portal login to the reseller customer list. Orders, invoices, and Razorpay checkout stay on
        VaultHost. Need help? {CONTACT.email.support} · {CONTACT.phone.primary}
      </p>
      {msg && <p className="text-sm">{msg}</p>}
      {preview && (
        <div className="rounded border border-border p-4 space-y-2 text-sm">
          <p>
            <span className="text-muted-foreground">Reseller</span> · {preview.companyName}
          </p>
          <p>
            <span className="text-muted-foreground">Invited email</span> · {preview.email}
          </p>
          <p>
            <span className="text-muted-foreground">Expires</span> ·{' '}
            {preview.expiresAt ? new Date(preview.expiresAt).toLocaleString('en-IN') : '—'}
          </p>
          {preview.expired && <p className="text-amber-400">This invite has expired. Ask the reseller to send a new one.</p>}
          {preview.accepted && <p>This invite is already accepted.</p>}
          {!done && !preview.expired && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void accept()}
              className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
            >
              {busy ? 'Accepting…' : preview.accepted ? 'Confirm link' : 'Accept invite'}
            </button>
          )}
        </div>
      )}
      {done && (
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href="/portal/billing/" className="text-signal">
            Open billing
          </Link>
          <Link href="/portal/service/" className="text-signal">
            Open services
          </Link>
        </div>
      )}
    </div>
  );
}

export default function ResellerInvitePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading invite…</p>}>
      <InviteContent />
    </Suspense>
  );
}
