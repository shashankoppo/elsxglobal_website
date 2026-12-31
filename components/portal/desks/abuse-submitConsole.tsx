'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { catalogProductById, metaText } from '@/lib/portal/catalog-products';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { apiErrorMessage, extractDeskRows, type DeskRow } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';

const KIND = 'abuse-submit';
const inputClass = 'h-8 rounded border border-hairline bg-background px-2 text-sm';
const areaClass = 'min-h-[5.5rem] w-full rounded border border-hairline bg-background px-2 py-1 text-sm';

function slugName(hostname: string, fallback: string): string {
  const raw = (hostname || fallback || 'abuse-report')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  const stamp = Date.now().toString(36);
  const base = raw.length >= 2 ? raw.slice(0, 48) : 'abuse-report';
  return `${base}-${stamp}`.slice(0, 63);
}

export function AbuseSubmitConsole({ leaf }: { leaf?: string }) {
  const service = catalogServiceById(KIND);
  const product = catalogProductById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const activeLeaf = leaf || 'overview';
  const [rows, setRows] = useState<DeskRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [hostname, setHostname] = useState('');
  const [reportType, setReportType] = useState('spam');
  const [detail, setDetail] = useState('');
  const [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/portal/catalog?kind=${encodeURIComponent(KIND)}`, { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'Submitted reports could not be loaded.'));
      setRows([]);
    } else {
      setError(null);
      setRows(extractDeskRows(json));
    }
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: service?.href || '/portal/desk/abuse-submit', onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter && row.status !== statusFilter) return false;
      if (!q) return true;
      return `${row.name} ${row.status} ${Object.values(row.metadata || {}).join(' ')}`.toLowerCase().includes(q);
    });
  }, [rows, search, statusFilter]);

  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  if (!service || !product) {
    return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  }
  if (leaf && !leaves.some((item) => item.id === leaf)) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on this desk." />;
  }

  async function submitReport() {
    if (!hostname.trim() || !detail.trim()) {
      setError('Hostname and detail are required to file a report.');
      return;
    }
    setBusy(true);
    setNotice(null);
    const name = slugName(hostname, 'abuse-report');
    const metadata = { hostname: hostname.trim(), reportType, detail: detail.trim(), review: 'submitted' };
    const submit = await fetch('/api/portal/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: KIND, name, metadata }),
    });
    const submitJson = await submit.json().catch(() => null);
    if (!submit.ok) {
      setBusy(false);
      setError(apiErrorMessage(submitJson, 'The abuse report was not submitted.'));
      return;
    }
    const filed = await fetch('/api/portal/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'abuse-reports',
        name: slugName(hostname, 'filed-report'),
        metadata: { ...metadata, source: 'abuse-submit' },
      }),
    });
    const filedJson = await filed.json().catch(() => null);
    setBusy(false);
    if (!filed.ok) {
      setError(apiErrorMessage(filedJson, 'The submission was stored, but the abuse reports desk did not accept the copy.'));
    } else {
      setError(null);
      setNotice('Abuse report submitted for staff review.');
    }
    setHostname('');
    setDetail('');
    await load();
  }

  async function remove(row: DeskRow) {
    setBusy(true);
    const res = await fetch(`/api/portal/catalog?id=${encodeURIComponent(row.id)}`, { method: 'DELETE' });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) setError(apiErrorMessage(json, 'The submission was not deleted.'));
    await load();
  }

  async function setStatus(row: DeskRow, action: string) {
    setBusy(true);
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: KIND, id: row.id, action }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) setError(apiErrorMessage(json, 'The submission was not updated.'));
    await load();
  }

  async function saveEdit(row: DeskRow, key: string, value: string) {
    setBusy(true);
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: KIND, id: row.id, action: 'settings', payload: { key, value } }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) setError(apiErrorMessage(json, 'The submission was not updated.'));
    await load();
  }

  const showForm = activeLeaf === 'overview' || activeLeaf === 'rules' || activeLeaf === 'records' || activeLeaf === 'submit';

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title={service.label}
        description={service.summary}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/abuse', label: 'Abuse' },
          { label: service.label },
        ]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <ProviderStatusBanner
        connected={false}
        provider="Abuse intake"
        detail="Staff review is queued from the stored report. Submissions persist on this account catalog."
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Submissions" value={loading ? null : rows.length} />
        <HonestMeter label="Open" value={loading ? null : rows.filter((row) => row.status !== 'disabled').length} />
        <HonestMeter label="Closed" value={loading ? null : rows.filter((row) => row.status === 'disabled').length} />
      </div>
      <p className="text-xs text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'}. {product.honesty}</p>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {notice ? <p className="text-sm text-good">{notice}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading submissions…</p> : null}

      {showForm ? (
        <form
          className="space-y-2 rounded border border-hairline p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submitReport();
          }}
        >
          <p className="text-sm font-medium">File an abuse report</p>
          <label className="grid gap-1 text-xs text-text-muted-v4">
            Hostname
            <input value={hostname} onChange={(event) => setHostname(event.target.value)} placeholder="app.example.com" className={inputClass} />
          </label>
          <label className="grid gap-1 text-xs text-text-muted-v4">
            Type
            <select value={reportType} onChange={(event) => setReportType(event.target.value)} className={inputClass}>
              <option value="spam">spam</option>
              <option value="malware">malware</option>
              <option value="copyright">copyright</option>
              <option value="other">other</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs text-text-muted-v4">
            Detail
            <textarea value={detail} onChange={(event) => setDetail(event.target.value)} placeholder="What happened" className={areaClass} />
          </label>
          <ConsoleBtn variant="primary" type="submit" disabled={busy || !hostname.trim() || !detail.trim()}>
            Submit report
          </ConsoleBtn>
        </form>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search submissions">
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={inputClass} aria-label="Filter status">
          <option value="">All statuses</option>
          <option value="recorded">recorded</option>
          <option value="disabled">disabled</option>
        </select>
      </ConsoleToolbar>

      {!loading && filtered.length === 0 ? <ConsoleEmpty title="No submissions" hint={product.emptyHint} /> : null}

      {!loading && filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">Hostname</th>
                  <th className="p-2">Type</th>
                  <th className="p-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline">
                    <td className="p-2">
                      <button type="button" className="font-medium underline" onClick={() => setSelectedId(row.id)}>
                        {row.name}
                      </button>
                    </td>
                    <td className="p-2">{metaText(row.metadata, 'hostname') || '—'}</td>
                    <td className="p-2">{metaText(row.metadata, 'reportType') || '—'}</td>
                    <td className="p-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              <p className="text-xs text-text-muted-v4">{selected.status}</p>
              <p className="text-sm">{metaText(selected.metadata, 'detail') || 'No detail stored.'}</p>
              {activeLeaf === 'settings' ? (
                <label className="grid gap-1 text-xs text-text-muted-v4">
                  Hostname
                  <input
                    defaultValue={metaText(selected.metadata, 'hostname')}
                    className={inputClass}
                    onBlur={(event) => void saveEdit(selected, 'hostname', event.target.value)}
                  />
                </label>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <ConsoleBtn onClick={() => void setStatus(selected, selected.status === 'disabled' ? 'enable' : 'disable')} disabled={busy}>
                  {selected.status === 'disabled' ? 'Reopen' : 'Close'}
                </ConsoleBtn>
                <ConsoleBtn variant="danger" onClick={() => void remove(selected)} disabled={busy}>
                  Delete
                </ConsoleBtn>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default AbuseSubmitConsole;
