'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Globe, Loader2, RefreshCw, Search } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import { AutoToolbar, DeskPager, useAutoDesk } from './desk-kit';
import {
  DNS_ZONE_STATUSES,
  adminApiError,
  dnsInventoryEmptyCopy,
  recordMatchesQuery,
  staffNameserverNote,
  summarizeZones,
  zoneMatchesQuery,
  type AdminDnsRecord,
  type AdminDnsZone,
} from '@/lib/admin/dnsDesk';

type DetailCopy = { available?: boolean; detail?: string; title?: string };

function formatWhen(value: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN');
}

export function DnsDesk({
  showToast,
  mode = 'zones',
}: {
  showToast: (t: 'success' | 'error', m: string) => void;
  mode?: 'zones' | 'records';
}) {
  const [zones, setZones] = useState<AdminDnsZone[]>([]);
  const [recordsIndex, setRecordsIndex] = useState<AdminDnsRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [recordQuery, setRecordQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [adapterTitle, setAdapterTitle] = useState('VaultDNS');
  const [adapterDetail, setAdapterDetail] = useState('');
  const [detailRow, setDetailRow] = useState<AdminDnsZone | null>(null);
  const [records, setRecords] = useState<AdminDnsRecord[]>([]);
  const [recordsMeta, setRecordsMeta] = useState<DetailCopy>({});
  const [nameserverNote, setNameserverNote] = useState('');

  const selected = detailRow && detailRow.id === selectedId
    ? detailRow
    : zones.find((row) => row.id === selectedId) || null;
  const stats = useMemo(() => summarizeZones(zones), [zones]);
  const emptyCopy = dnsInventoryEmptyCopy(Boolean(error));

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('list-dns-inventory', mode === 'records' ? { includeRecords: true } : {});
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setZones([]);
        setRecordsIndex([]);
        setError(adminApiError(json, 'DNS inventory could not be loaded.'));
        return;
      }
      const data = (json as {
        data?: {
          zones?: AdminDnsZone[];
          records?: AdminDnsRecord[];
          adapterTitle?: string;
          adapterDetail?: string;
        };
      }).data;
      const list = Array.isArray(data?.zones) ? data.zones : [];
      setZones(list);
      setRecordsIndex(Array.isArray(data?.records) ? data.records : []);
      setAdapterTitle(data?.adapterTitle || 'VaultDNS');
      setAdapterDetail(data?.adapterDetail || '');
      setSelectedId((prev) => (prev && list.some((row) => row.id === prev) ? prev : list[0]?.id || null));
    } catch {
      setZones([]);
      setRecordsIndex([]);
      setError('DNS inventory could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [mode]);

  const loadDetail = useCallback(async (zoneId: string) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await adminFetch('list-dns-inventory', { zoneId });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDetailRow(null);
        setRecords([]);
        setDetailError(adminApiError(json, 'Zone detail could not be loaded.'));
        showToast('error', adminApiError(json, 'Zone detail could not be loaded.'));
        return;
      }
      const data = (json as {
        data?: {
          zone?: AdminDnsZone;
          records?: AdminDnsRecord[];
          recordsMeta?: DetailCopy;
          nameserverNote?: string;
          adapterTitle?: string;
          adapterDetail?: string;
        };
      }).data;
      setDetailRow(data?.zone || null);
      setRecords(Array.isArray(data?.records) ? data.records : []);
      setRecordsMeta(data?.recordsMeta || {});
      setNameserverNote(data?.nameserverNote || '');
      if (data?.adapterTitle) setAdapterTitle(data.adapterTitle);
      if (data?.adapterDetail) setAdapterDetail(data.adapterDetail);
    } catch {
      setDetailRow(null);
      setRecords([]);
      setDetailError('Zone detail could not be loaded.');
      showToast('error', 'Zone detail could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  }, [showToast]);

  useEffect(() => { void loadInventory(); }, [loadInventory]);
  useEffect(() => {
    if (!selectedId) {
      setDetailRow(null);
      setRecords([]);
      setDetailError('');
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filteredZones = useMemo(() => {
    return zones.filter((row) => {
      if (status !== 'all' && row.status !== status) return false;
      return zoneMatchesQuery(row, query);
    });
  }, [zones, query, status]);
  const desk = useAutoDesk(filteredZones, 'dns', { source: zones, skip: ['status'] });

  const filteredIndex = useMemo(() => {
    return recordsIndex.filter((row) => recordMatchesQuery(row, recordQuery || query));
  }, [recordsIndex, recordQuery, query]);
  const indexDesk = useAutoDesk(filteredIndex, 'dns-records', { source: recordsIndex, local: true });

  const visibleRecords = useMemo(() => {
    return records.filter((row) => recordMatchesQuery(row, recordQuery));
  }, [records, recordQuery]);

  return (
    <div className="space-y-3 console-page">
      <div className="console-header">
        <div>
          <h1>{mode === 'records' ? 'DNS records inventory' : 'DNS zones inventory'}</h1>
          <p>
            Staff view of customer zones and stored records. Empty means nothing is stored — public
            resolution, anycast, and query graphs are not shown. PowerDNS API keys are never returned.
          </p>
          <p className="text-[12px] text-muted-foreground mt-1">
            <span className="font-medium text-foreground">{adapterTitle}.</span> {adapterDetail}
          </p>
        </div>
        <button type="button" onClick={() => void loadInventory()} className="console-btn">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="console-stat-strip">
        {[
          { label: 'Zones', value: stats.zones },
          { label: 'Inventory recorded', value: stats.recorded },
          { label: 'Pending delegation', value: stats.pending },
          { label: 'Stored records', value: stats.records },
        ].map((item) => (
          <div key={item.label} className="stat">
            <span className="label">{item.label}</span>
            <span className="value">{item.value}</span>
          </div>
        ))}
      </div>

      <div className="console-toolbar flex flex-wrap gap-2">
        <label className="console-search flex-1">
          <Search aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search zone, owner email, tenant, or nameserver…"
            aria-label="Search DNS zones"
          />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-1.5 rounded-md bg-background border border-border text-[13px]">
          <option value="all">All statuses</option>
          {DNS_ZONE_STATUSES.map((value) => (
            <option key={value} value={value}>{value.replace(/_/g, ' ')}</option>
          ))}
        </select>
      </div>
      <AutoToolbar desk={desk} noSearch />

      {error ? (
        <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-400">{error}</div>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : desk.filtered.length === 0 ? (
        <div className="console-empty">
          <AlertTriangle className="h-5 w-5 text-text-muted-v4 mb-1" />
          <p className="title">{error ? emptyCopy.title : zones.length > 0 ? 'No matching zones' : emptyCopy.title}</p>
          <p className="hint">{error ? emptyCopy.hint : zones.length > 0 ? 'Search or status filter hid every stored row.' : emptyCopy.hint}</p>
        </div>
      ) : (
        <div className="console-split">
          <div className="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Zone</th>
                  <th>Owner</th>
                  <th>Records</th>
                  <th>Status</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {desk.visible.map((row) => (
                  <tr key={row.id} data-selected={selectedId === row.id || undefined} className="cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td>
                      <p className="font-medium console-mono">{row.domain}</p>
                      <p className="console-mono text-text-muted-v4">{row.nameservers.join(', ') || 'No nameservers stored'}</p>
                    </td>
                    <td className="text-[12px]">
                      <p>{row.ownerEmail || 'Email unavailable'}</p>
                      <p className="console-mono text-text-muted-v4">{row.tenantId.slice(0, 8) || '—'}</p>
                    </td>
                    <td className="text-[12px]">{row.recordCount == null ? 'Unavailable' : row.recordCount}</td>
                    <td><span className="console-chip">{row.inventoryStatusLabel}</span></td>
                    <td className="text-[12px]">{formatWhen(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <DeskPager desk={desk} />
            {mode === 'records' ? (
              <div className="border-t border-hairline mt-3 pt-3">
                <label className="console-search mb-2">
                  <Search aria-hidden />
                  <input
                    value={recordQuery}
                    onChange={(e) => setRecordQuery(e.target.value)}
                    placeholder="Search record type, name, content, or TTL…"
                    aria-label="Search DNS records"
                  />
                </label>
                <AutoToolbar desk={indexDesk} noSearch />
                {indexDesk.filtered.length === 0 ? (
                  <p className="text-[12px] text-text-muted-v4 px-1">
                    {recordsIndex.length === 0
                      ? 'No stored records across listed zones. Empty is correct — nothing is simulated.'
                      : 'Search hid every stored record.'}
                  </p>
                ) : (
                  <div><table>
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th>Name</th>
                        <th>Content</th>
                        <th>TTL</th>
                      </tr>
                    </thead>
                    <tbody>
                      {indexDesk.visible.map((row) => (
                        <tr
                          key={row.id}
                          className="cursor-pointer"
                          data-selected={selectedId === row.zoneId || undefined}
                          onClick={() => setSelectedId(row.zoneId)}
                        >
                          <td className="console-mono">{row.type}</td>
                          <td className="console-mono">{row.fqdn || row.name}</td>
                          <td className="console-mono max-w-[220px] truncate">{row.content}</td>
                          <td className="text-[12px]">{row.ttl}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <DeskPager desk={indexDesk} /></div>
                )}
              </div>
            ) : null}
          </div>

          <div className="console-panel p-3 min-h-[280px]">
            {!selected ? (
              <p className="text-[12px] text-text-muted-v4 py-8 text-center">Select a zone for stored records and the PowerDNS probe.</p>
            ) : (
              <div className="space-y-3">
                <div>
                  <h2 className="text-[13px] font-semibold flex items-center gap-1.5"><Globe className="h-3.5 w-3.5" />{selected.domain}</h2>
                  <p className="console-mono text-text-muted-v4 break-all">{selected.id}</p>
                  <p className="text-[11px] text-text-muted-v4 mt-1">{selected.inventoryStatusLabel} · {selected.runtimeStatusLabel}</p>
                </div>
                {detailLoading ? (
                  <div className="flex justify-center py-4"><Loader2 className="h-4 w-4 animate-spin" /></div>
                ) : null}
                {detailError ? (
                  <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-400">{detailError}</div>
                ) : null}
                <dl className="space-y-1.5 text-[12px]">
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Owner</dt><dd>{selected.ownerEmail || 'Email unavailable'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Tenant</dt><dd className="console-mono break-all">{selected.tenantId || '—'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">DNSSEC</dt><dd>{selected.dnssec}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Created</dt><dd>{formatWhen(selected.createdAt)}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Nameservers</dt><dd>{nameserverNote || staffNameserverNote(selected)}</dd></div>
                </dl>
                <p className="text-[12px] text-text-muted-v4">
                  Public resolution is not verified on this desk. Query counts and anycast maps are not collected.
                </p>
                <div className="border-t border-hairline pt-2">
                  <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold mb-2">Stored records</p>
                  {detailLoading ? (
                    <div className="flex justify-center py-6"><Loader2 className="h-4 w-4 animate-spin" /></div>
                  ) : detailError ? (
                    <p className="text-[12px] text-text-muted-v4">Record rows could not be read.</p>
                  ) : recordsMeta.available === false ? (
                    <p className="text-[12px] text-text-muted-v4">{recordsMeta.detail}</p>
                  ) : visibleRecords.length === 0 ? (
                    <p className="text-[12px] text-text-muted-v4">{recordsMeta.detail || 'No record rows are stored for this zone. The desk does not invent public answers.'}</p>
                  ) : (
                    <ul className="space-y-1 max-h-[220px] overflow-auto">
                      {visibleRecords.map((item) => (
                        <li key={item.id} className="text-[12px] border-b border-hairline/60 pb-1">
                          <p className="font-medium console-mono">{item.type} {item.fqdn || item.name}</p>
                          <p className="console-mono text-text-muted-v4 break-all">{item.content}</p>
                          <p className="text-text-muted-v4">
                            TTL {item.ttl}{item.priority != null ? ` · priority ${item.priority}` : ''} · {item.inventoryStatusLabel}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <p className="text-[12px] text-text-muted-v4 border-t border-hairline pt-2">
                  Destructive DNS changes stay on the Action Gateway. This desk does not delete zones. Customer create_record remains confirmation-gated.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
