'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { deskContractById } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  aiStorageRuntimeGet,
  aiStorageRuntimePost,
  asList,
  asRecord,
  catalogAction,
  dataOf,
  deleteCatalog,
  formatWhen,
  listCatalog,
  matchesQuery,
  metaText,
  saveCatalogFields,
  text,
  type CatalogEvent,
  type CatalogResource,
} from '@/lib/portal/desks/ai-storage-http';

const KIND = 'secrets';
const PATH = '/portal/desk/secrets';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm';

type SecretVersion = { version: string; hashPrefix: string; createdAt: string };

export function SecretsConsole({ leaf }: { leaf?: string }) {
  const contract = deskContractById(KIND);
  const activeLeaf = leaf || 'overview';
  const [rows, setRows] = useState<CatalogResource[]>([]);
  const [events, setEvents] = useState<CatalogEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [environment, setEnvironment] = useState('production');
  const [version, setVersion] = useState('1');
  const [value, setValue] = useState('');
  const [versions, setVersions] = useState<SecretVersion[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    const catalog = await listCatalog(KIND);
    setRows(catalog.rows);
    setError(catalog.error);
    setSelectedId((prev) => (prev && catalog.rows.some((row) => row.id === prev) ? prev : catalog.rows[0]?.id || null));
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: PATH, onRemoteChange: () => void load() });
  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(
    () => rows.filter((row) => matchesQuery(`${row.name} ${row.environment || ''} ${row.status}`, search)),
    [rows, search],
  );
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setEnvironment(selected.environment || 'production');
    setVersion(metaText(selected.metadata, 'version', '1'));
    setValue('');
    void aiStorageRuntimeGet('secrets', selected.id).then((runtime) => {
      if (!runtime.ok) {
        const fallbackHash = metaText(selected.metadata, 'hash');
        setVersions(fallbackHash ? [{ version: metaText(selected.metadata, 'version', '1'), hashPrefix: `${fallbackHash.slice(0, 12)}…`, createdAt: selected.updated_at || '' }] : []);
        return;
      }
      const resource = asRecord(dataOf(runtime.json).resource);
      const listed = asList(asRecord(resource.metadata).versions).map((row) => ({
        version: text(row.version, '1'),
        hashPrefix: text(row.hashPrefix),
        createdAt: text(row.createdAt),
      }));
      setVersions(listed);
    });
  }, [selected]);

  useEffect(() => {
    if (activeLeaf !== 'metrics' || !selected) return;
    void catalogAction(KIND, selected.id, 'logs').then((result) => {
      if (result.error) setError(result.error);
      setEvents(result.events);
    });
  }, [activeLeaf, selected]);

  async function create() {
    if (!name.trim() || !value) return;
    setBusy(true);
    const stored = await aiStorageRuntimePost({
      product: 'secrets',
      action: 'store',
      name: name.trim(),
      environment,
      version,
      value,
    });
    setValue('');
    setBusy(false);
    if (!stored.ok) setError(stored.error);
    else {
      setName('');
      setNotice('Secret stored. The value will not be shown again.');
      await load();
    }
  }

  async function saveSettings() {
    if (!selected) return;
    setBusy(true);
    const saved = await saveCatalogFields(KIND, selected.id, { environment });
    setBusy(false);
    if (saved.error) setError(saved.error);
    else setNotice('Secret settings saved. The value stays write-only.');
    await load();
  }

  async function rotate() {
    if (!selected || !value) return;
    if (!window.confirm(`Rotate ${selected.name}? A new hash is stored. The plaintext is not kept.`)) return;
    setBusy(true);
    const rotated = await aiStorageRuntimePost({
      product: 'secrets',
      action: 'rotate',
      id: selected.id,
      value,
    });
    setValue('');
    setBusy(false);
    if (!rotated.ok) setError(rotated.error);
    else setNotice('Secret rotated. The new value will not be shown again.');
    await load();
  }

  async function remove(row: CatalogResource) {
    if (!window.confirm(`Revoke secret ${row.name}?`)) return;
    const deleted = await deleteCatalog(row.id);
    if (deleted.error) setError(deleted.error);
    await load();
  }

  if (!contract) return <ConsoleEmpty title="Unknown desk" hint="Secrets Store is not on this portal." />;

  return (
    <div className="space-y-4">
      <ConsolePageHeader title={contract.label} description={contract.summary} breadcrumbs={[{ href: '/portal', label: 'Portal' }, { href: `/portal/hub/${contract.group}`, label: contract.group }, { label: contract.label }]} actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>} />
      <ProviderStatusBanner connected provider="Write-only secret store" detail="Named secrets stay on this account. Values are hashed on save. After save this desk lists versions, never plaintext." />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Secrets" value={loading ? null : rows.length} />
        <HonestMeter label="Selected version" value={selected ? metaText(selected.metadata, 'version', '1') : null} />
        <HonestMeter label="Value" value={selected ? 'write-only' : null} />
        <HonestMeter label="Versions" value={selected ? versions.length : null} />
      </div>
      <ConsoleTabs items={contract.leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}

      {activeLeaf === 'overview' ? (
        <div className="space-y-3 rounded border border-hairline p-3">
          <p className="text-sm font-medium">Store secret</p>
          <p className="text-xs text-text-muted-v4">The value is sent once. After save this desk never lists or redisplays it.</p>
          <div className="grid gap-2 md:grid-cols-2">
            <label className="grid gap-1 text-xs text-text-muted-v4">Name<input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Environment<input className={inputClass} value={environment} onChange={(e) => setEnvironment(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Version<input className={inputClass} value={version} onChange={(e) => setVersion(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Secret value<input className={inputClass} type="password" autoComplete="new-password" value={value} onChange={(e) => setValue(e.target.value)} /></label>
          </div>
          <ConsoleBtn variant="primary" disabled={busy || !name.trim() || !value} onClick={() => void create()}>Store secret</ConsoleBtn>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search secrets" />
      {!loading && filtered.length === 0 ? <ConsoleEmpty title="No secrets" hint="Store a named secret. Empty stays empty until a write succeeds." /> : null}

      {filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4"><tr><th className="p-2">Name</th><th className="p-2">Version</th><th className="p-2">Updated</th><th className="p-2">Status</th></tr></thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td className="p-2 font-medium">{row.name}</td>
                    <td className="p-2">{metaText(row.metadata, 'version', '1')}</td>
                    <td className="p-2">{formatWhen(row.updated_at)}</td>
                    <td className="p-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              <p className="text-xs text-text-muted-v4">Secret value is write-only after save.</p>
              {(activeLeaf === 'objects' || activeLeaf === 'versions' || activeLeaf === 'settings' || activeLeaf === 'overview') ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">Environment<input className={inputClass} value={environment} onChange={(e) => setEnvironment(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveSettings()}>Save settings</ConsoleBtn>
                  <label className="grid gap-1 text-xs text-text-muted-v4">Replacement value<input className={inputClass} type="password" autoComplete="new-password" value={value} onChange={(e) => setValue(e.target.value)} /></label>
                  <ConsoleBtn disabled={busy || !value} onClick={() => void rotate()}>Rotate secret</ConsoleBtn>
                  <p className="text-xs font-medium">Version list</p>
                  {versions.length === 0 ? <ConsoleEmpty title="No versions listed" hint="Versions appear after a hashed write." /> : (
                    <ul className="text-xs text-text-secondary-v4">
                      {versions.map((item) => (
                        <li key={`${item.version}-${item.createdAt}`}>v{item.version} · {item.hashPrefix || 'hash stored'} · {formatWhen(item.createdAt)}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
              <p className="text-[11px] text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'}</p>
              <ConsoleBtn variant="danger" onClick={() => void remove(selected)}>Revoke</ConsoleBtn>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeLeaf === 'metrics' ? (
        <div className="space-y-2">
          {events.length === 0 ? <ConsoleEmpty title="No events yet" hint="Secret events never include the stored value." /> : events.map((event, index) => (
            <div key={event.id || String(index)} className="rounded border border-hairline p-3 text-sm">
              {(event.action || 'event') + ' · ' + (event.outcome || event.detail || '')}
              <span className="block text-xs text-text-muted-v4">{event.created_at}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default SecretsConsole;
