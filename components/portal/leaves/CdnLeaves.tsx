'use client';

import { useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { Field, LeafShell, LeafTable, Unsupported, inputClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';

const HONESTY =
  'Cache policies answer at /c/<name>/ on this deployment. Inventory cacheHitRate and pops are null. Hit rates and PoP maps stay unpublished.';

export function CdnLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/cdn', '/api/cloud/cdn');
  const payload = dataOf(state.payload);
  const policies = asList(payload.policies);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [origin, setOrigin] = useState('');
  const [ttl, setTtl] = useState('3600');

  const filtered = useMemo(
    () => policies.filter((row) => matchesQuery(`${text(row.name)} ${text(row.domain)} ${text(row.originUrl)}`, search)),
    [policies, search],
  );
  const selected = filtered.find((row) => text(row.id) === selectedId) || filtered[0] || null;

  async function createPolicy() {
    state.setBusy(true);
    const result = await sendJson('/api/cloud/cdn', 'POST', {
      action: 'create',
      name: name.trim(),
      domain: domain.trim() || undefined,
      origin_url: origin.trim() || undefined,
      cache_ttl_seconds: Number(ttl) || 3600,
    });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    else state.setNotice(`Policy stored. Cache answers at /c/${name.trim()}/ on this deployment.`);
    await state.load();
  }

  async function updatePolicy() {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson('/api/cloud/cdn', 'POST', {
      action: 'update',
      id: text(selected.id),
      name: text(selected.name),
      domain: domain.trim() || undefined,
      origin_url: origin.trim() || undefined,
      cache_ttl_seconds: Number(ttl) || undefined,
    });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    else state.setNotice(`Policy ${text(selected.name)} updated. /c/${text(selected.name)}/ answers on this deployment.`);
    await state.load();
  }

  async function deletePolicy() {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson(`/api/cloud/cdn?id=${encodeURIComponent(text(selected.id))}`, 'DELETE');
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  async function purge() {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson('/api/cloud/cdn', 'POST', { action: 'purge', id: text(selected.id) });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    else state.setNotice('In-process cache purged for this policy on this deployment.');
    await state.load();
  }

  return (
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
      metrics={[{ label: 'Policies', value: policies.length }]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner
        connected={false}
        provider="edge-cdn"
        detail="The edge-cdn adapter is STATUS later. Stored origins cache at /c/<policy>/ on this deployment."
      />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        <HonestMeter label="Policies" value={state.loading ? null : policies.length} />
        <HonestMeter label="Cache hit rate" value={null} />
        <HonestMeter label="PoPs" value={null} />
      </div>
      <p className="text-xs text-text-muted-v4">
        Single-deployment origin: /c/&lt;policy&gt;/ caches the stored origin here. Inventory pops is null. A global PoP map is not published.
      </p>

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter cache policies">
        <select className={inputClass} value={selected ? text(selected.id) : ''} onChange={(event) => setSelectedId(event.target.value)}>
          {filtered.map((row) => (
            <option key={text(row.id)} value={text(row.id)}>
              {text(row.name)}
            </option>
          ))}
        </select>
      </ConsoleToolbar>

      {leaf === 'rules' || leaf === 'overview' ? (
        <div className="space-y-3">
          <LeafTable
            columns={['Policy', 'Hostname', 'Origin', 'TTL', 'Status', 'Hit rate']}
            rows={filtered.map((row) => ({
              id: text(row.id),
              cells: [
                text(row.name),
                text(row.domain, '—'),
                text(row.originUrl, '—'),
                `${text(row.cacheTtlSeconds, '3600')}s`,
                text(row.inventoryStatusLabel, text(row.inventoryStatus)),
                'Unavailable',
              ],
            }))}
            emptyTitle="No cache policies"
            emptyHint="Create a policy with an origin URL. Path-level cache rules are stored as policy TTL on this desk. Empty stays empty."
          />
          {selected ? (
            <div className="max-w-lg space-y-2 rounded border border-hairline p-3">
              <p className="text-xs text-text-muted-v4">Selected {text(selected.name)}</p>
              <Field label="Hostname">
                <input className={inputClass} value={domain} onChange={(event) => setDomain(event.target.value)} />
              </Field>
              <Field label="Origin URL">
                <input className={inputClass} value={origin} onChange={(event) => setOrigin(event.target.value)} />
              </Field>
              <Field label="TTL seconds">
                <input className={inputClass} value={ttl} onChange={(event) => setTtl(event.target.value)} />
              </Field>
              <div className="flex flex-wrap gap-2">
                <ConsoleBtn variant="primary" disabled={state.busy} onClick={() => void updatePolicy()}>
                  Save policy rule
                </ConsoleBtn>
                <a
                  href={`/c/${encodeURIComponent(text(selected.name))}/`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center rounded-lg border border-hairline px-3 py-1.5 text-xs text-signal"
                >
                  Open /c/{text(selected.name)}/
                </a>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {leaf === 'purge' ? (
        <div className="space-y-3">
          <p className="text-sm text-text-secondary-v4">Purge clears the in-process cache for the selected policy on this deployment.</p>
          <ConsoleBtn variant="primary" disabled={!selected || state.busy} onClick={() => void purge()}>
            Purge selected policy
          </ConsoleBtn>
          <LeafTable
            columns={['Policy', 'Hostname', 'TTL']}
            rows={filtered.map((row) => ({
              id: text(row.id),
              cells: [text(row.name), text(row.domain, '—'), `${text(row.cacheTtlSeconds, '3600')}s`],
            }))}
            emptyTitle="No policies to purge"
            emptyHint="Create a cache policy first."
          />
        </div>
      ) : null}

      {leaf === 'settings' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <LeafTable
            columns={['Policy', 'Status']}
            rows={filtered.map((row) => ({
              id: text(row.id),
              cells: [text(row.name), text(row.inventoryStatusLabel, text(row.inventoryStatus))],
            }))}
            emptyTitle="No cache policies"
            emptyHint="Create a policy to cache a public origin on this deployment."
          />
          <div className="space-y-2 rounded border border-hairline p-3">
            <Field label="Name">
              <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Hostname">
              <input className={inputClass} value={domain} onChange={(event) => setDomain(event.target.value)} />
            </Field>
            <Field label="Origin URL">
              <input className={inputClass} value={origin} onChange={(event) => setOrigin(event.target.value)} placeholder="https://origin.example.com" />
            </Field>
            <Field label="TTL seconds">
              <input className={inputClass} value={ttl} onChange={(event) => setTtl(event.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <ConsoleBtn variant="primary" disabled={state.busy || !name.trim()} onClick={() => void createPolicy()}>
                Create policy
              </ConsoleBtn>
              {selected ? (
                <ConsoleBtn variant="danger" disabled={state.busy} onClick={() => void deletePolicy()}>
                  Delete
                </ConsoleBtn>
              ) : null}
            </div>
            <Unsupported
              title="Fleet analytics stay unpublished"
              hint="GET /api/cloud/cdn?action=metrics is refused. cacheHitRate and pops stay null until a cache adapter is attached."
            />
          </div>
        </div>
      ) : null}
    </LeafShell>
  );
}
