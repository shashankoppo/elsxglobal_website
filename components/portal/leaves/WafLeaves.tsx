'use client';

import { useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { Field, LeafShell, LeafTable, Unsupported, areaClass, inputClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';

const HONESTY =
  'Detect or block policies inspect /c/ and /w/ on this deployment. The edge-waf adapter is STATUS later. Hits stay unpublished.';

export function WafLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/waf', '/api/cloud/waf');
  const payload = dataOf(state.payload);
  const policies = asList(payload.policies);
  const rules = asList(payload.rules);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('');
  const [mode, setMode] = useState('detect');
  const [domain, setDomain] = useState('');
  const [sampleUrl, setSampleUrl] = useState('');
  const [userAgent, setUserAgent] = useState('');
  const [body, setBody] = useState('');
  const [decision, setDecision] = useState<string | null>(null);

  const filtered = useMemo(
    () => policies.filter((row) => matchesQuery(`${text(row.name)} ${text(row.targetDomain)} ${text(row.mode)}`, search)),
    [policies, search],
  );
  const selected = filtered.find((row) => text(row.id) === selectedId) || filtered[0] || null;

  async function createPolicy() {
    state.setBusy(true);
    const result = await sendJson('/api/cloud/waf', 'POST', {
      action: 'create',
      name: name.trim(),
      mode,
      ruleset: 'owasp_core',
      target_domain: domain.trim() || undefined,
    });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    else state.setNotice(`Policy stored. Active policies inspect /c/ and /w/ on this deployment.`);
    await state.load();
  }

  async function updatePolicy(nextMode?: string) {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson('/api/cloud/waf', 'POST', {
      action: 'update',
      id: text(selected.id),
      name: text(selected.name),
      mode: nextMode || mode,
      ruleset: 'owasp_core',
      target_domain: domain.trim() || text(selected.targetDomain) || undefined,
    });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    else state.setNotice(`Policy ${text(selected.name)} updated. Inspect stays on /c/ and /w/. Hits stay unpublished.`);
    await state.load();
  }

  async function deletePolicy() {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson(`/api/cloud/waf?id=${encodeURIComponent(text(selected.id))}`, 'DELETE');
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  async function inspect() {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson('/api/cloud/waf', 'POST', {
      action: 'inspect',
      id: text(selected.id),
      url: sampleUrl.trim(),
      userAgent,
      body,
    });
    state.setBusy(false);
    if (!result.ok) {
      state.setError(result.error);
      setDecision(null);
      return;
    }
    const next = dataOf(result.json);
    setDecision(JSON.stringify(next.decision ?? next, null, 2));
  }

  async function hitsUnavailable() {
    const result = await sendJson('/api/cloud/waf', 'POST', { action: 'hits', id: selected ? text(selected.id) : undefined });
    state.setNotice(result.error || 'Rule hits are not published. Nothing was changed.');
  }

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      error={state.error}
      notice={state.notice}
      honesty={HONESTY}
      metrics={[{ label: 'Policies', value: policies.length }]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner
        connected={false}
        provider="edge-waf"
        detail="The edge-waf adapter is STATUS later. Active policies inspect public /c/ and /w/ requests on this deployment."
      />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        <HonestMeter label="Policies" value={state.loading ? null : policies.length} />
        <HonestMeter label="Rule hits" value={null} />
        <HonestMeter label="Blocked attacks" value={null} />
      </div>

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter WAF policies">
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
            columns={['Policy', 'Ruleset', 'Mode', 'Expression', 'Hits']}
            rows={rules
              .filter((row) => matchesQuery(`${text(row.name)} ${text(row.expression)}`, search))
              .map((row) => ({
                id: text(row.id),
                cells: [text(row.name), text(row.ruleset), text(row.mode), text(row.expression), 'Unavailable'],
              }))}
            emptyTitle="No stored rulesets"
            emptyHint="Create a policy to record a detect or block ruleset. Empty stays empty."
          />
          {selected ? (
            <div className="max-w-lg space-y-2 rounded border border-hairline p-3">
              <p className="text-xs text-text-muted-v4">Selected {text(selected.name)}</p>
              <Field label="Mode">
                <select className={inputClass} value={mode} onChange={(event) => setMode(event.target.value)}>
                  <option value="detect">detect</option>
                  <option value="block">block</option>
                </select>
              </Field>
              <Field label="Target hostname">
                <input className={inputClass} value={domain} onChange={(event) => setDomain(event.target.value)} />
              </Field>
              <div className="flex flex-wrap gap-2">
                <ConsoleBtn variant="primary" disabled={state.busy} onClick={() => void updatePolicy()}>
                  Save rule mode
                </ConsoleBtn>
                <ConsoleBtn disabled={state.busy || text(selected.mode) === 'detect'} onClick={() => void updatePolicy('detect')}>
                  Detect
                </ConsoleBtn>
                <ConsoleBtn disabled={state.busy || text(selected.mode) === 'block'} onClick={() => void updatePolicy('block')}>
                  Block
                </ConsoleBtn>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {leaf === 'events' ? (
        <div className="space-y-3">
          <Unsupported
            title="Hit and attack counts are not published"
            hint="POST /api/cloud/waf action=hits is refused until a WAF adapter is attached. Use inspect to evaluate a sample request against the stored policy."
          />
          <Field label="Sample URL">
            <input className={inputClass} value={sampleUrl} onChange={(event) => setSampleUrl(event.target.value)} placeholder="https://app.example.com/login" />
          </Field>
          <Field label="User agent">
            <input className={inputClass} value={userAgent} onChange={(event) => setUserAgent(event.target.value)} />
          </Field>
          <Field label="Body">
            <textarea className={areaClass} value={body} onChange={(event) => setBody(event.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn variant="primary" disabled={!selected || !sampleUrl.trim() || state.busy} onClick={() => void inspect()}>
              Inspect sample request
            </ConsoleBtn>
            <ConsoleBtn disabled={state.busy} onClick={() => void hitsUnavailable()}>
              Hits unavailable
            </ConsoleBtn>
          </div>
          {decision ? <pre className="overflow-x-auto rounded border border-hairline p-3 text-xs">{decision}</pre> : null}
        </div>
      ) : null}

      {leaf === 'settings' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <LeafTable
            columns={['Policy', 'Mode', 'Hostname', 'Status']}
            rows={filtered.map((row) => ({
              id: text(row.id),
              cells: [text(row.name), text(row.modeLabel, text(row.mode)), text(row.targetDomain, '—'), text(row.inventoryStatusLabel, text(row.inventoryStatus))],
            }))}
            emptyTitle="No WAF policies"
            emptyHint="Create a detect or block policy for this account. Empty stays empty."
          />
          <div className="space-y-2 rounded border border-hairline p-3">
            <Field label="Name">
              <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Mode">
              <select className={inputClass} value={mode} onChange={(event) => setMode(event.target.value)}>
                <option value="detect">detect</option>
                <option value="block">block</option>
              </select>
            </Field>
            <Field label="Target hostname">
              <input className={inputClass} value={domain} onChange={(event) => setDomain(event.target.value)} />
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
          </div>
        </div>
      ) : null}
    </LeafShell>
  );
}
