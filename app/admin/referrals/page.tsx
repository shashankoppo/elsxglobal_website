'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { AdminUserPicker } from '../components/AdminUserPicker';

type Row = Record<string, unknown>;

export default function AdminReferralsPage() {
  const [rewards, setRewards] = useState<Row[]>([]);
  const [codes, setCodes] = useState<Row[]>([]);
  const [attributions, setAttributions] = useState<Row[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [userId, setUserId] = useState('');

  const load = useCallback(async () => {
    setBusy('load');
    const res = await adminFetch('list-referral-rewards', { limit: 500 });
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Load failed');
      return;
    }
    setRewards((json as { rewards?: Row[] }).rewards || []);
    setCodes((json as { codes?: Row[] }).codes || []);
    setAttributions((json as { attributions?: Row[] }).attributions || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function credit(id: string) {
    if (!window.confirm('Credit this referral reward to the referrer wallet?')) return;
    setBusy(`credit:${id}`);
    setMsg('');
    const res = await adminFetch('credit-referral-reward', { rewardId: id });
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Credit failed');
      return;
    }
    setMsg('Reward credited to the referrer wallet.');
    await load();
  }

  async function issue(e: React.FormEvent) {
    e.preventDefault();
    if (!userId.trim()) {
      setMsg('Search for a customer email or UUID first.');
      return;
    }
    setBusy('issue');
    setMsg('');
    const res = await adminFetch('issue-referral-code', { userId: userId.trim() });
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Could not issue code');
      return;
    }
    setMsg(`Issued ${(json as { code?: string }).code || 'code'}`);
    setUserId('');
    await load();
  }

  const deskReferralCodes = useAutoDesk(codes, 'referral-codes', { source: codes });
  const deskReferralAttributions = useAutoDesk(attributions, 'referral-attributions', { source: attributions, local: true });
  const deskReferralRewards = useAutoDesk(rewards, 'referral-rewards', { source: rewards, local: true });
  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold">Referral rewards</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Codes, checkout attributions, and pending wallet credits. Rewards appear after a referred order is paid.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={busy === 'load'}
          className="rounded border border-border px-3 py-1.5 text-sm"
        >
          Refresh
        </button>
      </div>

      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}

      <form onSubmit={issue} className="rounded-xl border border-border p-4 flex flex-wrap gap-2">
        <div className="flex-1 min-w-[240px]">
          <AdminUserPicker value={userId} onChange={(id) => setUserId(id)} />
        </div>
        <button
          type="submit"
          disabled={Boolean(busy)}
          className="rounded bg-signal text-black px-3 py-2 text-sm font-semibold disabled:opacity-50"
        >
          Issue code
        </button>
      </form>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Codes ({codes.length})</h2>
        {codes.length === 0 ? (
          <p className="text-sm text-muted-foreground rounded border border-dashed border-border p-4">
            No referral codes yet. Issue one for a customer, or wait until they open Referrals in the portal.
          </p>
        ) : (
          <>
          <AutoToolbar desk={deskReferralCodes} />
          <ul className="space-y-2 text-sm">
            {deskReferralCodes.visible.map((c) => (
              <li key={String(c.id)} className="rounded border border-border px-3 py-2 font-mono text-xs">
                {String(c.code)} · user {String(c.user_id)} · {c.active === false ? 'inactive' : 'active'}
              </li>
            ))}
          </ul>
          <DeskPager desk={deskReferralCodes} />
          </>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Attributions ({attributions.length})</h2>
        {attributions.length === 0 ? (
          <p className="text-sm text-muted-foreground rounded border border-dashed border-border p-4">
            No referred checkouts yet.
          </p>
        ) : (
          <>
          <AutoToolbar desk={deskReferralAttributions} />
          <ul className="space-y-2 text-sm">
            {deskReferralAttributions.visible.map((a) => (
              <li key={String(a.id)} className="rounded border border-border px-3 py-2 font-mono text-xs">
                referrer {String(a.referrer_user_id).slice(0, 8)} → referee {String(a.referee_user_id).slice(0, 8)}
                {a.order_id ? ` · order ${String(a.order_id).slice(0, 8)}` : ''}
              </li>
            ))}
          </ul>
          <DeskPager desk={deskReferralAttributions} />
          </>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Rewards ({rewards.length})</h2>
        {rewards.length === 0 ? (
          <p className="text-sm text-muted-foreground rounded border border-dashed border-border p-4">
            No rewards yet. A pending reward is created after a referred order is paid and claimed.
          </p>
        ) : (
          <>
          <AutoToolbar desk={deskReferralRewards} />
          <ul className="space-y-2 text-sm">
            {deskReferralRewards.visible.map((r) => (
              <li key={String(r.id)} className="rounded border border-border px-3 py-2 flex justify-between gap-2">
                <span className="font-mono text-xs">
                  {String(r.referrer_user_id)} · ₹
                  {(Number(r.amount_paise || 0) / 100).toLocaleString('en-IN')} · {String(r.status)}
                </span>
                {r.status === 'pending' && (
                  <button
                    type="button"
                    className="text-xs underline"
                    disabled={Boolean(busy)}
                    onClick={() => void credit(String(r.id))}
                  >
                    Credit wallet
                  </button>
                )}
              </li>
            ))}
          </ul>
          <DeskPager desk={deskReferralRewards} />
          </>
        )}
      </section>
    </div>
  );
}
