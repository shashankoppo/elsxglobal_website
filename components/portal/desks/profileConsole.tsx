'use client';

import { useCallback, useEffect, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { apiErrorMessage } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';

const KIND = 'profile';
const inputClass = 'h-8 rounded border border-hairline bg-background px-2 text-sm';

type Profile = { display_name: string; phone: string; country: string; company: string; gstin: string };
type KeyRow = { id: string; name?: string; key_prefix?: string; last_used_at?: string | null };

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function ProfileConsole({ leaf }: { leaf?: string }) {
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const activeLeaf = leaf || 'overview';
  const [profile, setProfile] = useState<Profile>({ display_name: '', phone: '', country: '', company: '', gstin: '' });
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/portal/profile', { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (res.ok) {
      const row = json?.data?.profile || {};
      setConnected(true);
      setError(null);
      setProfile({
        display_name: text(row.display_name),
        phone: text(row.phone),
        country: text(row.country),
        company: text(row.company),
        gstin: text(row.gstin),
      });
    } else {
      setConnected(false);
      setError(apiErrorMessage(json, 'Profile could not be loaded.'));
    }
    const keysRes = await fetch('/api/portal/api-keys', { cache: 'no-store' });
    const keysJson = await keysRes.json().catch(() => null);
    setKeys(keysRes.ok && Array.isArray(keysJson?.data?.keys) ? keysJson.data.keys : []);
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: '/portal/profile', onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  if (!service) return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  if (leaf && !leaves.some((item) => item.id === leaf)) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on this desk." />;
  }

  async function save() {
    setBusy(true);
    setNotice(null);
    const res = await fetch('/api/portal/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The profile was not saved.'));
      return;
    }
    setError(null);
    setNotice('Profile saved.');
    await load();
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Profile"
        description="Account profile fields stay on the signed-in user."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/profile', label: 'Profile' },
        ]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <ProviderStatusBanner
        connected={connected}
        provider="Profile store"
        detail={connected ? 'Profile fields load from the account profile API.' : 'Profile API is unavailable. The desk shows the profile API error.'}
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Display name" value={loading ? null : profile.display_name || null} />
        <HonestMeter label="API keys" value={loading ? null : keys.length} />
        <HonestMeter label="Live sync" value={live ? 'connected' : 'reconnecting'} />
      </div>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {notice ? <p className="text-sm text-good">{notice}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading profile…</p> : null}

      {(activeLeaf === 'overview' || activeLeaf === 'records' || activeLeaf === 'settings') && !loading ? (
        <div className="max-w-lg space-y-2 rounded border border-hairline p-3">
          {(
            [
              ['display_name', 'Display name'],
              ['phone', 'Phone'],
              ['country', 'Country'],
              ['company', 'Company'],
              ['gstin', 'GSTIN'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="grid gap-1 text-xs text-text-muted-v4">
              {label}
              <input
                className={inputClass}
                value={profile[key]}
                onChange={(event) => setProfile((prev) => ({ ...prev, [key]: key === 'gstin' ? event.target.value.toUpperCase() : event.target.value }))}
              />
            </label>
          ))}
          <ConsoleBtn variant="primary" disabled={busy} onClick={() => void save()}>
            Save profile
          </ConsoleBtn>
        </div>
      ) : null}

      {activeLeaf === 'events' ? (
        keys.length === 0 ? (
          <ConsoleEmpty title="No API keys" hint="Key prefixes appear here after a key is created. Secrets are omitted." />
        ) : (
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">Prefix</th>
                  <th className="p-2">Last used</th>
                </tr>
              </thead>
              <tbody>
                {keys.map((row) => (
                  <tr key={row.id} className="border-t border-hairline">
                    <td className="p-2">{row.name || 'API key'}</td>
                    <td className="p-2 font-mono text-xs">{row.key_prefix || '—'}</td>
                    <td className="p-2">{row.last_used_at || 'never'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}
    </div>
  );
}

export default ProfileConsole;
