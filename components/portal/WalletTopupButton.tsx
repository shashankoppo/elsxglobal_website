'use client';

import { useState } from 'react';

export function WalletTopupButton({
  ownerUserId,
  className = 'text-sm text-signal hover:underline font-medium',
}: {
  ownerUserId?: string;
  className?: string;
}) {
  const [amountInr, setAmountInr] = useState('500');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function topUp() {
    const paise = Math.round(Number(amountInr) * 100);
    setBusy(true);
    setErr('');
    try {
      const res = await fetch('/api/payments/create-charge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wallet_topup_paise: paise,
          owner_user_id: ownerUserId || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr((json as { error?: string }).error || 'Unable to start wallet top-up');
        setBusy(false);
        return;
      }
      const charge = json as { topupId?: string; id?: string; amount?: number; currency?: string; key_id?: string };
      await new Promise<void>((resolve, reject) => {
        if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
          resolve();
          return;
        }
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Failed to load Razorpay'));
        document.body.appendChild(script);
      });
      const RazorpayCtor = (window as unknown as {
        Razorpay: new (opts: Record<string, unknown>) => { open: () => void };
      }).Razorpay;
      const rzp = new RazorpayCtor({
        key: charge.key_id,
        amount: charge.amount,
        currency: charge.currency || 'INR',
        name: 'ELSxGlobal VaultHost',
        description: 'Wallet top-up',
        order_id: charge.id,
        theme: { color: '#0ea5e9' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await fetch('/api/razorpay/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              orderId: charge.topupId,
            }),
          });
          setBusy(false);
          if (verifyRes.ok) window.location.reload();
          else {
            const body = await verifyRes.json().catch(() => ({}));
            setErr((body as { error?: string }).error || 'Top-up verification failed');
          }
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      rzp.open();
    } catch (e) {
      setBusy(false);
      setErr(e instanceof Error ? e.message : 'Wallet top-up failed');
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-2 pt-2">
      <label className="text-xs text-text-muted-v4">
        Amount (INR)
        <input
          type="number"
          min={1}
          max={100000}
          step={1}
          value={amountInr}
          onChange={(e) => setAmountInr(e.target.value)}
          className="mt-1 block w-28 rounded border border-hairline bg-ink px-2 py-1 text-sm text-text-primary-v4"
        />
      </label>
      <button type="button" disabled={busy} onClick={() => void topUp()} className={className}>
        {busy ? 'Opening Razorpay…' : 'Top up wallet'}
      </button>
      {err ? <span className="text-xs text-red-500">{err}</span> : null}
    </div>
  );
}
