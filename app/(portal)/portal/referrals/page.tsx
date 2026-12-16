'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

export default function PortalReferralsPage() {
  const [code, setCode] = useState('');
  const [shareUrl, setShareUrl] = useState('');
  const [rewardPaise, setRewardPaise] = useState(0);
  const [rewards, setRewards] = useState<Array<Record<string, unknown>>>([]);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    fetch('/api/portal/referrals')
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Failed');
        setCode(j.data.code);
        setShareUrl(j.data.share_url);
        setRewardPaise(j.data.reward_paise);
        setRewards(j.data.rewards || []);
      })
      .catch((e: unknown) => setMsg(e instanceof Error ? e.message : 'Failed'));
  }, []);

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Referrals</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Share your code. When a new customer pays (min order applies), you earn ₹
          {(rewardPaise / 100).toLocaleString('en-IN')} credit after fulfillment claim.
        </p>
      </div>
      {msg && <p className="text-sm text-red-500">{msg}</p>}
      {code && (
        <div className="rounded-xl border border-border p-4 space-y-2">
          <p className="text-xs uppercase text-muted-foreground">Your code</p>
          <p className="text-2xl font-mono font-semibold">{code}</p>
          <p className="text-xs break-all text-muted-foreground">{shareUrl}</p>
          <button
            type="button"
            className="rounded border px-3 py-1.5 text-sm"
            onClick={() => void navigator.clipboard.writeText(shareUrl)}
          >
            Copy link
          </button>
        </div>
      )}
      <div>
        <h2 className="font-medium mb-2">Rewards</h2>
        <ul className="text-sm space-y-1">
          {rewards.map((r) => (
            <li key={String(r.id)} className="font-mono text-xs">
              ₹{(Number(r.amount_paise || 0) / 100).toLocaleString('en-IN')} · {String(r.status)}
            </li>
          ))}
          {!rewards.length && (
            <li className="text-muted-foreground text-sm">No rewards yet.</li>
          )}
        </ul>
      </div>
      <Link href="/portal/manage" className="text-sm text-signal underline">
        Management directory
      </Link>
    </div>
  );
}
