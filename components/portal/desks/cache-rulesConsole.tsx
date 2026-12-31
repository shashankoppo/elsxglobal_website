'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { LeafErrorPanel, LeafLoadingPanel } from '@/components/portal/leaves/LeafShell';
import { apiErrorMessage, extractDeskRows, type DeskRow } from '@/lib/portal/desk-contract';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { sanitizeCatalogName, sanitizeHostname } from '@/lib/catalog/names';
import {
  cacheRuleSkips,
  sanitizeCacheRuleMatch,
  sanitizeCacheRulePriority,
  sanitizeCacheRuleTtl,
} from '@/lib/catalog/cacheRules';
import { useDeskSync } from '@/hooks/use-desk-sync';

const KIND = 'cache-rules';
const PATH = '/portal/desk/cache-rules';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm text-text-primary-v4';

type CachePolicyOption = { id: string; name: string; status: string; originUrl: string };
type ProbeResult = {
  url: string;
  firstStatus: number;
  secondStatus: number;
  firstCache: string;
  secondCache: string;
  ttl: string;
  rule: string;
  cacheControl: string;
};
type DeskEvent = { id: string; action: string; detail: string; created_at: string };

function meta(row: DeskRow | null, key: string) {
  if (!row) return '';
  const value = row.metadata?.[key];
  return value == null ? '' : String(value);
}

function eligibility(row: DeskRow | null) {
  if (!row) return 'cache';
  return cacheRuleSkips(row.metadata || {}) ? 'bypass' : 'cache';
}

function statusLabel(status: string) {
  if (status === 'disabled') return 'Disabled';
  return 'Active';
}

