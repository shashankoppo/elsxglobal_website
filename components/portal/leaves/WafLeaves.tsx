'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsoleBtn, ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { Field, LeafShell, LeafTable, Unsupported, areaClass, inputClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, getJson, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useLeafGatewayConfirm, withGatewayOptions } from '@/components/portal/leaves/LeafGatewayConfirm';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';
import {
  sanitizeInventoryStatus,
  sanitizeMode,
  sanitizePolicyName,
  sanitizeRuleset,
  sanitizeTargetDomain,
} from '@/lib/waf/inventory';

const HONESTY =
  'Detect or block policies inspect /c/ and /w/ on this deployment. The edge-waf adapter is STATUS later. Hits stay unpublished.';

const KNOWN_LEAVES = new Set(['overview', 'rules', 'custom-rules', 'managed', 'tools', 'events', 'settings']);
const CUSTOM_FIELDS = ['url', 'path', 'query', 'user-agent', 'body'] as const;
const CUSTOM_OPERATORS = ['contains', 'equals', 'starts_with'] as const;

type Tokens = { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string };

type InspectEvent = {
  id: string;
  at: string;
  policyId: string;
  policyName: string;
  url: string;
  mode: string;
  action: string;
  rule: string;
  livePath: string;
  source: 'desk' | 'live';
};

function inventoryStatus(row: Record<string, unknown> | null): string {
  return text(row?.inventoryStatus, text(row?.status, 'draft'));
}

function isInspecting(row: Record<string, unknown> | null): boolean {
  return inventoryStatus(row) === 'active';
}

