'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { PERSONA_SURFACES } from '@/lib/iam/personas';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { deskCommsById } from '@/lib/portal/desk-comms';

const ACCESS_PLAN = deskCommsById('access-settings');

type Who = {
  email?: string;
  staffRole?: string;
  entities?: Array<{ entityType: string; entityId: string; role: string; source: string }>;
  pamGrants?: Array<{ id: string; action: string; status: string; expires_at: string | null }>;
};

export default function AccessPage() {
  const [who, setWho] = useState<Who | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/iam/whoami', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWho(null);
        setError(typeof json.error === 'string' ? json.error : json.error?.message || 'Could not load access');
        return;
      }
      setError('');
      setWho(json);
    } catch (err) {
      setWho(null);
      setError(err instanceof Error ? err.message : 'Could not load access');
    } finally {
      setLoading(false);
    }
  }, []);

  const { live } = useDeskSync({
    path: '/portal/access',
    onRemoteChange: () => void load(true),
  });

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <p className="text-sm text-red-400">{error}</p>;
  if (loading || !who) return <p className="text-sm text-muted-foreground">Loading access…</p>;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Access</h1>
        <p className="text-sm text-muted-foreground mt-2">
          {who.email}. Staff rights come from app_metadata on the server identity record. Entity access below is what you can see or operate.
          {ACCESS_PLAN?.honesty ? ` ${ACCESS_PLAN.honesty}` : ''}
          {' '}Live sync {live ? 'connected' : 'reconnecting'}.
        </p>
      </div>
      <section className="rounded border border-border p-4">
        <h2 className="text-sm font-semibold mb-2">Staff role</h2>
        <p className="font-mono text-sm">{who.staffRole || 'none'}</p>
      </section>
      <section className="rounded border border-border p-4 space-y-2">
        <h2 className="text-sm font-semibold">Entities</h2>
        {(who.entities || []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No entity access is recorded on this account.</p>
        ) : (
          (who.entities || []).map((e) => (
            <p key={`${e.source}-${e.entityType}-${e.entityId}-${e.role}`} className="text-sm">
              {e.entityType}:{e.entityId} · {e.role} · {e.source}
            </p>
          ))
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Who can manage what</h2>
        {PERSONA_SURFACES.map((p) => (
          <article key={p.id} className="rounded border border-border p-4 space-y-1">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">{p.title}</h3>
              <Link href={p.home} className="text-xs text-signal">{p.home}</Link>
            </div>
            <p className="text-xs text-muted-foreground">Can: {p.can.join(' · ')}</p>
            <p className="text-xs text-muted-foreground">Not built: {p.missing.join(' · ')}</p>
          </article>
        ))}
      </section>
      <section className="rounded border border-border p-4 space-y-2">
        <h2 className="text-sm font-semibold">Privileged grants</h2>
        {(who.pamGrants || []).length === 0 && (
          <p className="text-sm text-muted-foreground">No privileged elevation. Destructive staff actions need a time-boxed grant.</p>
        )}
        {(who.pamGrants || []).map((g) => (
          <p key={g.id} className="text-sm font-mono">
            {g.action} · {g.status} · {g.expires_at || 'no expiry'}
          </p>
        ))}
      </section>
    </div>
  );
}
