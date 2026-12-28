'use client';

import { useState } from 'react';

type Props = {
  invoiceId: string;
  label?: string;
  className?: string;
};

/** Collect an unpaid invoice from wallet when it covers the total, apply a partial wallet debit, otherwise open a Razorpay payment link. */
export function PayInvoiceButton({
  invoiceId,
  label = 'Pay invoice',
  className = 'text-sm text-signal hover:underline font-medium',
}: Props) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function pay() {
    setBusy(true);
    setErr('');
    try {
      const res = await fetch('/api/payments/create-charge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoice_id: invoiceId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr((json as { error?: string }).error || 'Unable to start invoice payment');
        return;
      }
      if ((json as { collected?: boolean }).collected) {
        window.location.reload();
        return;
      }
      const url = String((json as { shortUrl?: string }).shortUrl || '');
      if (!url) {
        setErr('Payment link was not returned');
        return;
      }
      window.location.href = url;
    } catch {
      setErr('Unable to start invoice payment');
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" disabled={busy} onClick={() => void pay()} className={className}>
        {busy ? 'Starting payment…' : label}
      </button>
      {err ? <span className="text-xs text-red-500">{err}</span> : null}
    </span>
  );
}