export function WafLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/waf', '/api/cloud/waf');
  const payload = dataOf(state.payload);
  const policies = asList(payload.policies);
  const rules = asList(payload.rules);
  const gateway = useLeafGatewayConfirm({ onSettled: () => state.load() });
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [createName, setCreateName] = useState('');
  const [createMode, setCreateMode] = useState('detect');
  const [createDomain, setCreateDomain] = useState('');
  const [editName, setEditName] = useState('');
  const [mode, setMode] = useState('detect');
  const [domain, setDomain] = useState('');
  const [sampleUrl, setSampleUrl] = useState('');
  const [userAgent, setUserAgent] = useState('');
  const [body, setBody] = useState('');
  const [formError, setFormError] = useState('');
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [inspectBusy, setInspectBusy] = useState(false);
  const [events, setEvents] = useState<InspectEvent[]>([]);
  const [ruleName, setRuleName] = useState('');
  const [ruleField, setRuleField] = useState<(typeof CUSTOM_FIELDS)[number]>('path');
  const [ruleOperator, setRuleOperator] = useState<(typeof CUSTOM_OPERATORS)[number]>('contains');
  const [ruleValue, setRuleValue] = useState('');

  const filtered = useMemo(
    () =>
      policies.filter((row) =>
        matchesQuery(
          `${text(row.name)} ${text(row.targetDomain)} ${text(row.mode)} ${text(row.inventoryStatus)} ${text(row.inventoryStatusLabel)}`,
          search,
        ),
      ),
    [policies, search],
  );
  const selected = filtered.find((row) => text(row.id) === selectedId) || filtered[0] || null;
  const selectedRules = selected
    ? asList(selected.rules).length
      ? asList(selected.rules)
      : rules.filter((row) => text(row.policyId) === text(selected.id))
    : [];
  const activeCount = policies.filter((row) => inventoryStatus(row) === 'active').length;
  const disabledCount = policies.filter((row) => inventoryStatus(row) === 'disabled').length;

  useEffect(() => {
    if (!selected) {
      setDetail(null);
      return;
    }
    setEditName(text(selected.name));
    setMode(text(selected.mode, 'detect'));
    setDomain(text(selected.targetDomain));
    void loadDetail(text(selected.id));
    // Reload the selected policy when the list or selection changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected ? text(selected.id) : '', state.loading]);

  async function loadDetail(id: string) {
    setDetailLoading(true);
    const result = await getJson(`/api/cloud/waf?id=${encodeURIComponent(id)}`);
    setDetailLoading(false);
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    const next = dataOf(result.json);
    setDetail(next.policy && typeof next.policy === 'object' ? (next.policy as Record<string, unknown>) : null);
  }

  function validateCreate() {
    const nextName = sanitizePolicyName(createName);
    if (!nextName) {
      setFormError('Policy name must be 2–80 characters.');
      return null;
    }
    const nextMode = sanitizeMode(createMode);
    if (!nextMode) {
      setFormError('Mode must be detect or block.');
      return null;
    }
    const nextRuleset = sanitizeRuleset('owasp_core');
    if (!nextRuleset) {
      setFormError('Ruleset must be OWASP Core stored metadata.');
      return null;
    }
    const nextDomain = sanitizeTargetDomain(createDomain);
    if (nextDomain === null) {
      setFormError('Target hostname must look like app.example.com.');
      return null;
    }
    setFormError('');
    return { name: nextName, mode: nextMode, ruleset: nextRuleset, targetDomain: nextDomain || '' };
  }

  function validateEdit() {
    if (!selected) return null;
    const nextName = sanitizePolicyName(editName);
    if (!nextName) {
      setFormError('Policy name must be 2–80 characters.');
      return null;
    }
    const nextMode = sanitizeMode(mode);
    if (!nextMode) {
      setFormError('Mode must be detect or block.');
      return null;
    }
    const nextRuleset = sanitizeRuleset(text(selected.ruleset, 'owasp_core'));
    if (!nextRuleset) {
      setFormError('Ruleset must be OWASP Core stored metadata.');
      return null;
    }
    const nextDomain = sanitizeTargetDomain(domain);
    if (nextDomain === null) {
      setFormError('Target hostname must look like app.example.com.');
      return null;
    }
    setFormError('');
    return {
      name: nextName,
      mode: nextMode,
      ruleset: nextRuleset,
      targetDomain: nextDomain || '',
      status: inventoryStatus(selected),
    };
  }

  async function createPolicy(tokens?: Tokens) {
    const parsed = validateCreate();
    if (!parsed) return;
    state.setBusy(true);
    state.setError(null);
    const result = await sendJson(
      '/api/cloud/waf',
      'POST',
      withGatewayOptions(
        {
          action: 'create',
          name: parsed.name,
          mode: parsed.mode,
          ruleset: parsed.ruleset,
          target_domain: parsed.targetDomain || undefined,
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
    setCreateMode('detect');
    state.setNotice(
      `Policy ${parsed.name} stored as active. /c/ and /w/ inspect it on this deployment. Hits stay unpublished.`,
    );
    await state.load();
  }

  async function updatePolicy(
    patch: { name?: string; mode?: string; ruleset?: string; targetDomain?: string; status?: string },
    tokens?: Tokens,
  ) {
    if (!selected) return;
    const nextStatus = patch.status !== undefined ? sanitizeInventoryStatus(patch.status) : undefined;
    if (patch.status !== undefined && !nextStatus) {
      setFormError('Status can be active, draft, or disabled on this desk.');
      return;
    }
    state.setBusy(true);
    state.setError(null);
    const result = await sendJson(
      '/api/cloud/waf',
      'POST',
      withGatewayOptions(
        {
          action: 'update',
          id: text(selected.id),
          name: patch.name ?? text(selected.name),
          mode: patch.mode ?? text(selected.mode, 'detect'),
          ruleset: patch.ruleset ?? text(selected.ruleset, 'owasp_core'),
          target_domain: patch.targetDomain !== undefined ? patch.targetDomain : text(selected.targetDomain) || undefined,
          status: nextStatus,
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
    const statusNote =
      nextStatus === 'disabled'
        ? `Policy ${text(selected.name)} disabled. /c/ and /w/ skip it on this deployment.`
        : nextStatus === 'active'
          ? `Policy ${text(selected.name)} enabled. /c/ and /w/ inspect it on this deployment.`
          : `Policy ${patch.name || text(selected.name)} updated. Inspect stays on /c/ and /w/. Hits stay unpublished.`;
    state.setNotice(statusNote);
    await state.load();
  }

  async function saveRules(tokens?: Tokens) {
    const parsed = validateEdit();
    if (!parsed) return;
    await updatePolicy(
      { name: parsed.name, mode: parsed.mode, ruleset: parsed.ruleset, targetDomain: parsed.targetDomain, status: parsed.status },
      tokens,
    );
  }

  const customRules = asList((detail || selected)?.customRules);

  async function saveCustomRule(tokens?: Tokens) {
    if (!selected) return;
    if (!ruleName.trim() || !ruleValue.trim()) {
      setFormError('Custom rule needs a name and a value.');
      return;
    }
    setFormError('');
    state.setBusy(true);
    state.setError(null);
    const result = await sendJson(
      '/api/cloud/waf',
      'POST',
      withGatewayOptions(
        {
          action: 'save_custom_rule',
          id: text(selected.id),
          rule: {
            id: crypto.randomUUID(),
            name: ruleName.trim(),
            field: ruleField,
            operator: ruleOperator,
            value: ruleValue.trim(),
            enabled: true,
          },
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => saveCustomRule(next))) return;
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    setRuleName('');
    setRuleValue('');
    state.setNotice(`Custom rule stored on ${text(selected.name)}. Active policies inspect /c/ and /w/ on this deployment.`);
    await state.load();
    await loadDetail(text(selected.id));
  }

  async function deleteCustomRule(ruleId: string, tokens?: Tokens) {
    if (!selected) return;
    state.setBusy(true);
    state.setError(null);
    const result = await sendJson(
      '/api/cloud/waf',
      'POST',
      withGatewayOptions({ action: 'delete_custom_rule', id: text(selected.id), ruleId }, tokens),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => deleteCustomRule(ruleId, next))) return;
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    state.setNotice('Custom rule removed.');
    await state.load();
    await loadDetail(text(selected.id));
  }

  async function saveSettings(tokens?: Tokens) {
    const parsed = validateEdit();
    if (!parsed) return;
    await updatePolicy(
      { name: parsed.name, mode: parsed.mode, ruleset: parsed.ruleset, targetDomain: parsed.targetDomain, status: parsed.status },
      tokens,
    );
  }

  async function setEnabled(enabled: boolean, tokens?: Tokens) {
    await updatePolicy({ status: enabled ? 'active' : 'disabled' }, tokens);
  }

  async function deletePolicy(tokens?: Tokens) {
    if (!selected) return;
    if (!tokens?.confirmationToken && !tokens?.stepUpAuthToken) {
      const confirmed = window.confirm(`Delete policy ${text(selected.name)} from this account?`);
      if (!confirmed) return;
    }
    state.setBusy(true);
    state.setError(null);
    const result = await sendJson(
      `/api/cloud/waf?id=${encodeURIComponent(text(selected.id))}`,
      'DELETE',
      withGatewayOptions({}, tokens),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => deletePolicy(next))) return;
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    state.setNotice('WAF policy deleted. Remaining active policies still inspect /c/ and /w/ on this deployment.');
    setSelectedId('');
    await state.load();
  }

  function recordEvent(event: Omit<InspectEvent, 'id' | 'at'>) {
    setEvents((prev) => [{ ...event, id: `${Date.now()}-${prev.length}`, at: new Date().toISOString() }, ...prev].slice(0, 40));
  }

  async function inspect() {
    if (!selected) return;
    if (!sampleUrl.trim()) {
      setFormError('A sample URL is required to inspect.');
      return;
    }
    setFormError('');
    setInspectBusy(true);
    state.setBusy(true);
    state.setError(null);
    const result = await sendJson('/api/cloud/waf', 'POST', {
      action: 'inspect',
      id: text(selected.id),
      url: sampleUrl.trim(),
      userAgent,
      body,
    });
    state.setBusy(false);
    setInspectBusy(false);
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    const next = dataOf(result.json);
    const decision = next.decision && typeof next.decision === 'object' ? (next.decision as Record<string, unknown>) : {};
    const action = text(decision.action, 'allow');
    const rule = text(decision.rule);
    const livePath = isInspecting(selected)
      ? `Live /c/ and /w/ use ${text(selected.mode, 'detect')} while this policy is active.`
      : `This policy is ${inventoryStatus(selected)}. Live /c/ and /w/ skip it until it is active.`;
    recordEvent({
      policyId: text(selected.id),
      policyName: text(selected.name),
      url: sampleUrl.trim(),
      mode: text(next.mode, text(selected.mode)),
      action,
      rule,
      livePath,
      source: 'desk',
    });
    state.setNotice(`Inspect ${action}${rule ? `: ${rule}` : ''}. ${livePath}`);
  }

  async function probeLive() {
    if (!sampleUrl.trim()) {
      setFormError('A sample URL is required to probe /c/ or /w/.');
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(sampleUrl.trim(), window.location.origin);
    } catch {
      setFormError('Sample URL must be a valid URL or a /c/ or /w/ path.');
      return;
    }
    if (!parsed.pathname.startsWith('/c/') && !parsed.pathname.startsWith('/w/')) {
      setFormError('Live probe only calls /c/ or /w/ on this deployment.');
      return;
    }
    setFormError('');
    setInspectBusy(true);
    state.setBusy(true);
    state.setError(null);
    try {
      const res = await fetch(parsed.toString(), {
        method: 'GET',
        credentials: 'omit',
        headers: userAgent.trim() ? { 'User-Agent': userAgent.trim() } : undefined,
      });
      const raw = await res.text();
      const action = res.status === 403 ? 'block' : 'allow';
      recordEvent({
        policyId: selected ? text(selected.id) : '',
        policyName: selected ? text(selected.name) : 'account',
        url: parsed.toString(),
        mode: selected ? text(selected.mode) : '',
        action: `${action} HTTP ${res.status}`,
        rule: raw.slice(0, 180),
        livePath: 'Public request on this deployment. Hits stay unpublished.',
        source: 'live',
      });
      state.setNotice(`Live probe ${res.status}: ${raw.slice(0, 180) || 'empty body'}`);
    } catch {
      state.setError('The /c/ or /w/ URL could not be reached.');
    } finally {
      state.setBusy(false);
      setInspectBusy(false);
    }
  }

  async function hitsUnavailable() {
    state.setBusy(true);
    const result = await sendJson('/api/cloud/waf', 'POST', { action: 'hits', id: selected ? text(selected.id) : undefined });
    state.setBusy(false);
    state.setNotice(result.error || 'Rule hits are not published. Nothing was changed.');
  }

  const createForm = (
    <div className="space-y-2 rounded border border-hairline p-3">
      <p className="text-xs font-semibold text-text-primary-v4">Create policy</p>
      <p className="text-[11px] text-text-muted-v4">
        Stores a named detect or block policy. New policies are active and inspect /c/ and /w/ on this deployment.
      </p>
      {formError ? <p className="text-xs text-bad">{formError}</p> : null}
      <Field label="Name">
        <input className={inputClass} value={createName} onChange={(event) => setCreateName(event.target.value)} placeholder="Marketing site WAF" />
      </Field>
      <Field label="Mode">
        <select className={inputClass} value={createMode} onChange={(event) => setCreateMode(event.target.value)}>
          <option value="detect">detect</option>
          <option value="block">block</option>
        </select>
      </Field>
      <Field label="Target hostname">
        <input className={inputClass} value={createDomain} onChange={(event) => setCreateDomain(event.target.value)} placeholder="app.example.com" />
      </Field>
      <ConsoleBtn variant="primary" disabled={state.busy || !createName.trim()} onClick={() => void createPolicy()}>
        {state.busy ? 'Saving…' : 'Create policy'}
      </ConsoleBtn>
    </div>
  );

  const policyPicker = (
    <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter WAF policies">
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
      <ConsoleBtn disabled={state.busy || text(selected.mode) === 'detect'} onClick={() => void updatePolicy({ mode: 'detect' })}>
        Detect
      </ConsoleBtn>
      <ConsoleBtn disabled={state.busy || text(selected.mode) === 'block'} onClick={() => void updatePolicy({ mode: 'block' })}>
        Block
      </ConsoleBtn>
      {isInspecting(selected) ? (
        <ConsoleBtn disabled={state.busy} onClick={() => void setEnabled(false)}>
          Disable
        </ConsoleBtn>
      ) : (
        <ConsoleBtn variant="primary" disabled={state.busy} onClick={() => void setEnabled(true)}>
          Enable
        </ConsoleBtn>
      )}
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
          { label: 'Active', value: state.hasData ? activeCount : '…' },
          { label: 'Disabled', value: state.hasData ? disabledCount : '…' },
        ]}
        onRefresh={() => void state.load()}
      >
        <ProviderStatusBanner
          connected={false}
          provider="edge-waf"
          detail="The edge-waf adapter is STATUS later. Active policies inspect public /c/ and /w/ requests on this deployment."
        />
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <HonestMeter label="Policies" value={state.hasData ? policies.length : null} />
          <HonestMeter label="Active" value={state.hasData ? activeCount : null} />
          <HonestMeter label="Rule hits" value={null} />
          <HonestMeter label="Blocked attacks" value={null} />
        </div>

        {KNOWN_LEAVES.has(leaf) && state.hasData && policies.length === 0 && !state.error ? (
          <ConsoleEmpty
            title="No WAF policies"
            hint="Create a detect or block policy for this account. Empty stays empty and is not a live WAF with zero blocked attacks."
          />
        ) : null}

        {leaf === 'overview' ? (
          <div className="space-y-3">
            {policyPicker}
            <LeafTable
              columns={['Policy', 'Mode', 'Hostname', 'Status', 'Inspect']}
              rows={filtered.map((row) => ({
                id: text(row.id),
                cells: [
                  <button key={`${text(row.id)}-name`} type="button" className="text-left text-signal" onClick={() => setSelectedId(text(row.id))}>
                    {text(row.name)}
                  </button>,
                  text(row.modeLabel, text(row.mode)),
                  text(row.targetDomain, '—'),
                  text(row.inventoryStatusLabel, text(row.inventoryStatus)),
                  text(row.runtimeStatusLabel, 'In-process inspect on this deployment'),
                ],
              }))}
              emptyTitle={policies.length === 0 ? 'No WAF policies' : 'No policies match this filter'}
              emptyHint="Create a policy from this list. Empty stays empty."
            />
            {selected ? (
              <div className="space-y-2 rounded border border-hairline p-3">
                <p className="text-xs text-text-muted-v4">
                  Selected {text(selected.name)} · {text(selected.inventoryStatusLabel)} · {text(selected.runtimeStatusLabel)}
                </p>
                {detailLoading ? <p className="text-xs text-text-muted-v4">Loading policy detail…</p> : null}
                {selectedActions}
              </div>
            ) : (
              <ConsoleEmpty title="Select a policy" hint="Choose a stored policy to enable, disable, switch detect or block, or delete." />
            )}
            {createForm}
          </div>
        ) : null}

        {leaf === 'rules' ? (
          <div className="space-y-3">
            {policyPicker}
            <LeafTable
              columns={['Policy', 'Ruleset', 'Mode', 'Expression', 'Hits']}
              rows={(selected ? selectedRules : rules)
                .filter((row) => matchesQuery(`${text(row.name)} ${text(row.expression)} ${text(row.mode)}`, search))
                .map((row) => ({
                  id: text(row.id),
                  cells: [text(row.name), text(row.ruleset), text(row.mode), text(row.expression), 'Unavailable'],
                }))}
              emptyTitle="No stored rulesets"
              emptyHint="Create a policy to record a detect or block ruleset. Hits stay unpublished."
            />
            {!selected ? (
              <ConsoleEmpty title="Select a policy" hint="Choose a policy to save detect or block mode and hostname." />
            ) : (
              <div className="max-w-lg space-y-2 rounded border border-hairline p-3">
                <p className="text-xs text-text-muted-v4">
                  Selected {text(selected.name)} · {text(selected.rulesetLabel, 'OWASP Core ruleset metadata')}
                </p>
                {formError ? <p className="text-xs text-bad">{formError}</p> : null}
                <Field label="Name">
                  <input className={inputClass} value={editName} onChange={(event) => setEditName(event.target.value)} />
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
                  <ConsoleBtn variant="primary" disabled={state.busy} onClick={() => void saveRules()}>
                    {state.busy ? 'Saving…' : 'Save rule mode'}
                  </ConsoleBtn>
                  {selectedActions}
                </div>
              </div>
            )}
            {policies.length === 0 ? createForm : null}
          </div>
        ) : null}

        {leaf === 'custom-rules' ? (
          <div className="space-y-3">
            {policyPicker}
            {!selected ? (
              <ConsoleEmpty title="Select a policy" hint="Choose a policy, then save a custom expression. Empty stays empty." />
            ) : (
              <>
                <LeafTable
                  columns={['Name', 'Expression', 'Enabled', '']}
                  rows={customRules.map((row) => ({
                    id: text(row.id),
                    cells: [
                      text(row.name),
                      `${text(row.field)} ${text(row.operator)} ${text(row.value)}`,
                      row.enabled === false ? 'no' : 'yes',
                      <ConsoleBtn key={`${text(row.id)}-del`} variant="danger" disabled={state.busy} onClick={() => void deleteCustomRule(text(row.id))}>
                        Delete
                      </ConsoleBtn>,
                    ],
                  }))}
                  emptyTitle="No custom rules"
                  emptyHint="Save a field, operator, and value. Matching requests use this policy mode on /c/ and /w/."
                />
                {formError ? <p className="text-xs text-bad">{formError}</p> : null}
                <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-4">
                  <Field label="Name">
                    <input className={inputClass} value={ruleName} onChange={(event) => setRuleName(event.target.value)} placeholder="block-admin" />
                  </Field>
                  <Field label="Field">
                    <select className={inputClass} value={ruleField} onChange={(event) => setRuleField(event.target.value as (typeof CUSTOM_FIELDS)[number])}>
                      {CUSTOM_FIELDS.map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Operator">
                    <select className={inputClass} value={ruleOperator} onChange={(event) => setRuleOperator(event.target.value as (typeof CUSTOM_OPERATORS)[number])}>
                      {CUSTOM_OPERATORS.map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Value">
                    <input className={inputClass} value={ruleValue} onChange={(event) => setRuleValue(event.target.value)} placeholder="/admin" />
                  </Field>
                </div>
                <ConsoleBtn variant="primary" disabled={state.busy || gateway.busy} onClick={() => void saveCustomRule()}>
                  {state.busy ? 'Saving…' : 'Save custom rule'}
                </ConsoleBtn>
              </>
            )}
          </div>
        ) : null}

        {leaf === 'managed' ? (
          <div className="space-y-3">
            {policyPicker}
            <LeafTable
              columns={['Policy', 'Managed ruleset', 'Mode', 'Status']}
              rows={filtered.map((row) => ({
                id: text(row.id),
                cells: [text(row.name), text(row.rulesetLabel, 'OWASP Core ruleset metadata'), text(row.mode), text(row.inventoryStatusLabel)],
              }))}
              emptyTitle="No managed rulesets"
              emptyHint="Create a policy to attach the stored OWASP Core ruleset metadata. Hits stay unpublished."
            />
            <p className="text-xs text-text-muted-v4">
              The stored ruleset is metadata for this deployment. Active policies still inspect /c/ and /w/ with the in-process matcher.
            </p>
          </div>
        ) : null}

        {leaf === 'tools' ? (
          <div className="space-y-3">
            {policyPicker}
            {!selected ? (
              <ConsoleEmpty title="Select a policy" hint="Inspect a sample request against the selected policy." />
            ) : (
              <p className="text-xs text-text-muted-v4">
                Tools inspect {text(selected.name)} in {text(selected.mode)} mode, including stored custom rules.
              </p>
            )}
            {formError ? <p className="text-xs text-bad">{formError}</p> : null}
            <Field label="Sample URL">
              <input className={inputClass} value={sampleUrl} onChange={(event) => setSampleUrl(event.target.value)} placeholder="https://app.example.com/admin" />
            </Field>
            <Field label="User agent">
              <input className={inputClass} value={userAgent} onChange={(event) => setUserAgent(event.target.value)} />
            </Field>
            <Field label="Body">
              <textarea className={areaClass} value={body} onChange={(event) => setBody(event.target.value)} />
            </Field>
            <ConsoleBtn variant="primary" disabled={!selected || !sampleUrl.trim() || state.busy} onClick={() => void inspect()}>
              {inspectBusy ? 'Inspecting…' : 'Inspect sample request'}
            </ConsoleBtn>
            {events[0] ? (
              <p className="text-xs text-text-secondary-v4">
                Latest decision {events[0].action}
                {events[0].rule ? ` · ${events[0].rule}` : ''}
              </p>
            ) : null}
          </div>
        ) : null}

        {leaf === 'events' ? (
          <div className="space-y-3">
            <Unsupported
              title="Hit and attack counts are not published"
              hint="POST /api/cloud/waf action=hits is refused until a WAF adapter publishes meters. Inspect a sample request, or probe a public /c/ or /w/ URL on this deployment. Session results below are from this browser only."
            />
            {policyPicker}
            {!selected ? (
              <ConsoleEmpty title="Select a policy" hint="Inspect uses the selected policy mode. Live /c/ and /w/ apply every active policy on the owning account." />
            ) : (
              <p className="text-xs text-text-muted-v4">
                Inspecting {text(selected.name)} in {text(selected.mode)} mode. Status {text(selected.inventoryStatusLabel)}.
              </p>
            )}
            {formError ? <p className="text-xs text-bad">{formError}</p> : null}
            <Field label="Sample URL">
              <input
                className={inputClass}
                value={sampleUrl}
                onChange={(event) => setSampleUrl(event.target.value)}
                placeholder="https://app.example.com/login?q=1%3D1 or /w/sample/"
              />
            </Field>
            <Field label="User agent">
              <input className={inputClass} value={userAgent} onChange={(event) => setUserAgent(event.target.value)} />
            </Field>
            <Field label="Body">
              <textarea className={areaClass} value={body} onChange={(event) => setBody(event.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <ConsoleBtn variant="primary" disabled={!selected || !sampleUrl.trim() || state.busy} onClick={() => void inspect()}>
                {inspectBusy ? 'Inspecting…' : 'Inspect sample request'}
              </ConsoleBtn>
              <ConsoleBtn disabled={!sampleUrl.trim() || state.busy} onClick={() => void probeLive()}>
                Probe /c/ or /w/
              </ConsoleBtn>
              <ConsoleBtn disabled={state.busy} onClick={() => void hitsUnavailable()}>
                Hits unavailable
              </ConsoleBtn>
            </div>
            {inspectBusy ? <p className="text-xs text-text-muted-v4">Evaluating the sample request…</p> : null}
            {events[0] ? (
              <div className="rounded border border-hairline p-3 text-xs">
                <p className="font-semibold text-text-primary-v4">Latest decision {events[0].action}</p>
                <p className="text-text-secondary-v4 mt-0.5">{events[0].rule || 'No rule matched'}</p>
                <p className="text-text-muted-v4 mt-0.5">{events[0].livePath}</p>
              </div>
            ) : null}
            {events.length === 0 ? (
              <ConsoleEmpty
                title="No inspect events in this session"
                hint="Run inspect or a live /c/ or /w/ probe. Empty stays empty. Attack logs are not stored as a WAF event fleet."
              />
            ) : (
              <LeafTable
                columns={['When', 'Source', 'Policy', 'URL', 'Decision', 'Rule']}
                rows={events.map((row) => ({
                  id: row.id,
                  cells: [row.at.slice(11, 19), row.source, row.policyName, row.url, row.action, row.rule || '—'],
                }))}
                emptyTitle="No inspect events in this session"
                emptyHint="Run inspect to evaluate a sample request."
              />
            )}
            {events[0] ? <p className="text-[11px] text-text-muted-v4">{events[0].livePath}</p> : null}
          </div>
        ) : null}

        {leaf === 'settings' ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-3">
              {policyPicker}
              <LeafTable
                columns={['Policy', 'Mode', 'Hostname', 'Status']}
                rows={filtered.map((row) => ({
                  id: text(row.id),
                  cells: [
                    <button key={`${text(row.id)}-settings`} type="button" className="text-left text-signal" onClick={() => setSelectedId(text(row.id))}>
                      {text(row.name)}
                    </button>,
                    text(row.modeLabel, text(row.mode)),
                    text(row.targetDomain, '—'),
                    text(row.inventoryStatusLabel, text(row.inventoryStatus)),
                  ],
                }))}
                emptyTitle="No WAF policies"
                emptyHint="Create a detect or block policy for this account. Empty stays empty."
              />
              {createForm}
            </div>
            <div className="space-y-2 rounded border border-hairline p-3">
              <p className="text-xs font-semibold text-text-primary-v4">Policy settings</p>
              {!selected ? (
                <ConsoleEmpty title="Select a policy" hint="Choose a policy to edit the name, hostname, mode, and enable or disable inspect." />
              ) : (
                <>
                  {formError ? <p className="text-xs text-bad">{formError}</p> : null}
                  <Field label="Name">
                    <input className={inputClass} value={editName} onChange={(event) => setEditName(event.target.value)} />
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
                  <p className="text-[11px] text-text-muted-v4">
                    {text(selected.inventoryStatusLabel)} · {text((detail || selected).runtimeStatusLabel)}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <ConsoleBtn variant="primary" disabled={state.busy} onClick={() => void saveSettings()}>
                      {state.busy ? 'Saving…' : 'Save settings'}
                    </ConsoleBtn>
                    {selectedActions}
                  </div>
                  <p className="text-[11px] text-text-muted-v4">
                    Need a plan first?{' '}
                    <Link href="/vaulthost/pricing?category=waf" className="text-signal">
                      View WAF plans
                    </Link>
                    .
                  </p>
                </>
              )}
            </div>
          </div>
        ) : null}
      </LeafShell>
    </>
  );
}
