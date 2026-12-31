'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { useDeskSync } from '@/hooks/use-desk-sync';

const KIND = 'speed';
const PATH = '/portal/desk/speed';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm text-text-primary-v4';

type ProbeTarget = { path: string; label: string };
type ProbeResult = {
  path: string;
  status: number;
  contentType: string;
  minifyHeader: string | null;
  compressionHeader: string | null;
  contentEncoding: string | null;
  cacheHeader: string | null;
  bodyBytes: number;
  htmlLooksMinified: boolean | null;
  probedAt: string;
  error: string | null;
};
type EventRow = { id?: string; action?: string; detail?: string; created_at?: string };
type NamedResource = { id: string; name: string; domain: string; status: string; origin: string };

function meta(row: DeskRow | null, key: string) {
  if (!row) return '';
  const value = row.metadata?.[key];
  return value == null ? '' : String(value);
}

function flagOn(row: DeskRow, key: string) {
  return meta(row, key) === 'on';
}

function asNamed(value: unknown, originKey = 'origin_url'): NamedResource[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      return {
        id: String(row.id || ''),
        name: String(row.name || ''),
        domain: String(row.domain || ''),
        status: String(row.status || ''),
        origin: String(row[originKey] || ''),
      };
    })
    .filter((row) => row.id && row.name);
}

function dataOf(payload: unknown): Record<string, unknown> {
  const root = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const data = root.data && typeof root.data === 'object' ? (root.data as Record<string, unknown>) : root;
  return data;
}

