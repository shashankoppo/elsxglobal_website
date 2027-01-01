'use client';

import { useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { Field, LeafShell, LeafTable, inputClass, areaClass } from '@/components/portal/leaves/LeafShell';
import { asList, asRecord, dataOf, matchesQuery, sendJson, text } from '@/lib/portal/desks/ai-storage-http';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';

const HONESTY = 'Completions run after the gateway probe succeeds.';

export function AiLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/ai', '/api/cloud/ai-gateway');
  const payload = dataOf(state.payload);
  const keys = asList(payload.keys);
  const models = Array.isArray(payload.models) ? payload.models.map((item) => String(item)) : [];
  const spend = asRecord(payload.spend);
  const recent = asList(spend.recent);
  const playground = asRecord(payload.playground);
  const runtime = asRecord(payload.runtime);
  const last24h = asRecord(spend.last24h);
  const [search, setSearch] = useState('');
  const [keyName, setKeyName] = useState('');
  const [secret, setSecret] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState('');
  const [completion, setCompletion] = useState<string | null>(null);

  const operational = Boolean(runtime.operational) && Boolean(playground.available);
  const filteredKeys = useMemo(
    () => keys.filter((row) => matchesQuery(`${text(row.name)} ${text(row.key_prefix, text(row.prefix))}`, search)),
    [keys, search],
  );

  async function createKey() {
    state.setBusy(true);
    const result = await sendJson('/api/cloud/ai-gateway', 'POST', { action: 'create_key', name: keyName.trim() });
    state.setBusy(false);
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    setSecret(text(dataOf(result.json).secret) || null);
    setKeyName('');
    await state.load();
  }

  async function revoke(id: string) {
    const result = await sendJson('/api/cloud/ai-gateway', 'POST', { action: 'revoke_key', keyId: id, id });
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  async function runPrompt() {
    if (!operational) {
      state.setError(text(playground.detail, 'Completions stay unavailable until the gateway probe succeeds.'));
      setCompletion(null);
      return;
    }
    state.setBusy(true);
    const result = await sendJson('/api/cloud/ai-gateway', 'POST', {
      action: 'test_prompt',
      prompt,
      model: model || models[0],
    });
    state.setBusy(false);
    if (!result.ok) {
      state.setError(result.error);
      setCompletion(null);
      return;
    }
    setCompletion(text(dataOf(result.json).response) || JSON.stringify(dataOf(result.json), null, 2));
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
      honesty={text(payload.honesty, HONESTY)}
      metrics={[
        { label: 'Keys', value: keys.length },
        { label: 'Models', value: models.length },
        { label: 'Runtime', value: text(runtime.status, runtime.operational ? 'operational' : 'probe') },
      ]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner
        connected={Boolean(runtime.operational)}
        provider="AI gateway"
        detail={text(runtime.detail, 'Completions stay closed until a live probe succeeds.')}
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Probe" value={text(runtime.status) || null} />
        <HonestMeter label="Playground" value={operational ? 'open' : 'unavailable'} />
        <HonestMeter label="Tokens 24h" value={last24h.available ? (typeof last24h.tokens === 'number' ? last24h.tokens : null) : null} />
      </div>

      {leaf === 'overview' ? (
        <div className="space-y-3">
          <p className="text-sm text-text-secondary-v4">{text(runtime.title, 'Gateway probe')}</p>
          <p className="text-xs text-text-muted-v4">{text(runtime.detail, HONESTY)}</p>
          <ol className="list-decimal space-y-1 pl-4 text-xs text-text-secondary-v4">
            <li>Create a gateway key on the Keys leaf. The secret is shown once.</li>
            <li>Open Settings after the probe lists models.</li>
            <li>Public chat uses /api/v1/ai/chat/completions with that key.</li>
          </ol>
        </div>
      ) : null}

      {leaf === 'keys' ? (
        <div className="space-y-3">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter keys">
            <input className={inputClass} value={keyName} onChange={(event) => setKeyName(event.target.value)} placeholder="gateway-key" />
            <ConsoleBtn variant="primary" disabled={state.busy || !keyName.trim()} onClick={() => void createKey()}>
              Create key
            </ConsoleBtn>
          </ConsoleToolbar>
          {secret ? <p className="break-all text-xs">Secret (shown once): {secret}</p> : null}
          <LeafTable
            columns={['Name', 'Prefix', 'Active', 'Last used', '']}
            rows={filteredKeys.map((row) => ({
              id: text(row.id),
              cells: [
                text(row.name),
                text(row.prefix, text(row.key_prefix, '—')),
                row.active === false || row.is_active === false ? 'revoked' : 'active',
                text(row.lastUsedAt, text(row.last_used_at, '—')),
                <ConsoleBtn key={text(row.id)} variant="danger" onClick={() => void revoke(text(row.id))}>
                  Revoke
                </ConsoleBtn>,
              ],
            }))}
            emptyTitle="No gateway keys"
            emptyHint="Create a key after the AI entitlement is on this account. The secret is shown once."
          />
        </div>
      ) : null}

      {leaf === 'logs' ? (
        <LeafTable
          columns={['When', 'Tokens', 'Spend']}
          rows={recent
            .filter((row) => matchesQuery(`${text(row.created_at)} ${text(row.quantity)}`, search))
            .map((row, index) => ({
              id: text(row.id, String(index)),
              cells: [text(row.created_at, text(row.createdAt)), text(row.quantity, text(row.tokens, '—')), text(row.amount_paise, text(row.spendPaise, '—'))],
            }))}
          emptyTitle="No usage rows"
          emptyHint="Empty stays empty until a completion writes a usage record."
        />
      ) : null}

      {leaf === 'settings' ? (
        <div className="space-y-3">
          <p className="text-sm text-text-secondary-v4">{text(playground.detail, 'Playground stays closed until the gateway probe succeeds.')}</p>
          {!operational ? (
            <ConsoleEmpty title="Gateway probe has not succeeded" hint={text(playground.detail, 'Completions stay unavailable until the runtime answers.')} />
          ) : (
            <>
              <Field label="Model">
                <select className={inputClass} value={model} onChange={(event) => setModel(event.target.value)}>
                  <option value="">First probed model</option>
                  {models.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </Field>
              <Field label="Prompt">
                <textarea className={areaClass} value={prompt} onChange={(event) => setPrompt(event.target.value)} />
              </Field>
              <ConsoleBtn variant="primary" disabled={state.busy || !prompt.trim()} onClick={() => void runPrompt()}>
                Run completion
              </ConsoleBtn>
              {completion ? <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded border border-hairline p-3 text-xs">{completion}</pre> : null}
            </>
          )}
        </div>
      ) : null}
    </LeafShell>
  );
}
