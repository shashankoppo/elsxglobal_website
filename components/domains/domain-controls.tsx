'use client';

import { useState } from 'react';

export function DomainControls({
  serviceId,
  nameservers,
  locked,
  registered,
  onDone,
}: {
  serviceId: string;
  nameservers: string[];
  locked: boolean | null;
  registered: boolean;
  onDone: () => void;
}) {
  const [ns, setNs] = useState(nameservers.join('\n'));
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  const run = async (action: string, extra?: Record<string, unknown>) => {
    setBusy(action);
    setMessage('');
    try {
      const res = await fetch('/api/portal/domains/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, serviceId, ...extra }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        setMessage(body.error || 'That domain action did not complete.');
      } else {
        setMessage(body.message || 'NameSilo completed that action.');
        onDone();
      }
    } catch {
      setMessage('That domain action did not complete.');
    }
    setBusy('');
  };

  return (
    <div className="space-y-3 pt-2">
      <p className="text-sm text-text-secondary-v4">
        Lock, nameservers, and transfer codes go to NameSilo. The transfer code is emailed by NameSilo and is never shown here.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={Boolean(busy)} onClick={() => void run('sync')} className="v4-btn-secondary text-xs px-3 py-2 rounded-btn disabled:opacity-50">
          {busy === 'sync' ? 'Syncing' : 'Sync from NameSilo'}
        </button>
        <button
          type="button"
          disabled={!registered || Boolean(busy)}
          onClick={() => void run(locked ? 'unlock' : 'lock')}
          className="v4-btn-secondary text-xs px-3 py-2 rounded-btn disabled:opacity-50"
        >
          {locked ? 'Unlock domain' : 'Lock domain'}
        </button>
        <button
          type="button"
          disabled={!registered || Boolean(busy) || locked === true}
          onClick={() => void run('email-auth-code')}
          className="v4-btn-secondary text-xs px-3 py-2 rounded-btn disabled:opacity-50"
        >
          Email transfer code
        </button>
      </div>
      <label className="block text-xs uppercase tracking-wider text-text-muted-v4 font-semibold">Nameservers</label>
      <textarea
        value={ns}
        onChange={(e) => setNs(e.target.value)}
        rows={3}
        className="w-full rounded-btn bg-ink-surface border border-hairline px-3 py-2 text-sm"
        placeholder={'ns1.example.net\nns2.example.net'}
      />
      <button
        type="button"
        disabled={!registered || Boolean(busy)}
        onClick={() => void run('nameservers', { nameservers: ns.split(/[\s,]+/).filter(Boolean) })}
        className="v4-btn-primary text-xs px-3 py-2 rounded-btn disabled:opacity-50"
      >
        {busy === 'nameservers' ? 'Saving' : 'Save nameservers'}
      </button>
      {message ? <p className="text-sm text-text-secondary-v4">{message}</p> : null}
    </div>
  );
}
