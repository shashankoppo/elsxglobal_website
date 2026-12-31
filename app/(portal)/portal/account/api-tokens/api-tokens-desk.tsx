'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { apiErrorMessage } from '@/lib/portal/desk-contract';
import { CUSTOMER_API_SCOPES } from '@/lib/portal/customerApiScopes';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';

type ApiKeyRow = {
  id: string;
  name?: string;
  key_prefix?: string;
  scopes?: string[];
  is_active?: boolean;
  created_at?: string | null;
  last_used_at?: string | null;
};

const HONESTY = 'API keys are shown once at create or rotate. Later reads omit the secret. Scopes are stored on the key.';

export function ApiTokensDesk({ leaf = 'overview' }: { leaf?: string }) {
  const service = catalogServiceById('api-tokens');
  const leaves = service ? leavesForService(service) : [];
  const known = leaves.some((item) => item.id === leaf);
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<string[]>(['read']);
  const [revealed, setRevealed] = useState('');

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    const res = await fetch('/api/portal/api-keys', { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setKeys([]);
      setError(apiErrorMessage(json, 'API keys could not be loaded.'));
      setLoading(false);
      return;
    }
    setKeys(Array.isArray(json?.data?.keys) ? json.data.keys : []);
    setError('');
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: '/portal/account/api-tokens', onRemoteChange: () => void load({ silent: true }) });

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return keys;
    return keys.filter((row) =>
      [row.name, row.key_prefix, row.id, ...(row.scopes || [])].some((value) => String(value || '').toLowerCase().includes(q)),
    );
  }, [keys, search]);

  function toggleScope(scope: string) {
    setScopes((prev) => (prev.includes(scope) ? prev.filter((item) => item !== scope) : [...prev, scope]));
  }

  async function createKey(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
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
    await load({ silent: true });
  }

  async function rotate(id: string) {
    setBusy(true);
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
    await load({ silent: true });
  }

  async function revoke(id: string) {
    setBusy(true);
    const res = await fetch(`/api/portal/api-keys?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The API key was not revoked.'));
      return;
    }
    await load({ silent: true });
  }

  if (!known) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on the API tokens desk." />;
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="API tokens"
        description={HONESTY}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/profile', label: 'Account' },
          { label: 'API tokens' },
        ]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      <ConsoleStatStrip
        items={[
          { label: 'Keys', value: keys.length },
          { label: 'Active', value: keys.filter((row) => row.is_active !== false).length },
          { label: 'Live sync', value: live ? 'connected' : 'reconnecting', tone: live ? 'good' : 'warn' },
        ]}
      />
      <ProviderStatusBanner connected={!error} provider="API keys" detail="Secrets are shown once at create or rotate. Later reads omit the secret." />
      <HonestMeter label="Keys" value={loading ? null : keys.length} />
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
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

      {(leaf === 'overview' || leaf === 'records' || leaf === 'settings') && !loading ? (
        <form className="space-y-3 rounded border border-hairline p-4" onSubmit={(event) => void createKey(event)}>
          <div className="flex flex-wrap gap-2">
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Key name"
              className="h-8 rounded border border-hairline bg-background px-2 text-sm"
            />
            <ConsoleBtn variant="primary" type="submit" disabled={busy}>Create API key</ConsoleBtn>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold uppercase tracking-wider text-text-muted-v4">Scopes</legend>
            <div className="flex flex-wrap gap-2">
              {CUSTOMER_API_SCOPES.map((scope) => (
                <label key={scope} className="inline-flex items-center gap-1 rounded border border-hairline px-2 py-1 text-xs">
                  <input
                    type="checkbox"
                    checked={scopes.includes(scope)}
                    onChange={() => toggleScope(scope)}
                  />
                  {scope}
                </label>
              ))}
            </div>
          </fieldset>
        </form>
      ) : null}

      {leaf === 'settings' ? (
        <p className="text-sm text-text-secondary-v4">
          Create stores the name, hashed secret, and selected scopes. Rotate issues a new secret and invalidates the previous one. Treat the secret like a password.
        </p>
      ) : null}

      {leaf === 'events' && !loading ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Key activity</h2>
          {keys.length === 0 ? (
            <ConsoleEmpty title="No key events" hint="Empty stays empty until a key is created or used." />
          ) : (
            <div className="console-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Key</th>
                    <th>Scopes</th>
                    <th>Created</th>
                    <th>Last used</th>
                  </tr>
                </thead>
                <tbody>
                  {keys.map((row) => (
                    <tr key={row.id}>
                      <td>{row.name || row.key_prefix || row.id}</td>
                      <td>{(row.scopes || []).join(', ') || 'none stored'}</td>
                      <td>{row.created_at || 'unknown'}</td>
                      <td>{row.last_used_at || 'never'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {(leaf === 'overview' || leaf === 'records') && !loading ? (
        <section className="space-y-2">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter API keys" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No API keys" hint="Empty stays empty until you create a key. The secret is shown once." />
          ) : (
            <div className="console-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Prefix</th>
                    <th>Scopes</th>
                    <th>Last used</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr key={row.id}>
                      <td>{row.name || 'API key'}</td>
                      <td className="font-mono text-xs">{row.key_prefix || row.id}</td>
                      <td>{(row.scopes || []).join(', ') || 'none stored'}</td>
                      <td>{row.last_used_at || 'never'}</td>
                      <td className="whitespace-nowrap">
                        <div className="flex gap-2">
                          <ConsoleBtn disabled={busy} onClick={() => void rotate(row.id)}>Rotate</ConsoleBtn>
                          <ConsoleBtn variant="danger" disabled={busy} onClick={() => void revoke(row.id)}>Revoke</ConsoleBtn>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
