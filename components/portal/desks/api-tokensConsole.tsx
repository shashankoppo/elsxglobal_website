'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { apiErrorMessage } from '@/lib/portal/desk-contract';
import { CUSTOMER_API_SCOPES } from '@/lib/portal/customerApiScopes';
import { useDeskSync } from '@/hooks/use-desk-sync';

const KIND = 'api-tokens';
const inputClass = 'h-8 rounded border border-hairline bg-background px-2 text-sm';

type ApiKeyRow = {
  id: string;
  name?: string;
  key_prefix?: string;
  scopes?: string[];
  is_active?: boolean;
  created_at?: string | null;
  last_used_at?: string | null;
};

export function ApiTokensConsole({ leaf }: { leaf?: string }) {
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const activeLeaf = leaf || 'overview';
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<string[]>(['read']);
  const [revealed, setRevealed] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/portal/api-keys', { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (res.ok) {
      setConnected(true);
      setError(null);
      setKeys(Array.isArray(json?.data?.keys) ? json.data.keys : []);
      setLoading(false);
      return;
    }
    setConnected(false);
    setKeys([]);
    setError(apiErrorMessage(json, 'API keys could not be loaded.'));
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: '/portal/account/api-tokens', onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return keys;
    return keys.filter((row) => [row.name, row.key_prefix, row.id, ...(row.scopes || [])].some((value) => String(value || '').toLowerCase().includes(q)));
  }, [keys, search]);

  if (!service) return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  if (leaf && !leaves.some((item) => item.id === leaf)) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on the API tokens desk." />;
  }

  function toggleScope(scope: string) {
    setScopes((prev) => (prev.includes(scope) ? prev.filter((item) => item !== scope) : [...prev, scope]));
  }

  async function createKey() {
    setBusy(true);
    setRevealed('');
    const res = await fetch('/api/portal/api-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim(), scopes }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The API key was not saved.'));
      return;
    }
    const secret = typeof json?.data?.secret === 'string' ? json.data.secret : '';
    setRevealed(secret);
    setName('');
    if (!secret) setError('The key was saved, but the secret was not returned. Create a new key if you need the secret.');
    else setError(null);
    await load();
  }

  async function rotate(id: string) {
    setBusy(true);
    setRevealed('');
    const res = await fetch('/api/portal/api-keys', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, action: 'rotate' }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The API key was not rotated.'));
      return;
    }
    const secret = typeof json?.data?.secret === 'string' ? json.data.secret : '';
    setRevealed(secret);
    if (!secret) setError('The key was rotated, but the new secret was not returned.');
    await load();
  }

  async function revoke(id: string) {
    setBusy(true);
    const res = await fetch(`/api/portal/api-keys?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) setError(apiErrorMessage(json, 'The API key was not revoked.'));
    await load();
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="API tokens"
        description="API keys are shown once at create or rotate. Later reads omit the secret."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/profile', label: 'Account' },
          { label: 'API tokens' },
        ]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <ProviderStatusBanner
        connected={connected}
        provider="API keys"
        detail={connected ? 'Keys load from the account API-key store. Secrets are omitted after create.' : 'API-key store is unavailable. The desk shows the API-key API error.'}
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Keys" value={loading ? null : keys.length} />
        <HonestMeter label="Active" value={loading ? null : keys.filter((row) => row.is_active !== false).length} />
        <HonestMeter label="Live sync" value={live ? 'connected' : 'reconnecting'} />
      </div>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {revealed ? (
        <div className="rounded border border-signal/30 bg-signal/10 p-4 text-sm">
          <p className="font-semibold">Copy this secret now. It is shown once.</p>
          <p className="mt-2 font-mono break-all text-xs">{revealed}</p>
          <div className="mt-3 flex gap-2">
            <ConsoleBtn onClick={() => void navigator.clipboard.writeText(revealed)}>Copy secret</ConsoleBtn>
            <ConsoleBtn onClick={() => setRevealed('')}>Dismiss</ConsoleBtn>
          </div>
        </div>
      ) : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading API keys…</p> : null}

      {(activeLeaf === 'overview' || activeLeaf === 'records' || activeLeaf === 'settings') && !loading ? (
        <div className="space-y-3 rounded border border-hairline p-4">
          <div className="flex flex-wrap gap-2">
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Key name" className={inputClass} />
            <ConsoleBtn variant="primary" onClick={() => void createKey()} disabled={busy || !connected}>
              Create API key
            </ConsoleBtn>
          </div>
          <div className="flex flex-wrap gap-2">
            {CUSTOMER_API_SCOPES.map((scope) => (
              <label key={scope} className="inline-flex items-center gap-1 rounded border border-hairline px-2 py-1 text-xs">
                <input type="checkbox" checked={scopes.includes(scope)} onChange={() => toggleScope(scope)} />
                {scope}
              </label>
            ))}
          </div>
        </div>
      ) : null}

      {activeLeaf === 'settings' ? (
        <p className="text-sm text-text-secondary-v4">Rotate issues a new secret and invalidates the previous one. Treat the secret like a password.</p>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter API keys" />

      {activeLeaf === 'events' && !loading ? (
        filtered.length === 0 ? (
          <ConsoleEmpty title="No key events" hint="Empty stays empty until a key is created or used." />
        ) : (
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Key</th>
                  <th className="p-2">Scopes</th>
                  <th className="p-2">Created</th>
                  <th className="p-2">Last used</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline">
                    <td className="p-2">{row.name || row.key_prefix || row.id}</td>
                    <td className="p-2">{(row.scopes || []).join(', ') || 'none stored'}</td>
                    <td className="p-2">{row.created_at || 'unknown'}</td>
                    <td className="p-2">{row.last_used_at || 'never'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {(activeLeaf === 'overview' || activeLeaf === 'records' || activeLeaf === 'settings') && !loading ? (
        filtered.length === 0 ? (
          <ConsoleEmpty title="No API keys" hint="Empty stays empty until you create a key. The secret is shown once." />
        ) : (
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">Prefix</th>
                  <th className="p-2">Scopes</th>
                  <th className="p-2">Last used</th>
                  <th className="p-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline">
                    <td className="p-2">{row.name || 'API key'}</td>
                    <td className="p-2 font-mono text-xs">{row.key_prefix || row.id}</td>
                    <td className="p-2">{(row.scopes || []).join(', ') || 'none stored'}</td>
                    <td className="p-2">{row.last_used_at || 'never'}</td>
                    <td className="p-2">
                      <div className="flex gap-2">
                        <ConsoleBtn disabled={busy || !connected} onClick={() => void rotate(row.id)}>
                          Rotate
                        </ConsoleBtn>
                        <ConsoleBtn variant="danger" disabled={busy || !connected} onClick={() => void revoke(row.id)}>
                          Revoke
                        </ConsoleBtn>
                      </div>
                    </td>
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

export default ApiTokensConsole;
