'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase';
import { reportPaymentAttempt } from '@/lib/billing/paymentClient';

type Props = {
  orderId: string;
  label?: string;
  className?: string;
  onPaid?: () => void;
};

/** Resume Razorpay checkout for an existing unpaid hosting_orders row. */
export function PayOrderButton({
  orderId,
  label = 'Pay now',
  className = 'text-sm text-signal hover:underline font-medium',
  onPaid,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function pay() {
    setBusy(true);
    setErr('');
    try {
      const supabase = createClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const createRes = await fetch('/api/razorpay/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ orderId, receipt: orderId }),
      });
      if (!createRes.ok) {
        const j = await createRes.json().catch(() => ({}));
        setErr((j as { error?: string }).error || 'Unable to start payment');
        setBusy(false);
        return;
      }
      const rzpData = await createRes.json();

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
        Razorpay: new (opts: Record<string, unknown>) => {
          open: () => void;
          on?: (event: string, cb: (e: { error?: { description?: string } }) => void) => void;
        };
      }).Razorpay;
      let settled = false;
      let failure = '';

      const rzp = new RazorpayCtor({
        key: rzpData.key_id,
        amount: rzpData.amount,
        currency: rzpData.currency,
        name: 'ELSxGlobal VaultHost',
        description: `Order ${orderId.slice(0, 8)}`,
        order_id: rzpData.id,
        theme: { color: '#0ea5e9' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          settled = true;
          const verifyRes = await fetch('/api/razorpay/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              orderId,
            }),
          });
          setBusy(false);
          if (verifyRes.ok) {
            onPaid?.();
            window.location.reload();
          } else {
            const j = await verifyRes.json().catch(() => ({}));
            setErr((j as { error?: string }).error || 'Payment verification failed');
          }
        },
        modal: {
          ondismiss: () => {
            if (settled) return;
            setBusy(false);
            setErr(failure ? `Payment failed: ${failure}` : 'Payment cancelled');
            void reportPaymentAttempt(orderId, failure ? 'failed' : 'cancelled', failure || 'Customer closed Razorpay checkout');
          },
        },
      });
      rzp.on?.('payment.failed', (e) => {
        failure = e?.error?.description || 'The payment was declined.';
      });
      rzp.open();
    } catch (e) {
      setBusy(false);
      setErr(e instanceof Error ? e.message : 'Payment failed');
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <button type="button" disabled={busy} onClick={() => void pay()} className={className}>
        {busy ? 'Opening Razorpay…' : label}
      </button>
      {err && <span className="text-[10px] text-red-400">{err}</span>}
    </span>
  );
}
