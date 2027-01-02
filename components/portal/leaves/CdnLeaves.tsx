'use client';

import { useEffect, useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { Field, LeafShell, LeafTable, Unsupported, inputClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useLeafGatewayConfirm, withGatewayOptions } from '@/components/portal/leaves/LeafGatewayConfirm';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';
import { sanitizeCacheTtl, sanitizeOriginUrl, sanitizePolicyDomain, sanitizePolicyName } from '@/lib/cdn/inventory';

const HONESTY =
  'Cache policies answer at /c/<name>/ on this deployment. Inventory cacheHitRate and pops are null. Hit rates and PoP maps stay unpublished.';

const KNOWN_LEAVES = new Set(['overview', 'policies', 'rules', 'purge', 'settings']);

type Tokens = { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string };

function statusOf(row: Record<string, unknown> | null) {
  return text(row?.inventoryStatus, text(row?.status, 'draft'));
}

export function CdnLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/cdn', '/api/cloud/cdn');
  const payload = dataOf(state.payload);
  const policies = asList(payload.policies);
  const gateway = useLeafGatewayConfirm({ onSettled: () => state.load() });
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [createName, setCreateName] = useState('');
  const [createDomain, setCreateDomain] = useState('');
  const [createOrigin, setCreateOrigin] = useState('');
  const [createTtl, setCreateTtl] = useState('3600');
  const [domain, setDomain] = useState('');
  const [origin, setOrigin] = useState('');
  const [ttl, setTtl] = useState('3600');
  const [formError, setFormError] = useState('');

  const filtered = useMemo(
    () => policies.filter((row) => matchesQuery(`${text(row.name)} ${text(row.domain)} ${text(row.originUrl)}`, search)),
    [policies, search],
  );
  const selected = filtered.find((row) => text(row.id) === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) {
      setDomain('');
      setOrigin('');
      setTtl('3600');
      return;
    }
    setDomain(text(selected.domain));
    setOrigin(text(selected.originUrl));
    setTtl(text(selected.cacheTtlSeconds, '3600'));
  }, [selected]);

  function readPolicyFields(source: { domain: string; origin: string; ttl: string }) {
    const nextDomain = sanitizePolicyDomain(source.domain);
    if (nextDomain === null) {
      setFormError('Hostname must look like app.example.com, or be left blank.');
      return null;
    }
    const nextOrigin = sanitizeOriginUrl(source.origin);
    if (nextOrigin === null) {
      setFormError('Origin URL must be an http or https address, or be left blank.');
      return null;
    }
    const nextTtl = sanitizeCacheTtl(source.ttl);
    if (nextTtl === null || nextTtl === undefined) {
      setFormError('Cache TTL must be a whole number between 60 and 86400.');
      return null;
    }
    setFormError('');
    return { domain: nextDomain || '', originUrl: nextOrigin || '', cacheTtlSeconds: nextTtl };
  }

  async function createPolicy(tokens?: Tokens) {
    const nextName = sanitizePolicyName(createName);
    if (!nextName) {
      setFormError('Policy name must be 2–80 characters.');
      return;
    }
    const fields = readPolicyFields({ domain: createDomain, origin: createOrigin, ttl: createTtl });
    if (!fields) return;
    state.setBusy(true);
    state.setError(null);
    const result = await sendJson(
      '/api/cloud/cdn',
      'POST',
      withGatewayOptions(
        {
          action: 'create',
          name: nextName,
          domain: fields.domain || undefined,
          origin_url: fields.originUrl || undefined,
          cache_ttl_seconds: fields.cacheTtlSeconds,
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => createPolicy(next))) return;
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    const created = dataOf(result.json).policy as Record<string, unknown> | undefined;
    if (created?.id) setSelectedId(text(created.id));
    setCreateName('');
    setCreateDomain('');
    setCreateOrigin('');
    setCreateTtl('3600');
    state.setNotice(`Policy stored. Cache answers at /c/${nextName}/ on this deployment.`);
    await state.load();
  }

  async function updatePolicy(
    patch: { domain?: string; originUrl?: string; cacheTtlSeconds?: number; status?: string },
    tokens?: Tokens,
  ) {
    if (!selected) return;
    const fields =
      patch.domain !== undefined || patch.originUrl !== undefined || patch.cacheTtlSeconds !== undefined
        ? readPolicyFields({ domain, origin, ttl })
        : null;
    if ((patch.domain !== undefined || patch.originUrl !== undefined || patch.cacheTtlSeconds !== undefined) && !fields) return;
    state.setBusy(true);
    state.setError(null);
    const result = await sendJson(
      '/api/cloud/cdn',
      'POST',
      withGatewayOptions(
        {
          action: 'update',
          id: text(selected.id),
          name: text(selected.name),
          domain: fields ? fields.domain : text(selected.domain) || undefined,
          origin_url: fields ? fields.originUrl : text(selected.originUrl) || undefined,
          cache_ttl_seconds: fields ? fields.cacheTtlSeconds : Number(text(selected.cacheTtlSeconds, '3600')),
          status: patch.status,
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => updatePolicy(patch, next))) return;
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    state.setNotice(`Policy ${text(selected.name)} updated. /c/${text(selected.name)}/ answers on this deployment.`);
    await state.load();
  }

  async function deletePolicy(tokens?: Tokens) {
    if (!selected) return;
    if (!tokens?.confirmationToken && !tokens?.stepUpAuthToken) {
      if (!window.confirm(`Delete cache policy ${text(selected.name)}?`)) return;
    }
    state.setBusy(true);
    state.setError(null);
    const result = await sendJson(
      `/api/cloud/cdn?id=${encodeURIComponent(text(selected.id))}`,
      'DELETE',
      withGatewayOptions({}, tokens),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => deletePolicy(next))) return;
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    state.setNotice('Cache policy deleted. Empty stays empty.');
    setSelectedId('');
    await state.load();
  }

  async function purge(tokens?: Tokens) {
    if (!selected) return;
    state.setBusy(true);
    state.setError(null);
    const result = await sendJson('/api/cloud/cdn', 'POST', withGatewayOptions({ action: 'purge', id: text(selected.id) }, tokens));
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => purge(next))) return;
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    state.setNotice('In-process cache purged for this policy on this deployment.');
    await state.load();
  }

  const createForm = (
    <div className="max-w-lg space-y-2 rounded border border-hairline p-3">
      <p className="text-xs font-semibold text-text-primary-v4">Create cache policy</p>
      <p className="text-[11px] text-text-muted-v4">Stores origin and TTL. Cache answers at /c/&lt;name&gt;/ on this deployment.</p>
      {formError ? <p className="text-xs text-bad">{formError}</p> : null}
      <Field label="Name">
        <input className={inputClass} value={createName} onChange={(event) => setCreateName(event.target.value)} placeholder="marketing-cache" />
      </Field>
      <Field label="Hostname">
        <input className={inputClass} value={createDomain} onChange={(event) => setCreateDomain(event.target.value)} placeholder="app.example.com" />
      </Field>
      <Field label="Origin URL">
        <input className={inputClass} value={createOrigin} onChange={(event) => setCreateOrigin(event.target.value)} placeholder="https://origin.example.com" />
      </Field>
      <Field label="TTL seconds">
        <input className={inputClass} value={createTtl} onChange={(event) => setCreateTtl(event.target.value)} />
      </Field>
      <ConsoleBtn variant="primary" disabled={state.busy || !createName.trim()} onClick={() => void createPolicy()}>
        {state.busy ? 'Saving…' : 'Create policy'}
      </ConsoleBtn>
    </div>
  );

  const picker = (
    <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter cache policies">
      <select className={inputClass} value={selected ? text(selected.id) : ''} onChange={(event) => setSelectedId(event.target.value)}>
        {filtered.length === 0 ? <option value="">No policies</option> : null}
        {filtered.map((row) => (
          <option key={text(row.id)} value={text(row.id)}>
            {text(row.name)}
          </option>
        ))}
      </select>
    </ConsoleToolbar>
  );

  const selectedActions = selected ? (
    <div className="flex flex-wrap gap-2">
      {statusOf(selected) === 'disabled' ? (
        <ConsoleBtn variant="primary" disabled={state.busy} onClick={() => void updatePolicy({ status: 'draft' })}>
          Enable
        </ConsoleBtn>
      ) : (
        <ConsoleBtn disabled={state.busy} onClick={() => void updatePolicy({ status: 'disabled' })}>
          Disable
        </ConsoleBtn>
      )}
      <a
        href={`/c/${encodeURIComponent(text(selected.name))}/`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center rounded-lg border border-hairline px-3 py-1.5 text-xs text-signal"
      >
        Open /c/{text(selected.name)}/
      </a>
      <ConsoleBtn variant="danger" disabled={state.busy} onClick={() => void deletePolicy()}>
        Delete
      </ConsoleBtn>
    </div>
  ) : null;

  return (
    <>
      {gateway.modal}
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
          { label: 'Policies', value: state.hasData ? policies.length : '…' },
          { label: 'Disabled', value: state.hasData ? policies.filter((row) => statusOf(row) === 'disabled').length : '…' },
        ]}
        onRefresh={() => void state.load()}
      >
        <ProviderStatusBanner
          connected={false}
          provider="cache-origin"
          detail="Stored origins cache at /c/<policy>/ on this deployment. Hit rates and a PoP map stay unpublished."
        />
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          <HonestMeter label="Policies" value={state.hasData ? policies.length : null} />
          <HonestMeter label="Cache hit rate" value={null} />
          <HonestMeter label="PoPs" value={null} />
        </div>
        <p className="text-xs text-text-muted-v4">
          Single-deployment origin: /c/&lt;policy&gt;/ caches the stored origin here. Inventory pops is null. A global PoP map is not published.
        </p>

        {KNOWN_LEAVES.has(leaf) && state.hasData && policies.length === 0 && !state.error ? (
          <ConsoleEmpty
            title="No cache policies"
            hint="Create a policy with an origin URL. Empty stays empty and is not a live cache with a zero hit rate."
          />
        ) : null}

        {leaf === 'overview' || leaf === 'policies' ? (
          <div className="space-y-3">
            {picker}
            <LeafTable
              columns={['Policy', 'Hostname', 'Origin', 'TTL', 'Status', 'Hit rate']}
              rows={filtered.map((row) => ({
                id: text(row.id),
                cells: [
                  <button key={`${text(row.id)}-name`} type="button" className="text-left text-signal" onClick={() => setSelectedId(text(row.id))}>
                    {text(row.name)}
                  </button>,
                  text(row.domain, '—'),
                  text(row.originUrl, '—'),
                  `${text(row.cacheTtlSeconds, '3600')}s`,
                  text(row.inventoryStatusLabel, statusOf(row)),
                  'Unavailable',
                ],
              }))}
              emptyTitle="No cache policies"
              emptyHint="Create a policy with an origin URL. Empty stays empty."
            />
            {selected ? (
              <div className="space-y-2 rounded border border-hairline p-3">
                <p className="text-xs text-text-muted-v4">
                  Selected {text(selected.name)} · {text(selected.inventoryStatusLabel, statusOf(selected))}
                </p>
                {selectedActions}
              </div>
            ) : (
              <ConsoleEmpty title="Select a policy" hint="Choose a stored policy to enable, disable, open /c/, or delete." />
            )}
            {createForm}
          </div>
        ) : null}

        {leaf === 'rules' ? (
          <div className="space-y-3">
            {picker}
            <LeafTable
              columns={['Policy', 'Hostname', 'Origin', 'TTL', 'Status']}
              rows={filtered.map((row) => ({
                id: text(row.id),
                cells: [
                  <button key={`${text(row.id)}-rule`} type="button" className="text-left text-signal" onClick={() => setSelectedId(text(row.id))}>
                    {text(row.name)}
                  </button>,
                  text(row.domain, '—'),
                  text(row.originUrl, '—'),
                  `${text(row.cacheTtlSeconds, '3600')}s`,
                  text(row.inventoryStatusLabel, statusOf(row)),
                ],
              }))}
              emptyTitle="No cache policy rules"
              emptyHint="Create a policy first. Path-level cache rules live on the Cache rules desk."
            />
            {!selected ? (
              <ConsoleEmpty title="Select a policy" hint="Choose a policy to save hostname, origin, and TTL." />
            ) : (
              <div className="max-w-lg space-y-2 rounded border border-hairline p-3">
                <p className="text-xs text-text-muted-v4">Selected {text(selected.name)}</p>
                {formError ? <p className="text-xs text-bad">{formError}</p> : null}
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
                  <ConsoleBtn variant="primary" disabled={state.busy} onClick={() => void updatePolicy({ domain, originUrl: origin, cacheTtlSeconds: Number(ttl) })}>
                    Save policy rule
                  </ConsoleBtn>
                  {selectedActions}
                </div>
              </div>
            )}
            {policies.length === 0 ? createForm : null}
          </div>
        ) : null}

        {leaf === 'purge' ? (
          <div className="space-y-3">
            <p className="text-sm text-text-secondary-v4">Purge clears the in-process cache for the selected policy on this deployment.</p>
            {picker}
            <ConsoleBtn variant="primary" disabled={!selected || state.busy} onClick={() => void purge()}>
              Purge selected policy
            </ConsoleBtn>
            <LeafTable
              columns={['Policy', 'Hostname', 'TTL']}
              rows={filtered.map((row) => ({
                id: text(row.id),
                cells: [
                  <button key={`${text(row.id)}-purge`} type="button" className="text-left text-signal" onClick={() => setSelectedId(text(row.id))}>
                    {text(row.name)}
                  </button>,
                  text(row.domain, '—'),
                  `${text(row.cacheTtlSeconds, '3600')}s`,
                ],
              }))}
              emptyTitle="No policies to purge"
              emptyHint="Create a cache policy first."
            />
          </div>
        ) : null}

        {leaf === 'settings' ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-3">
              {picker}
              <LeafTable
                columns={['Policy', 'Status']}
                rows={filtered.map((row) => ({
                  id: text(row.id),
                  cells: [
                    <button key={`${text(row.id)}-settings`} type="button" className="text-left text-signal" onClick={() => setSelectedId(text(row.id))}>
                      {text(row.name)}
                    </button>,
                    text(row.inventoryStatusLabel, statusOf(row)),
                  ],
                }))}
                emptyTitle="No cache policies"
                emptyHint="Create a policy to cache a public origin on this deployment."
              />
              {createForm}
            </div>
            <div className="space-y-2 rounded border border-hairline p-3">
              <p className="text-xs font-semibold text-text-primary-v4">Policy settings</p>
              {!selected ? (
                <ConsoleEmpty title="Select a policy" hint="Choose a policy to edit hostname, origin, TTL, or to delete it." />
              ) : (
                <>
                  {formError ? <p className="text-xs text-bad">{formError}</p> : null}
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
                    <ConsoleBtn
                      variant="primary"
                      disabled={state.busy}
                      onClick={() => void updatePolicy({ domain, originUrl: origin, cacheTtlSeconds: Number(ttl) })}
                    >
                      Save settings
                    </ConsoleBtn>
                    {selectedActions}
                  </div>
                  <Unsupported
                    title="Cache analytics stay unpublished"
                    hint="GET /api/cloud/cdn?action=metrics is refused. cacheHitRate and pops stay null until a cache adapter is attached."
                  />
                </>
              )}
            </div>
          </div>
        ) : null}
      </LeafShell>
    </>
  );
}