export function SpeedConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const tail = pathname.replace(/\/+$/, '').split('/').pop() || KIND;
  const activeLeaf = leaf || (tail === KIND ? 'overview' : tail);

  const [rows, setRows] = useState<DeskRow[]>([]);
  const [policies, setPolicies] = useState<NamedResource[]>([]);
  const [projects, setProjects] = useState<NamedResource[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasData, setHasData] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [createHostname, setCreateHostname] = useState('');
  const [createMinify, setCreateMinify] = useState('off');
  const [createCompression, setCreateCompression] = useState('off');
  const [hostname, setHostname] = useState('');
  const [minify, setMinify] = useState('off');
  const [compression, setCompression] = useState('off');
  const [probePath, setProbePath] = useState('');
  const [probe, setProbe] = useState<ProbeResult | null>(null);
  const [probing, setProbing] = useState(false);

  const load = useCallback(async () => {
    if (hasData) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch('/api/portal/speed', { cache: 'no-store', credentials: 'include' });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(apiErrorMessage(json, 'Speed settings could not be loaded.'));
        return;
      }
      const data = dataOf(json);
      const next = extractDeskRows({ data: { resources: data.resources } });
      setRows(next);
      setPolicies(asNamed(data.policies));
      setProjects(asNamed(data.projects, 'domain'));
      setEvents(Array.isArray(data.events) ? (data.events as EventRow[]) : []);
      setSelectedId((prev) => (prev && next.some((row) => row.id === prev) ? prev : next[0]?.id || null));
      setError(null);
      setHasData(true);
    } catch {
      setError('Speed settings could not be loaded.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [hasData]);

  const { live } = useDeskSync({ path: PATH, onRemoteChange: () => void load() });
  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => `${row.name} ${row.status} ${meta(row, 'hostname')}`.toLowerCase().includes(q));
  }, [rows, search]);
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  const probeTargets = useMemo<ProbeTarget[]>(() => {
    const cdn = policies.map((row) => ({
      path: `/c/${encodeURIComponent(row.name)}/`,
      label: `Cache /c/${row.name}/`,
    }));
    const pages = projects.map((row) => ({
      path: `/p/${encodeURIComponent(row.name)}/`,
      label: `Pages /p/${row.name}/`,
    }));
    return [...cdn, ...pages];
  }, [policies, projects]);

  useEffect(() => {
    if (!selected) {
      setHostname('');
      setMinify('off');
      setCompression('off');
      return;
    }
    setHostname(meta(selected, 'hostname'));
    setMinify(meta(selected, 'minify') === 'on' ? 'on' : 'off');
    setCompression(meta(selected, 'compression') === 'on' ? 'on' : 'off');
  }, [selected]);

  useEffect(() => {
    if (!probePath && probeTargets[0]) setProbePath(probeTargets[0].path);
  }, [probePath, probeTargets]);

  const enabledCount = rows.filter((row) => row.status !== 'disabled').length;
  const minifyOn = rows.filter((row) => row.status !== 'disabled' && flagOn(row, 'minify')).length;
  const compressionOn = rows.filter((row) => row.status !== 'disabled' && flagOn(row, 'compression')).length;

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/portal/catalog', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: KIND, ...body }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(apiErrorMessage(json, 'The speed setting request was not saved.'));
        return false;
      }
      await load();
      return true;
    } catch {
      setError('The speed setting request was not saved.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  function readHostname(value: string): string | null {
    if (!value.trim()) return '';
    const host = sanitizeHostname(value);
    if (!host) {
      setError('Hostname must be a public name such as app.example.com, or left blank to match every host on this deployment.');
      return null;
    }
    return host;
  }

  async function create() {
    const safeName = sanitizeCatalogName(name);
    if (!safeName) {
      setError('Name must be 2–63 characters of letters, numbers, or hyphens.');
      return;
    }
    const host = readHostname(createHostname);
    if (host === null) return;
    const ok = await post({ name: safeName, metadata: { hostname: host, minify: createMinify, compression: createCompression } });
    if (!ok) return;
    setName('');
    setCreateHostname('');
    setCreateMinify('off');
    setCreateCompression('off');
    setNotice('Speed setting saved. Matching /c/ and /p/ responses minify and gzip on this deployment.');
  }

  async function saveFields(keys: Array<'hostname' | 'minify' | 'compression'>) {
    if (!selected) return;
    const host = keys.includes('hostname') ? readHostname(hostname) : hostname;
    if (host === null) return;
    const values: Record<string, string> = { hostname: host, minify, compression };
    for (const key of keys) {
      const ok = await post({ id: selected.id, action: 'settings', payload: { key, value: values[key] } });
      if (!ok) return;
    }
    setNotice('Speed flags saved. Probe /c/ or /p/ to confirm X-Vault-Minify and X-Vault-Compression headers.');
  }

  async function toggle() {
    if (!selected) return;
    const action = selected.status === 'disabled' ? 'enable' : 'disable';
    if (await post({ id: selected.id, action })) {
      setNotice(action === 'disable' ? 'Setting disabled. Matching responses skip these flags.' : 'Setting enabled.');
    }
  }

  async function remove() {
    if (!selected) return;
    if (typeof window !== 'undefined' && !window.confirm(`Delete speed setting ${selected.name}?`)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/portal/catalog?id=${encodeURIComponent(selected.id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(apiErrorMessage(json, 'The speed setting was not deleted.'));
        return;
      }
      setNotice('Speed setting deleted. Empty stays empty.');
      await load();
    } catch {
      setError('The speed setting was not deleted.');
    } finally {
      setBusy(false);
    }
  }

  async function runProbe() {
    if (!probePath) {
      setError('Choose a /c/ or /p/ path on this account before probing.');
      return;
    }
    setProbing(true);
    setError(null);
    try {
      const res = await fetch('/api/portal/speed', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: probePath, id: selected?.id || '' }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setProbe(null);
        setError(apiErrorMessage(json, 'The speed probe did not complete.'));
        return;
      }
      const result = dataOf(json).probe as ProbeResult | undefined;
      if (!result) {
        setProbe(null);
        setError('The speed probe returned no header evidence.');
        return;
      }
      setProbe(result);
      setNotice(
        result.error
          ? result.error
          : `Probe ${result.path}: HTTP ${result.status}, minify ${result.minifyHeader || 'absent'}, compression ${result.compressionHeader || result.contentEncoding || 'absent'}.`,
      );
      await load();
    } catch {
      setProbe(null);
      setError('The speed probe did not complete.');
    } finally {
      setProbing(false);
    }
  }

  const knownLeaf = ['overview', 'minify', 'compression', 'probe', 'settings'].includes(activeLeaf);
  const showCreate = activeLeaf === 'overview' || activeLeaf === 'minify' || activeLeaf === 'compression';
  const showRules = activeLeaf === 'overview' || activeLeaf === 'minify' || activeLeaf === 'compression';
  const showHostname = activeLeaf === 'overview' || activeLeaf === 'settings';
  const showProbe = knownLeaf && (activeLeaf === 'overview' || activeLeaf === 'probe' || activeLeaf === 'settings');

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Speed"
        description="Minify and gzip for /c/ and /p/ on this deployment. Flags change real response headers."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/delivery', label: 'delivery' },
          { label: 'Speed' },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading || busy || probing}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner
        connected={false}
        provider="in-process optimizer"
        detail="Enabled settings minify HTML, CSS, and JavaScript and gzip bodies when the client accepts gzip. Matching uses the request host and the Cache or Pages hostname on this origin."
      />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <HonestMeter label="Settings" value={hasData ? rows.length : null} />
        <HonestMeter label="Enabled" value={hasData ? enabledCount : null} />
        <HonestMeter label="Minify on" value={hasData ? minifyOn : null} />
        <HonestMeter label="Gzip on" value={hasData ? compressionOn : null} />
      </div>
      <p className="text-xs text-text-muted-v4">
        Core Web Vitals, savings percentages, and a PoP map stay unpublished. Probe evidence is the response header set from /c/ and /p/.
      </p>
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <p className="text-xs text-text-muted-v4">
        Live sync {live ? 'connected' : 'reconnecting'} · GET /api/portal/speed · POST probe reads X-Vault-Minify and X-Vault-Compression
      </p>
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {loading && !hasData ? <LeafLoadingPanel label="Speed" /> : null}
      {refreshing ? <p className="text-xs text-text-muted-v4">Refreshing speed settings…</p> : null}
      {!knownLeaf ? (
        <ConsoleEmpty title="Unknown leaf" hint="That Speed sub-page is not on this desk. Use the tabs to open a listed leaf." />
      ) : null}

      {showCreate && hasData ? (
        <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-5">
          <label className="text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="app-speed" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Hostname
            <input
              className={inputClass}
              value={createHostname}
              onChange={(event) => setCreateHostname(event.target.value)}
              placeholder="blank matches every host"
            />
          </label>
          <label className="text-xs text-text-muted-v4">
            Minify
            <select className={inputClass} value={createMinify} onChange={(event) => setCreateMinify(event.target.value)}>
              <option value="off">off</option>
              <option value="on">on</option>
            </select>
          </label>
          <label className="text-xs text-text-muted-v4">
            Gzip
            <select className={inputClass} value={createCompression} onChange={(event) => setCreateCompression(event.target.value)}>
              <option value="off">off</option>
              <option value="on">on</option>
            </select>
          </label>
          <div className="flex items-end">
            <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>
              Save setting
            </ConsoleBtn>
          </div>
        </div>
      ) : null}

      {activeLeaf === 'minify' || activeLeaf === 'compression' ? (
        <p className="text-xs text-text-muted-v4">
          Configure minify and gzip on a saved setting. HTML, CSS, and JavaScript are minified. Other content types can still gzip.
        </p>
      ) : null}
      {activeLeaf === 'settings' ? (
        <p className="text-xs text-text-muted-v4">
          Blank hostname matches every request host on this deployment. A stored hostname matches that name, its subdomains, the Cache policy domain, or the Pages project domain.
        </p>
      ) : null}
      {activeLeaf === 'probe' ? (
        <div className="space-y-2 rounded border border-hairline p-3">
          <p className="text-sm font-medium">Response probe</p>
          <p className="text-xs text-text-muted-v4">
            Probe a /c/ or /p/ path on this origin. Minify and gzip run on each response. There is no stored optimized copy. Origin cache purge lives on{' '}
            <Link className="underline" href="/portal/desk/cache-rules">
              Cache rules
            </Link>{' '}
            and{' '}
            <Link className="underline" href="/portal/cloud/cdn">
              Cache
            </Link>
            .
          </p>
        </div>
      ) : null}

      {knownLeaf && hasData ? <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter speed settings" /> : null}
      {knownLeaf && hasData && filtered.length === 0 ? (
        <ConsoleEmpty
          title="No speed settings"
          hint={
            activeLeaf === 'overview' || activeLeaf === 'minify' || activeLeaf === 'compression'
              ? 'Save minify and gzip flags for a hostname. Empty is not a live optimizer with a perfect score.'
              : 'Save a speed setting on Minify or Compression before using this leaf.'
          }
        />
      ) : null}

      {knownLeaf && hasData && filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">Hostname</th>
                  <th className="p-2">Minify</th>
                  <th className="p-2">Gzip</th>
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
                    <td className="p-2 text-text-muted-v4">{meta(row, 'hostname') || 'every host'}</td>
                    <td className="p-2 text-text-muted-v4">{meta(row, 'minify') || 'off'}</td>
                    <td className="p-2 text-text-muted-v4">{meta(row, 'compression') || 'off'}</td>
                    <td className="p-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-2 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              <p className="text-xs text-text-muted-v4">
                Last probe {meta(selected, 'lastProbeAt') || 'not run'} · minify {meta(selected, 'lastProbeMinify') || 'unknown'} · gzip{' '}
                {meta(selected, 'lastProbeCompression') || 'unknown'}
              </p>
              {showHostname ? (
                <label className="block text-xs text-text-muted-v4">
                  Hostname
                  <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} placeholder="blank matches every host" />
                </label>
              ) : null}
              {showRules && (activeLeaf === 'overview' || activeLeaf === 'minify') ? (
                <label className="block text-xs text-text-muted-v4">
                  Minify
                  <select className={inputClass} value={minify} onChange={(event) => setMinify(event.target.value)}>
                    <option value="off">off</option>
                    <option value="on">on</option>
                  </select>
                </label>
              ) : null}
              {showRules && (activeLeaf === 'overview' || activeLeaf === 'compression') ? (
                <label className="block text-xs text-text-muted-v4">
                  Gzip
                  <select className={inputClass} value={compression} onChange={(event) => setCompression(event.target.value)}>
                    <option value="off">off</option>
                    <option value="on">on</option>
                  </select>
                </label>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {activeLeaf === 'minify' ? (
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveFields(['minify'])}>
                    Save minify
                  </ConsoleBtn>
                ) : null}
                {activeLeaf === 'compression' ? (
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveFields(['compression'])}>
                    Save compression
                  </ConsoleBtn>
                ) : null}
                {activeLeaf === 'settings' ? (
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveFields(['hostname'])}>
                    Save hostname
                  </ConsoleBtn>
                ) : null}
                {activeLeaf === 'overview' ? (
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveFields(['hostname', 'minify', 'compression'])}>
                    Save setting
                  </ConsoleBtn>
                ) : null}
                <ConsoleBtn disabled={busy} onClick={() => void toggle()}>
                  {selected.status === 'disabled' ? 'Enable' : 'Disable'}
                </ConsoleBtn>
                <ConsoleBtn variant="danger" disabled={busy} onClick={() => void remove()}>
                  Delete
                </ConsoleBtn>
              </div>
            </div>
          ) : (
            <ConsoleEmpty title="Select a setting" hint="Choose a row to edit flags, enable, disable, or delete." />
          )}
        </div>
      ) : null}

      {showProbe ? (
        <div className="space-y-3 rounded border border-hairline p-3">
          <p className="text-sm font-medium">Response probe</p>
          <p className="text-xs text-text-muted-v4">
            The probe requests a /c/ or /p/ path on this origin with Accept-Encoding: gzip and reports X-Vault-Minify, X-Vault-Compression, and Content-Encoding.
          </p>
          {loading && !hasData ? <p className="text-sm text-text-muted-v4">Loading probe targets…</p> : null}
          {hasData && probeTargets.length === 0 ? (
            <ConsoleEmpty
              title="No /c/ or /p/ targets"
              hint="Create a Cache policy or Pages project on this account, then probe that path. Empty is not a successful optimizer run."
            />
          ) : null}
          {hasData && probeTargets.length > 0 ? (
            <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_auto]">
              <label className="text-xs text-text-muted-v4">
                Path
                <select className={inputClass} value={probePath} onChange={(event) => setProbePath(event.target.value)}>
                  {probeTargets.map((item) => (
                    <option key={item.path} value={item.path}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-end">
                <ConsoleBtn variant="primary" disabled={probing || busy} onClick={() => void runProbe()}>
                  {probing ? 'Probing…' : 'Probe headers'}
                </ConsoleBtn>
              </div>
            </div>
          ) : null}
          {probing ? <p className="text-sm text-text-muted-v4">Requesting {probePath}…</p> : null}
          {probe ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <tbody>
                  <tr className="border-t border-hairline">
                    <th className="p-2 text-xs text-text-muted-v4">Path</th>
                    <td className="p-2">{probe.path}</td>
                  </tr>
                  <tr className="border-t border-hairline">
                    <th className="p-2 text-xs text-text-muted-v4">HTTP</th>
                    <td className="p-2">{probe.error || probe.status}</td>
                  </tr>
                  <tr className="border-t border-hairline">
                    <th className="p-2 text-xs text-text-muted-v4">Content-Type</th>
                    <td className="p-2">{probe.contentType || '—'}</td>
                  </tr>
                  <tr className="border-t border-hairline">
                    <th className="p-2 text-xs text-text-muted-v4">X-Vault-Minify</th>
                    <td className="p-2">{probe.minifyHeader || 'absent'}</td>
                  </tr>
                  <tr className="border-t border-hairline">
                    <th className="p-2 text-xs text-text-muted-v4">X-Vault-Compression</th>
                    <td className="p-2">{probe.compressionHeader || 'absent'}</td>
                  </tr>
                  <tr className="border-t border-hairline">
                    <th className="p-2 text-xs text-text-muted-v4">Content-Encoding</th>
                    <td className="p-2">{probe.contentEncoding || 'absent'}</td>
                  </tr>
                  <tr className="border-t border-hairline">
                    <th className="p-2 text-xs text-text-muted-v4">Body bytes</th>
                    <td className="p-2">{probe.bodyBytes}</td>
                  </tr>
                  <tr className="border-t border-hairline">
                    <th className="p-2 text-xs text-text-muted-v4">HTML whitespace collapsed</th>
                    <td className="p-2">{probe.htmlLooksMinified == null ? 'not HTML' : probe.htmlLooksMinified ? 'yes' : 'no'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeLeaf === 'settings' ? (
        <div className="space-y-2 rounded border border-hairline p-3">
          <p className="text-sm font-medium">Desk events</p>
          {loading && !hasData ? <p className="text-sm text-text-muted-v4">Loading events…</p> : null}
          {hasData && events.length === 0 ? (
            <ConsoleEmpty title="No speed events" hint="Creates, saves, probes, and deletes write catalog events. Empty stays empty." />
          ) : null}
          {hasData && events.length > 0 ? (
            <ul className="space-y-1 text-xs text-text-muted-v4">
              {events.map((event, index) => (
                <li key={event.id || `${event.created_at}-${index}`}>
                  {event.created_at || 'unknown time'} · {event.action || 'event'} · {event.detail || 'no detail'}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default SpeedConsole;