async function timedFetch(input: RequestInfo, init: RequestInit = {}, ms = 30000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export function CacheRulesConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const tail = pathname.replace(/\/+$/, '').split('/').pop() || KIND;
  const activeLeaf = leaf || (tail === KIND ? 'overview' : tail);

  const [rows, setRows] = useState<DeskRow[]>([]);
  const [policies, setPolicies] = useState<CachePolicyOption[]>([]);
  const [policyNote, setPolicyNote] = useState<string | null>(null);
  const [events, setEvents] = useState<DeskEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasData, setHasData] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [hostname, setHostname] = useState('');
  const [match, setMatch] = useState('/assets');
  const [ttl, setTtl] = useState('3600');
  const [skip, setSkip] = useState('off');
  const [priority, setPriority] = useState('100');
  const [createHost, setCreateHost] = useState('');
  const [createMatch, setCreateMatch] = useState('/assets');
  const [createTtl, setCreateTtl] = useState('3600');
  const [createSkip, setCreateSkip] = useState('off');
  const [createPriority, setCreatePriority] = useState('100');
  const [probePolicy, setProbePolicy] = useState('');
  const [probePath, setProbePath] = useState('/assets');
  const [probe, setProbe] = useState<ProbeResult | null>(null);
  const [purgeConfirm, setPurgeConfirm] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const loadSeq = useRef(0);

  const loadPolicies = useCallback(async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4000);
    try {
      const cdnRes = await fetch('/api/cloud/cdn', {
        cache: 'no-store',
        credentials: 'include',
        signal: controller.signal,
      });
      const cdnJson = await cdnRes.json().catch(() => null);
      if (!cdnRes.ok) {
        setPolicies([]);
        setPolicyNote(apiErrorMessage(cdnJson, 'Cache policies could not be listed. Type a stored policy name to probe /c/.'));
        return;
      }
      const listed = extractDeskRows(cdnJson).map((row) => ({
        id: row.id,
        name: row.name,
        status: row.status,
        originUrl: meta(row, 'originUrl') || meta(row, 'origin_url'),
      }));
      setPolicies(listed);
      setPolicyNote(listed.length ? null : 'No cache policy is stored yet. Cache answers at /c/<policy>/ after a policy exists.');
      setProbePolicy((prev) => prev || listed[0]?.name || '');
    } catch {
      setPolicies([]);
      setPolicyNote('Cache policy list timed out or is unavailable. Type a stored policy name to probe /c/.');
    } finally {
      window.clearTimeout(timer);
    }
  }, []);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    if (hasData) setRefreshing(true);
    else setLoading(true);
    try {
      const catalogRes = await timedFetch(`/api/portal/catalog?kind=${encodeURIComponent(KIND)}`, {
        cache: 'no-store',
        credentials: 'include',
      });
      const json = await catalogRes.json().catch(() => null);
      if (seq !== loadSeq.current) return;
      if (!catalogRes.ok) {
        setError(apiErrorMessage(json, 'Cache rules could not be loaded.'));
        return;
      }
      const next = extractDeskRows(json);
      setRows(next);
      setSelectedId((prev) => (prev && next.some((row) => row.id === prev) ? prev : next[0]?.id || null));
      setError(null);
      setHasData(true);
      void loadPolicies();
    } catch {
      if (seq !== loadSeq.current) return;
      setError('Cache rules could not be loaded.');
    } finally {
      if (seq === loadSeq.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [hasData, loadPolicies]);

  const { live } = useDeskSync({ path: PATH, onRemoteChange: () => void load() });
  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      `${row.name} ${row.status} ${meta(row, 'hostname')} ${meta(row, 'match')} ${meta(row, 'ttl')} ${eligibility(row)}`
        .toLowerCase()
        .includes(q),
    );
  }, [rows, search]);
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;
  const enabledCount = rows.filter((row) => row.status !== 'disabled').length;
  const bypassCount = rows.filter((row) => row.status !== 'disabled' && eligibility(row) === 'bypass').length;
  const lastPurge = rows
    .map((row) => meta(row, 'lastPurgeAt'))
    .filter(Boolean)
    .sort()
    .at(-1);

  useEffect(() => {
    if (!selected) return;
    setHostname(meta(selected, 'hostname'));
    setMatch(meta(selected, 'match') || '/assets');
    setTtl(meta(selected, 'ttl') || '3600');
    setSkip(eligibility(selected) === 'bypass' ? 'on' : 'off');
    setPriority(meta(selected, 'priority') || '100');
    setDeleteConfirm(false);
  }, [selected]);

  useEffect(() => {
    if (!selected || (activeLeaf !== 'settings' && activeLeaf !== 'purge')) {
      setEvents([]);
      return;
    }
    void (async () => {
      try {
        const res = await timedFetch('/api/portal/catalog', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: KIND, id: selected.id, action: 'list' }),
        });
        const json = await res.json().catch(() => null);
        const listed = Array.isArray(json?.data?.events) ? json.data.events : Array.isArray(json?.events) ? json.events : [];
        setEvents(
          listed.map((item: Record<string, unknown>, index: number) => ({
            id: String(item.id || index),
            action: String(item.action || 'event'),
            detail: String(item.detail || ''),
            created_at: String(item.created_at || ''),
          })),
        );
      } catch {
        setEvents([]);
      }
    })();
  }, [selected, activeLeaf]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const res = await timedFetch('/api/portal/catalog', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: KIND, ...body }),
      });
      const json = await res.json().catch(() => null);
      setBusy(false);
      if (!res.ok) {
        setError(apiErrorMessage(json, 'The cache rule request was not saved.'));
        return false;
      }
    } catch {
      setBusy(false);
      setError('The cache rule request was not saved.');
      return false;
    }
    await load();
    return true;
  }

  function validateDraft(input: { hostname: string; match: string; ttl: string; skip: string; priority: string }) {
    const host = input.hostname.trim() ? sanitizeHostname(input.hostname) : '';
    if (input.hostname.trim() && !host) {
      setError('Hostname must be a public name such as app.example.com.');
      return null;
    }
    const safeMatch = sanitizeCacheRuleMatch(input.match);
    if (!safeMatch) {
      setError('Match must be a path such as /assets, or /* for every path.');
      return null;
    }
    const bypass = input.skip === 'on';
    const safeTtl = sanitizeCacheRuleTtl(input.ttl, bypass);
    if (safeTtl == null) {
      setError('TTL must be a whole number of seconds from 0 to 86400. Use bypass or TTL 0 to skip cache.');
      return null;
    }
    return {
      hostname: host || '',
      match: safeMatch,
      ttl: String(safeTtl),
      skip: bypass || safeTtl === 0 ? 'on' : 'off',
      priority: String(sanitizeCacheRulePriority(input.priority)),
    };
  }

  async function create() {
    const safeName = sanitizeCatalogName(name);
    if (!safeName) {
      setError('Name must be 2–63 characters of letters, numbers, or hyphens.');
      return;
    }
    const draft = validateDraft({ hostname: createHost, match: createMatch, ttl: createTtl, skip: createSkip, priority: createPriority });
    if (!draft) return;
    const ok = await post({ name: safeName, metadata: draft });
    if (!ok) return;
    setName('');
    setCreateMatch('/assets');
    setCreateTtl('3600');
    setCreateSkip('off');
    setCreatePriority('100');
    setNotice(
      draft.skip === 'on'
        ? 'Bypass rule stored. Matching /c/ paths skip the origin cache on this deployment.'
        : `Cache rule stored. Matching /c/ paths use TTL ${draft.ttl}s on this deployment.`,
    );
  }

  async function saveFields() {
    if (!selected) return;
    const draft = validateDraft({ hostname, match, ttl, skip, priority });
    if (!draft) return;
    for (const [key, value] of Object.entries(draft)) {
      const ok = await post({ id: selected.id, action: 'settings', payload: { key, value } });
      if (!ok) return;
    }
    setNotice('Cache rule saved. Matching /c/ responses on this deployment use the stored TTL or bypass.');
  }

  async function purgeSelected() {
    if (!selected) return;
    if (await post({ id: selected.id, action: 'purge' })) {
      setPurgeConfirm(false);
      setNotice('In-process origin cache purged for cache policies on this account. The next /c/ GET is a MISS unless bypass is on.');
    }
  }

  async function toggle() {
    if (!selected) return;
    const action = selected.status === 'disabled' ? 'enable' : 'disable';
    if (await post({ id: selected.id, action })) {
      setNotice(
        action === 'disable'
          ? 'Rule disabled. /c/ ignores it until you enable it again.'
          : 'Rule enabled. Matching /c/ paths use this rule on this deployment.',
      );
    }
  }

  async function remove() {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await timedFetch(`/api/portal/catalog?id=${encodeURIComponent(selected.id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json().catch(() => null);
      setBusy(false);
      if (!res.ok) {
        setError(apiErrorMessage(json, 'The cache rule was not deleted.'));
        return;
      }
    } catch {
      setBusy(false);
      setError('The cache rule was not deleted.');
      return;
    }
    setDeleteConfirm(false);
    setNotice('Cache rule deleted. Empty stays empty.');
    await load();
  }

  async function runProbe() {
    const policy = probePolicy.trim();
    if (!policy) {
      setError('Enter a stored cache policy name to probe /c/<policy>/.');
      return;
    }
    const path = probePath.trim() || '/';
    const url = `/c/${encodeURIComponent(policy)}${path.startsWith('/') ? path : `/${path}`}`;
    setBusy(true);
    setError(null);
    setProbe(null);
    try {
      const first = await timedFetch(url, { cache: 'no-store' }, 20000);
      const second = await timedFetch(url, { cache: 'no-store' }, 20000);
      setProbe({
        url,
        firstStatus: first.status,
        secondStatus: second.status,
        firstCache: first.headers.get('x-vault-cache') || 'none',
        secondCache: second.headers.get('x-vault-cache') || 'none',
        ttl: second.headers.get('x-vault-cache-ttl') || first.headers.get('x-vault-cache-ttl') || 'unpublished',
        rule: second.headers.get('x-vault-cache-rule') || first.headers.get('x-vault-cache-rule') || 'unpublished',
        cacheControl: second.headers.get('cache-control') || first.headers.get('cache-control') || 'unpublished',
      });
      if (!first.ok) setError(`Probe ${url} returned HTTP ${first.status}.`);
    } catch {
      setError('The /c/ probe could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  const createForm = (
    <div className="space-y-3 rounded border border-hairline p-3">
      <p className="text-sm font-medium">Create cache rule</p>
      <p className="text-xs text-text-muted-v4">
        Lower priority wins. Bypass or TTL 0 skips the in-process origin cache. Rules apply on /c/&lt;policy&gt;/ on this deployment.
      </p>
      <div className="grid gap-2 md:grid-cols-3">
        <label className="text-xs text-text-muted-v4">
          Name
          <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="assets-rule" />
        </label>
        <label className="text-xs text-text-muted-v4">
          Hostname
          <input
            className={inputClass}
            value={createHost}
            onChange={(event) => setCreateHost(event.target.value)}
            placeholder="optional, all hosts if empty"
          />
        </label>
        <label className="text-xs text-text-muted-v4">
          Match
          <input className={inputClass} value={createMatch} onChange={(event) => setCreateMatch(event.target.value)} placeholder="/assets" />
        </label>
        <label className="text-xs text-text-muted-v4">
          Eligibility
          <select className={inputClass} value={createSkip} onChange={(event) => setCreateSkip(event.target.value)}>
            <option value="off">Cache eligible</option>
            <option value="on">Bypass cache</option>
          </select>
        </label>
        <label className="text-xs text-text-muted-v4">
          TTL seconds
          <input className={inputClass} value={createTtl} onChange={(event) => setCreateTtl(event.target.value)} disabled={createSkip === 'on'} />
        </label>
        <label className="text-xs text-text-muted-v4">
          Priority
          <input className={inputClass} value={createPriority} onChange={(event) => setCreatePriority(event.target.value)} />
        </label>
      </div>
      <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>
        Create rule
      </ConsoleBtn>
    </div>
  );

  const ruleTable = (
    <div className="overflow-x-auto rounded border border-hairline">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-text-muted-v4">
          <tr>
            <th className="p-2">Name</th>
            <th className="p-2">Priority</th>
            <th className="p-2">Hostname</th>
            <th className="p-2">Match</th>
            <th className="p-2">Eligibility</th>
            <th className="p-2">TTL</th>
            <th className="p-2">Status</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((row) => (
            <tr key={row.id} className={`border-t border-hairline ${selected?.id === row.id ? 'bg-ink-surface' : ''}`}>
              <td className="p-2">
                <button type="button" className="font-medium" onClick={() => setSelectedId(row.id)}>
                  {row.name}
                </button>
              </td>
              <td className="p-2 text-text-muted-v4">{meta(row, 'priority') || '100'}</td>
              <td className="p-2 text-text-muted-v4">{meta(row, 'hostname') || 'All hosts'}</td>
              <td className="p-2 text-text-muted-v4">{meta(row, 'match') || '/'}</td>
              <td className="p-2 text-text-muted-v4">{eligibility(row) === 'bypass' ? 'Bypass' : 'Cache'}</td>
              <td className="p-2 text-text-muted-v4">{eligibility(row) === 'bypass' ? '—' : meta(row, 'ttl') || '3600'}</td>
              <td className="p-2">{statusLabel(row.status)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const inspector = selected ? (
    <div className="space-y-2 rounded border border-hairline p-3">
      <p className="text-sm font-medium">{selected.name}</p>
      <p className="text-xs text-text-muted-v4">
        {statusLabel(selected.status)} · {eligibility(selected) === 'bypass' ? 'Bypass cache' : `TTL ${meta(selected, 'ttl') || '3600'}s`}
      </p>
      <label className="block text-xs text-text-muted-v4">
        Hostname
        <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
      </label>
      <label className="block text-xs text-text-muted-v4">
        Match
        <input className={inputClass} value={match} onChange={(event) => setMatch(event.target.value)} />
      </label>
      <label className="block text-xs text-text-muted-v4">
        Eligibility
        <select className={inputClass} value={skip} onChange={(event) => setSkip(event.target.value)}>
          <option value="off">Cache eligible</option>
          <option value="on">Bypass cache</option>
        </select>
      </label>
      <label className="block text-xs text-text-muted-v4">
        TTL seconds
        <input className={inputClass} value={ttl} onChange={(event) => setTtl(event.target.value)} disabled={skip === 'on'} />
      </label>
      <label className="block text-xs text-text-muted-v4">
        Priority
        <input className={inputClass} value={priority} onChange={(event) => setPriority(event.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveFields()}>
          Save rule
        </ConsoleBtn>
        <ConsoleBtn disabled={busy} onClick={() => void toggle()}>
          {selected.status === 'disabled' ? 'Enable' : 'Disable'}
        </ConsoleBtn>
        {deleteConfirm ? (
          <>
            <ConsoleBtn variant="danger" disabled={busy} onClick={() => void remove()}>
              Confirm delete
            </ConsoleBtn>
            <ConsoleBtn disabled={busy} onClick={() => setDeleteConfirm(false)}>
              Cancel
            </ConsoleBtn>
          </>
        ) : (
          <ConsoleBtn variant="danger" disabled={busy} onClick={() => setDeleteConfirm(true)}>
            Delete
          </ConsoleBtn>
        )}
      </div>
    </div>
  ) : null;

  const probePanel = (
    <div className="space-y-2 rounded border border-hairline p-3">
      <p className="text-sm font-medium">Probe /c/ cache</p>
      <p className="text-xs text-text-muted-v4">
        Two GETs against this deployment. Eligible paths should report MISS then HIT. Bypass reports SKIP. Hit ratios stay unpublished.
      </p>
      <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <label className="text-xs text-text-muted-v4">
          Cache policy
          {policies.length ? (
            <select className={inputClass} value={probePolicy} onChange={(event) => setProbePolicy(event.target.value)}>
              {policies.map((policy) => (
                <option key={policy.id} value={policy.name}>
                  {policy.name}
                </option>
              ))}
            </select>
          ) : (
            <input className={inputClass} value={probePolicy} onChange={(event) => setProbePolicy(event.target.value)} placeholder="policy-name" />
          )}
        </label>
        <label className="text-xs text-text-muted-v4">
          Path
          <input className={inputClass} value={probePath} onChange={(event) => setProbePath(event.target.value)} placeholder="/assets" />
        </label>
        <div className="flex items-end">
          <ConsoleBtn disabled={busy || loading} onClick={() => void runProbe()}>
            Run probe
          </ConsoleBtn>
        </div>
      </div>
      {policyNote ? <p className="text-xs text-text-muted-v4">{policyNote}</p> : null}
      {probe ? (
        <dl className="grid gap-1 text-xs text-text-secondary-v4 md:grid-cols-2">
          <div>URL {probe.url}</div>
          <div>
            HTTP {probe.firstStatus} then {probe.secondStatus}
          </div>
          <div>
            X-Vault-Cache {probe.firstCache} then {probe.secondCache}
          </div>
          <div>TTL {probe.ttl}</div>
          <div>Rule {probe.rule}</div>
          <div>Cache-Control {probe.cacheControl}</div>
        </dl>
      ) : (
        <p className="text-xs text-text-muted-v4">No probe has been run in this session.</p>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Cache rules"
        description="Path, hostname, TTL, and bypass rules for /c/ origin responses on this deployment."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/delivery', label: 'delivery' },
          { label: 'Cache rules' },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading || busy}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner
        connected={false}
        provider="cache-origin"
        detail="Matching rules set TTL or bypass on /c/<policy>/ origin cache on this deployment. A PoP map stays unpublished."
      />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <HonestMeter label="Rules" value={hasData ? rows.length : null} />
        <HonestMeter label="Active rules" value={hasData ? enabledCount : null} />
        <HonestMeter label="Bypass rules" value={hasData ? bypassCount : null} />
        <HonestMeter label="Cache hit rate" value={null} />
        <HonestMeter label="PoPs" value={null} />
        <HonestMeter label="Bandwidth" value={null} unavailable="Unmetered" />
        <HonestMeter label="Cache policies" value={hasData ? policies.length : null} />
        <HonestMeter label="Last purge" value={hasData ? lastPurge || null : null} unavailable="Not recorded" />
      </div>
      <p className="text-xs text-text-muted-v4">
        Single-deployment origin note: /c/&lt;policy&gt;/ caches the stored origin on the Cache desk. Inventory cacheHitRate is null and pops is
        null. A PoP map stays unpublished.
      </p>
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <p className="text-xs text-text-muted-v4">
        Live sync {live ? 'connected' : 'reconnecting'} · GET /api/portal/catalog?kind=cache-rules
      </p>
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {loading && !hasData ? <p className="text-sm text-text-muted-v4">Loading cache rules…</p> : null}
      {loading && !hasData ? <LeafLoadingPanel label="Cache rules" /> : null}
      {refreshing ? <p className="text-xs text-text-muted-v4">Refreshing cache rules…</p> : null}

      {hasData && !(error && rows.length === 0) && activeLeaf === 'overview' ? (
        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-4">
            <Link href={`${PATH}/rules`} className="rounded border border-hairline p-3 text-sm">
              Configure rules
              <p className="mt-1 text-xs text-text-muted-v4">Create, edit, enable, disable, and delete path rules.</p>
            </Link>
            <Link href={`${PATH}/match`} className="rounded border border-hairline p-3 text-sm">
              Path match
              <p className="mt-1 text-xs text-text-muted-v4">Edit hostname and path match for a saved rule.</p>
            </Link>
            <Link href={`${PATH}/purge`} className="rounded border border-hairline p-3 text-sm">
              Purge origin cache
              <p className="mt-1 text-xs text-text-muted-v4">Drop the in-process cache for cache policies on this account.</p>
            </Link>
            <Link href={`${PATH}/settings`} className="rounded border border-hairline p-3 text-sm">
              Rule settings
              <p className="mt-1 text-xs text-text-muted-v4">Hostname scope, evaluation order, and desk defaults.</p>
            </Link>
          </div>
          {rows.length === 0 ? (
            <ConsoleEmpty
              title="No cache rules"
              hint="Create a path match and TTL. Empty is not a live cache with a zero hit rate. Unmatched /c/ paths use the cache policy TTL."
              action={
                <Link href={`${PATH}/rules`} className="text-sm underline">
                  Create the first rule
                </Link>
              }
            />
          ) : (
            ruleTable
          )}
          {probePanel}
        </div>
      ) : null}

      {hasData && !(error && rows.length === 0) && (activeLeaf === 'rules' || activeLeaf === 'match') ? (
        <div className="space-y-3">
          {createForm}
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter cache rules" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No cache rules" hint="Create a path match, TTL, or bypass. Empty stays empty." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
              {ruleTable}
              {inspector}
            </div>
          )}
        </div>
      ) : null}

      {hasData && !(error && rows.length === 0) && activeLeaf === 'purge' ? (
        <div className="space-y-3">
          <div className="space-y-2 rounded border border-hairline p-3">
            <p className="text-sm font-medium">Purge in-process origin cache</p>
            <p className="text-xs text-text-muted-v4">
              Purge drops cached /c/ responses for cache policies on this account. A PoP map is not attached. Bypass rules still skip
              cache after purge.
            </p>
            {rows.length === 0 ? (
              <ConsoleEmpty title="Nothing to purge from this desk" hint="Create a cache rule first. Purge is recorded on that rule after the origin cache is dropped." />
            ) : (
              <>
                <label className="block text-xs text-text-muted-v4">
                  Rule to record this purge
                  <select
                    className={inputClass}
                    value={selected?.id || ''}
                    onChange={(event) => setSelectedId(event.target.value)}
                  >
                    {rows.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="text-xs text-text-muted-v4">Last purge {selected ? meta(selected, 'lastPurgeAt') || 'not recorded' : 'not recorded'}</p>
                {purgeConfirm ? (
                  <div className="flex flex-wrap gap-2">
                    <ConsoleBtn variant="danger" disabled={busy || !selected} onClick={() => void purgeSelected()}>
                      Confirm purge
                    </ConsoleBtn>
                    <ConsoleBtn disabled={busy} onClick={() => setPurgeConfirm(false)}>
                      Cancel
                    </ConsoleBtn>
                  </div>
                ) : (
                  <ConsoleBtn variant="primary" disabled={busy || !selected} onClick={() => setPurgeConfirm(true)}>
                    Purge cache
                  </ConsoleBtn>
                )}
              </>
            )}
          </div>
          {events.length ? (
            <div className="overflow-x-auto rounded border border-hairline">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-text-muted-v4">
                  <tr>
                    <th className="p-2">When</th>
                    <th className="p-2">Action</th>
                    <th className="p-2">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((event) => (
                    <tr key={event.id} className="border-t border-hairline">
                      <td className="p-2 text-text-muted-v4">{event.created_at || '—'}</td>
                      <td className="p-2">{event.action}</td>
                      <td className="p-2 text-text-muted-v4">{event.detail || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <ConsoleEmpty title="No purge history yet" hint="Purge events appear here after a successful purge on the selected rule." />
          )}
          {probePanel}
        </div>
      ) : null}

      {hasData && !(error && rows.length === 0) && activeLeaf === 'settings' ? (
        <div className="space-y-3">
          <div className="space-y-2 rounded border border-hairline p-3">
            <p className="text-sm font-medium">Evaluation on this deployment</p>
            <ul className="list-disc space-y-1 pl-5 text-xs text-text-muted-v4">
              <li>Disabled rules are ignored.</li>
              <li>Lower priority numbers win. Equal priority prefers the longer path match.</li>
              <li>An empty hostname matches every host that reaches /c/ on this deployment.</li>
              <li>Unmatched paths use the cache policy TTL. That default is stored on the Cache desk, not here.</li>
              <li>Cache hit rate, PoP count, and bandwidth stay unpublished.</li>
            </ul>
          </div>
          {rows.length === 0 ? (
            <ConsoleEmpty title="No rule selected" hint="Create a cache rule before changing hostname scope or eligibility." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
              {ruleTable}
              {inspector}
            </div>
          )}
          {events.length ? (
            <div className="overflow-x-auto rounded border border-hairline">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-text-muted-v4">
                  <tr>
                    <th className="p-2">When</th>
                    <th className="p-2">Action</th>
                    <th className="p-2">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((event) => (
                    <tr key={event.id} className="border-t border-hairline">
                      <td className="p-2 text-text-muted-v4">{event.created_at || '—'}</td>
                      <td className="p-2">{event.action}</td>
                      <td className="p-2 text-text-muted-v4">{event.detail || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : rows.length ? (
            <ConsoleEmpty title="No desk events yet" hint="Create, save, purge, and delete writes appear here after they succeed." />
          ) : null}
        </div>
      ) : null}

      {hasData && !(error && rows.length === 0) && !['overview', 'rules', 'match', 'purge', 'settings'].includes(activeLeaf) ? (
        <ConsoleEmpty title="Unknown cache-rules leaf" hint="Open Overview, Rules, Match, Purge, or Settings." />
      ) : null}
    </div>
  );
}

export default CacheRulesConsole;
