'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';

export default function AdminReferralsPage() {
  const [rewards, setRewards] = useState<Array<Record<string, unknown>>>([]);
  const [msg, setMsg] = useState('');

  async function load() {
    const res = await adminFetch('list-referral-rewards', { limit: 100 });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Load failed');
      return;
    }
    setRewards((json as { rewards?: Array<Record<string, unknown>> }).rewards || []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function credit(id: string) {
    const res = await adminFetch('credit-referral-reward', { rewardId: id });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Credit failed');
      return;
    }
    setMsg('Credited');
    await load();
  }

  return (
    <div className="p-6 max-w-3xl space-y-4">
      <h1 className="text-xl font-semibold">Referral rewards</h1>
      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
      <ul className="space-y-2 text-sm">
        {rewards.map((r) => (
          <li key={String(r.id)} className="rounded border border-border px-3 py-2 flex justify-between gap-2">
            <span className="font-mono text-xs">
              {String(r.referrer_user_id).slice(0, 8)} · ₹
              {(Number(r.amount_paise || 0) / 100).toLocaleString('en-IN')} · {String(r.status)}
            </span>
            {r.status === 'pending' && (
              <button type="button" className="text-xs underline" onClick={() => void credit(String(r.id))}>
                Credit
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
