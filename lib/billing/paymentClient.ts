export const PROOF_ACCEPT = 'image/png,image/jpeg,image/webp,application/pdf';

export async function uploadPaymentProof(orderId: string, file: File): Promise<string> {
  if (file.size > 5 * 1024 * 1024) throw new Error('File too large. Maximum 5MB.');
  const form = new FormData();
  form.set('orderId', orderId);
  form.set('file', file);
  const res = await fetch('/api/payments/proof/', { method: 'POST', body: form, credentials: 'same-origin' });
  const body = (await res.json().catch(() => ({}))) as { proofUrl?: string; error?: unknown };
  if (!res.ok || !body.proofUrl) {
    throw new Error(typeof body.error === 'string' ? body.error : 'Payment proof could not be uploaded. Try again.');
  }
  return body.proofUrl;
}

export async function reportPaymentAttempt(orderId: string, outcome: 'cancelled' | 'failed', reason = ''): Promise<boolean> {
  try {
    const res = await fetch('/api/payments/attempt/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      keepalive: true,
      body: JSON.stringify({ orderId, outcome, reason }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
