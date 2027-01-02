'use client';

import { useEffect, useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { Field, LeafShell, LeafTable, inputClass, areaClass } from '@/components/portal/leaves/LeafShell';
import { asList, asRecord, dataOf, getJson, matchesQuery, sendJson, text } from '@/lib/portal/desks/ai-storage-http';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';
import { useLeafGatewayConfirm, withGatewayOptions } from '@/components/portal/leaves/LeafGatewayConfirm';

const HONESTY = 'Keys stay in the platform store on this deployment.';

export function KvLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/kv', '/api/cloud/kv');
  const payload = dataOf(state.payload);
  const namespaces = asList(payload.namespaces);
  const stats = asRecord(payload.stats);
  const backend = asRecord(payload.backend);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState('');
  const [nsName, setNsName] = useState('');
  const [description, setDescription] = useState('');
  const [prefix, setPrefix] = useState('');
  const [keyName, setKeyName] = useState('');
  const [value, setValue] = useState('');
  const [ttl, setTtl] = useState('');
  const [entries, setEntries] = useState<Record<string, unknown>[]>([]);
  const gateway = useLeafGatewayConfirm({ onSettled: () => state.load() });

  const filtered = useMemo(
    () => namespaces.filter((row) => matchesQuery(`${text(row.name)} ${text(row.description)}`, search)),
    [namespaces, search],
  );
  const active = filtered.find((row) => text(row.id) === selected || text(row.name) === selected) || filtered[0] || null;

  useEffect(() => {
    if (active) void loadKeys(text(active.id));
    // Load keys for the selected namespace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active ? text(active.id) : '', state.loading]);

  async function loadKeys(namespaceId: string, nextPrefix = prefix) {
    const result = await getJson(
      `/api/cloud/kv?namespace=${encodeURIComponent(namespaceId)}${nextPrefix ? `&prefix=${encodeURIComponent(nextPrefix)}` : ''}`,
    );
    if (!result.ok) {
      state.setError(result.error);
      setEntries([]);
      return;
    }
    setEntries(asList(dataOf(result.json).entries));
  }

  async function createNamespace(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/kv',
      'POST',
      withGatewayOptions(
        {
          action: 'create_namespace',
          name: nsName.trim(),
          description: description.trim() || undefined,
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => createNamespace(next))) return;
    if (!result.ok) state.setError(result.status === 402 ? result.error || 'Purchase the KV plan before creating a namespace.' : result.error);
    else {
      setNsName('');
      setDescription('');
      state.setNotice('Namespace created.');
    }
    await state.load();
  }

  async function putKey(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!active) return;
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/kv',
      'POST',
      withGatewayOptions(
        {
          action: 'put',
          namespaceId: text(active.id),
          key: keyName.trim(),
          value,
          ttlSeconds: ttl.trim() ? Number(ttl) : undefined,
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => putKey(next))) return;
    if (!result.ok) state.setError(result.status === 402 ? result.error || 'Purchase the KV plan before writing keys.' : result.error);
    else state.setNotice(`Saved ${keyName.trim()}.`);
    await loadKeys(text(active.id));
    await state.load();
  }

  async function deleteKey(key: string, tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!active) return;
    if (!tokens && !window.confirm(`Delete key ${key}?`)) return;
    const result = await sendJson(
      `/api/cloud/kv?namespace=${encodeURIComponent(text(active.id))}&key=${encodeURIComponent(key)}`,
      'DELETE',
      withGatewayOptions({}, tokens),
    );
    if (gateway.capture(result.json, (next) => deleteKey(key, next))) return;
    if (!result.ok) state.setError(result.status === 402 ? result.error || 'Purchase the KV plan before deleting keys.' : result.error);
    else state.setNotice(`Deleted ${key}.`);
    await loadKeys(text(active.id));
  }

  async function deleteNamespace(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!active) return;
    if (!tokens && !window.confirm('Delete this KV namespace?')) return;
    const result = await sendJson(
      `/api/cloud/kv?namespace=${encodeURIComponent(text(active.id))}`,
      'DELETE',
      withGatewayOptions({}, tokens),
    );
    if (gateway.capture(result.json, (next) => deleteNamespace(next))) return;
    if (!result.ok) state.setError(result.status === 402 ? result.error || 'Purchase the KV plan before deleting a namespace.' : result.error);
    await state.load();
  }

  return (
    <>
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      refreshing={state.refreshing}
      hasData={state.hasData}
      error={state.error}
      notice={state.notice}
      honesty={HONESTY}
      metrics={[
        { label: 'Namespaces', value: text(stats.totalNamespaces, String(namespaces.length)) },
        { label: 'Keys', value: text(stats.totalKeys, '0') },
        { label: 'Size', value: text(stats.totalSizeLabel, '0 B') },
      ]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner
        connected={/valkey|redis/i.test(text(backend.title))}
        provider="Key-value adapter"
        detail={text(backend.detail, HONESTY)}
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Namespaces" value={state.loading ? null : text(stats.totalNamespaces, String(namespaces.length))} />
        <HonestMeter label="Keys" value={state.loading ? null : text(stats.totalKeys, '0')} />
        <HonestMeter label="Stored" value={state.loading ? null : text(stats.totalSizeLabel, '0 B')} />
      </div>

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter namespaces">
        <select
          className={inputClass}
          value={active ? text(active.id) : ''}
          onChange={(event) => {
            setSelected(event.target.value);
            void loadKeys(event.target.value);
          }}
        >
          {filtered.map((row) => (
            <option key={text(row.id)} value={text(row.id)}>
              {text(row.name)}
            </option>
          ))}
        </select>
      </ConsoleToolbar>

      {leaf === 'overview' ? (
        <div className="space-y-2">
          <p className="text-xs text-text-secondary-v4">Create a namespace on Settings, then put keys on Objects.</p>
          <LeafTable
            columns={['Namespace', 'Keys', 'Size']}
            rows={filtered.map((row) => ({
              id: text(row.id),
              cells: [text(row.name), text(row.entryCount, '0'), text(row.sizeLabel, text(row.sizeBytes, '0'))],
            }))}
            emptyTitle="No namespaces"
            emptyHint="Create a namespace before putting keys."
          />
        </div>
      ) : null}

      {leaf === 'objects' || leaf === 'keys' ? (
        <div className="space-y-3">
          <div className="grid gap-2 md:grid-cols-2">
            <Field label="Prefix">
              <input
                className={inputClass}
                value={prefix}
                onChange={(event) => setPrefix(event.target.value)}
                onBlur={() => active && void loadKeys(text(active.id), prefix)}
              />
            </Field>
            <Field label="Key">
              <input className={inputClass} value={keyName} onChange={(event) => setKeyName(event.target.value)} />
            </Field>
            <Field label="TTL seconds">
              <input className={inputClass} value={ttl} onChange={(event) => setTtl(event.target.value)} />
            </Field>
          </div>
          <Field label="Value">
            <textarea className={areaClass} value={value} onChange={(event) => setValue(event.target.value)} />
          </Field>
          <ConsoleBtn variant="primary" disabled={!active || !keyName.trim() || state.busy} onClick={() => void putKey()}>
            Put key
          </ConsoleBtn>
          <LeafTable
            columns={['Key', 'Preview', 'TTL', 'Updated', '']}
            rows={entries
              .filter((row) => matchesQuery(`${text(row.key)} ${text(row.preview)}`, search))
              .map((row) => ({
                id: text(row.key),
                cells: [
                  text(row.key),
                  text(row.preview, text(row.value)),
                  text(row.ttlSeconds, '—'),
                  text(row.updatedAt),
                  <ConsoleBtn key={text(row.key)} variant="danger" onClick={() => void deleteKey(text(row.key))}>
                    Delete
                  </ConsoleBtn>,
                ],
              }))}
            emptyTitle="No keys in this namespace"
            emptyHint="Put a key to store it on this account."
          />
        </div>
      ) : null}

      {leaf === 'metrics' ? (
        <LeafTable
          columns={['Namespace', 'Keys', 'Size']}
          rows={filtered.map((row) => ({
            id: text(row.id),
            cells: [text(row.name), text(row.entryCount, '0'), text(row.sizeLabel, text(row.sizeBytes, '0'))],
          }))}
          emptyTitle="No namespace meters"
          emptyHint="Create a namespace to record key counts."
        />
      ) : null}

      {leaf === 'settings' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <LeafTable
            columns={['Namespace', 'Description', 'Keys']}
            rows={filtered.map((row) => ({
              id: text(row.id),
              cells: [text(row.name), text(row.description, '—'), text(row.entryCount, '0')],
            }))}
            emptyTitle="No namespaces"
            emptyHint="Create a namespace before putting keys."
          />
          <div className="space-y-2 rounded border border-hairline p-3">
            <Field label="Namespace name">
              <input className={inputClass} value={nsName} onChange={(event) => setNsName(event.target.value)} />
            </Field>
            <Field label="Description">
              <input className={inputClass} value={description} onChange={(event) => setDescription(event.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <ConsoleBtn variant="primary" disabled={state.busy || !nsName.trim()} onClick={() => void createNamespace()}>
                Create namespace
              </ConsoleBtn>
              {active ? (
                <ConsoleBtn
                  variant="danger"
                  disabled={state.busy}
                  onClick={() => void deleteNamespace()}
                >
                  Delete namespace
                </ConsoleBtn>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </LeafShell>
    {gateway.modal}
    </>
  );
}
