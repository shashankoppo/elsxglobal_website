'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Database, Key, Loader2, RefreshCw, Search } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import { AutoToolbar, DeskPager, useAutoDesk } from './desk-kit';
import {
  adminApiError,
  keyMatchesQuery,
  kvInventoryEmptyCopy,
  namespaceMatchesQuery,
  summarizeNamespaces,
  type AdminKvKeyDetail,
  type AdminKvKeyIndex,
  type AdminKvNamespace,
} from '@/lib/admin/kvDesk';

type DetailCopy = { available?: boolean; detail?: string; title?: string };

function formatWhen(value: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN');
}

export function KvDesk({ showToast }: { showToast: (t: 'success' | 'error', m: string) => void }) {
  const [namespaces, setNamespaces] = useState<AdminKvNamespace[]>([]);
  const [keysIndex, setKeysIndex] = useState<AdminKvKeyIndex[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const pendingKeyRef = useRef<string | null>(null);
  const [query, setQuery] = useState('');
  const [keyQuery, setKeyQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [valueLoading, setValueLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [adapterTitle, setAdapterTitle] = useState('VaultKV');
  const [adapterDetail, setAdapterDetail] = useState('');
  const [detailRow, setDetailRow] = useState<AdminKvNamespace | null>(null);
  const [keys, setKeys] = useState<AdminKvKeyIndex[]>([]);
  const [keysMeta, setKeysMeta] = useState<DetailCopy>({});
  const [opened, setOpened] = useState<AdminKvKeyDetail | null>(null);

  const selected = detailRow && detailRow.id === selectedId
    ? detailRow
    : namespaces.find((row) => row.id === selectedId) || null;
  const stats = useMemo(() => summarizeNamespaces(namespaces), [namespaces]);
  const emptyCopy = kvInventoryEmptyCopy(Boolean(error));

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('list-kv-inventory', { includeKeys: true });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNamespaces([]);
        setKeysIndex([]);
        setError(adminApiError(json, 'KV inventory could not be loaded.'));
        return;
      }
      const data = (json as {
        data?: {
          namespaces?: AdminKvNamespace[];
          keys?: AdminKvKeyIndex[];
          adapterTitle?: string;
          adapterDetail?: string;
        };
      }).data;
      const list = Array.isArray(data?.namespaces) ? data.namespaces : [];
      setNamespaces(list);
      setKeysIndex(Array.isArray(data?.keys) ? data.keys : []);
      setAdapterTitle(data?.adapterTitle || 'VaultKV');
      setAdapterDetail(data?.adapterDetail || '');
      setSelectedId((prev) => (prev && list.some((row) => row.id === prev) ? prev : list[0]?.id || null));
    } catch {
      setNamespaces([]);
      setKeysIndex([]);
      setError('KV inventory could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const openKey = useCallback(async (namespaceId: string, key: string) => {
    setSelectedKey(key);
    setValueLoading(true);
    setOpened(null);
    try {
      const res = await adminFetch('list-kv-inventory', { namespaceId, key });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('error', adminApiError(json, 'Stored value could not be loaded.'));
        return;
      }
      const data = (json as { data?: { entry?: AdminKvKeyDetail } }).data;
      setOpened(data?.entry || null);
    } catch {
      showToast('error', 'Stored value could not be loaded.');
    } finally {
      setValueLoading(false);
    }
  }, [showToast]);

  const loadDetail = useCallback(async (namespaceId: string) => {
    setDetailLoading(true);
    setDetailError('');
    setOpened(null);
    setSelectedKey(null);
    try {
      const res = await adminFetch('list-kv-inventory', { namespaceId });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDetailRow(null);
        setKeys([]);
        setDetailError(adminApiError(json, 'Namespace detail could not be loaded.'));
        showToast('error', adminApiError(json, 'Namespace detail could not be loaded.'));
        return;
      }
      const data = (json as {
        data?: {
          namespace?: AdminKvNamespace;
          keys?: AdminKvKeyIndex[];
          keysMeta?: DetailCopy;
          adapterTitle?: string;
          adapterDetail?: string;
        };
      }).data;
      setDetailRow(data?.namespace || null);
      setKeys(Array.isArray(data?.keys) ? data.keys : []);
      setKeysMeta(data?.keysMeta || {});
      if (data?.adapterTitle) setAdapterTitle(data.adapterTitle);
      if (data?.adapterDetail) setAdapterDetail(data.adapterDetail);
      const keyToOpen = pendingKeyRef.current;
      if (keyToOpen) {
        pendingKeyRef.current = null;
        void openKey(namespaceId, keyToOpen);
      }
    } catch {
      setDetailRow(null);
      setKeys([]);
      setDetailError('Namespace detail could not be loaded.');
      showToast('error', 'Namespace detail could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  }, [showToast, openKey]);

  useEffect(() => { void loadInventory(); }, [loadInventory]);
  useEffect(() => {
    if (!selectedId) {
      setDetailRow(null);
      setKeys([]);
      setOpened(null);
      setSelectedKey(null);
      setDetailError('');
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filteredNamespaces = useMemo(() => {
    return namespaces.filter((row) => {
      if (status !== 'all' && row.status !== status) return false;
      if (namespaceMatchesQuery(row, query)) return true;
      return keysIndex.some((entry) => entry.namespaceId === row.id && keyMatchesQuery(entry, query));
    });
  }, [namespaces, keysIndex, query, status]);
  const desk = useAutoDesk(filteredNamespaces, 'kv', { source: namespaces, skip: ['status'] });

  const filteredIndex = useMemo(() => {
    return keysIndex.filter((row) => keyMatchesQuery(row, keyQuery || query));
  }, [keysIndex, keyQuery, query]);
  const indexDesk = useAutoDesk(filteredIndex, 'kv-keys', { source: keysIndex, local: true });

  const visibleKeys = useMemo(() => {
    return keys.filter((row) => keyMatchesQuery(row, keyQuery));
  }, [keys, keyQuery]);

  return (
    <div className="space-y-3 console-page">
      <div className="console-header">
        <div>
          <h1>VaultKV inventory</h1>
          <p>
            Staff view of customer namespaces and stored keys. Empty means nothing is stored.
            Values stay off this list until a key is opened. Edge replication and global read
            latency are not shown.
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
          { label: 'Namespaces', value: stats.namespaces },
          { label: 'Stored keys', value: stats.keys },
          { label: 'Stored size', value: stats.sizeLabel },
          { label: 'Inventory recorded', value: stats.recorded },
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
            placeholder="Search namespace, key, owner email, or tenant…"
            aria-label="Search KV namespaces"
          />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-1.5 rounded-md bg-background border border-border text-[13px]">
          <option value="all">All statuses</option>
          <option value="recorded">Inventory recorded</option>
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
          <p className="title">{error ? emptyCopy.title : namespaces.length > 0 ? 'No matching namespaces' : emptyCopy.title}</p>
          <p className="hint">{error ? emptyCopy.hint : namespaces.length > 0 ? 'Search or status filter hid every stored row.' : emptyCopy.hint}</p>
        </div>
      ) : (
        <div className="console-split">
          <div className="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Namespace</th>
                  <th>Owner</th>
                  <th>Keys</th>
                  <th>Size</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {desk.visible.map((row) => (
                  <tr key={row.id} data-selected={selectedId === row.id || undefined} className="cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td>
                      <p className="font-medium console-mono">{row.name}</p>
                      <p className="text-text-muted-v4">{row.description || 'No description stored'}</p>
                    </td>
                    <td className="text-[12px]">
                      <p>{row.ownerEmail || 'Email unavailable'}</p>
                      <p className="console-mono text-text-muted-v4">{row.tenantId.slice(0, 8) || '—'}</p>
                    </td>
                    <td className="text-[12px]">{row.keyCount == null ? 'Unavailable' : row.keyCount}</td>
                    <td className="text-[12px]">{row.sizeLabel}</td>
                    <td><span className="console-chip">{row.inventoryStatusLabel}</span></td>
                    <td className="text-[12px]">{formatWhen(row.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <DeskPager desk={desk} />
            <div className="border-t border-hairline mt-3 pt-3">
              <label className="console-search mb-2">
                <Search aria-hidden />
                <input
                  value={keyQuery}
                  onChange={(e) => setKeyQuery(e.target.value)}
                  placeholder="Search key name, namespace, size, or TTL…"
                  aria-label="Search KV keys"
                />
              </label>
              <AutoToolbar desk={indexDesk} noSearch />
                {indexDesk.filtered.length === 0 ? (
                <p className="text-[12px] text-text-muted-v4 px-1">
                  {keysIndex.length === 0
                    ? 'No stored keys across listed namespaces. Empty is correct — nothing is simulated.'
                    : 'Search hid every stored key.'}
                </p>
              ) : (
                <div><table>
                  <thead>
                    <tr>
                      <th>Key</th>
                      <th>Namespace</th>
                      <th>Owner</th>
                      <th>Size</th>
                      <th>TTL</th>
                      <th>Updated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {indexDesk.visible.map((row) => (
                      <tr
                        key={row.id}
                        className="cursor-pointer"
                        data-selected={selectedId === row.namespaceId || undefined}
                        onClick={() => {
                          if (selectedId === row.namespaceId) {
                            void openKey(row.namespaceId, row.key);
                          } else {
                            pendingKeyRef.current = row.key;
                            setSelectedId(row.namespaceId);
                          }
                        }}
                      >
                        <td className="console-mono">{row.key}</td>
                        <td className="console-mono">{row.namespaceName}</td>
                        <td className="text-[12px]">{row.ownerEmail || 'Email unavailable'}</td>
                        <td className="text-[12px]">{row.sizeLabel}</td>
                        <td className="text-[12px]">{row.ttlLabel}</td>
                        <td className="text-[12px]">{formatWhen(row.updatedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                  <DeskPager desk={indexDesk} /></div>
              )}
            </div>
          </div>

          <div className="console-panel p-3 min-h-[280px]">
            {!selected ? (
              <p className="text-[12px] text-text-muted-v4 py-8 text-center">Select a namespace for stored keys. Open a key to read its stored value.</p>
            ) : (
              <div className="space-y-3">
                <div>
                  <h2 className="text-[13px] font-semibold flex items-center gap-1.5"><Database className="h-3.5 w-3.5" />{selected.name}</h2>
                  <p className="console-mono text-text-muted-v4 break-all">{selected.id}</p>
                  <p className="text-[11px] text-text-muted-v4 mt-1">{selected.inventoryStatusLabel}</p>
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
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Keys</dt><dd>{selected.keyCount == null ? 'Unavailable' : `${selected.keyCount} · ${selected.sizeLabel}`}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Created</dt><dd>{formatWhen(selected.createdAt)}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Updated</dt><dd>{formatWhen(selected.updatedAt)}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Description</dt><dd>{selected.description || 'None stored'}</dd></div>
                </dl>
                <p className="text-[12px] text-text-muted-v4">
                  This desk stores account inventory only. It does not replicate to edge locations or publish read latency.
                </p>
                <div className="border-t border-hairline pt-2">
                  <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold mb-2">Stored keys</p>
                  {detailLoading ? (
                    <div className="flex justify-center py-6"><Loader2 className="h-4 w-4 animate-spin" /></div>
                  ) : detailError ? (
                    <p className="text-[12px] text-text-muted-v4">Key rows could not be read.</p>
                  ) : keysMeta.available === false ? (
                    <p className="text-[12px] text-text-muted-v4">{keysMeta.detail}</p>
                  ) : visibleKeys.length === 0 ? (
                    <p className="text-[12px] text-text-muted-v4">{keysMeta.detail || 'No key rows are stored for this namespace.'}</p>
                  ) : (
                    <ul className="space-y-1 max-h-[180px] overflow-auto">
                      {visibleKeys.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            className={`w-full text-left text-[12px] border-b border-hairline/60 pb-1 ${selectedKey === item.key ? 'text-foreground' : ''}`}
                            onClick={() => void openKey(item.namespaceId, item.key)}
                          >
                            <p className="font-medium console-mono flex items-center gap-1"><Key className="h-3 w-3" />{item.key}</p>
                            <p className="text-text-muted-v4">
                              {item.sizeLabel} · {item.ttlLabel} · {item.inventoryStatusLabel} · {formatWhen(item.updatedAt)}
                            </p>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {selectedKey ? (
                  <div className="border-t border-hairline pt-2">
                    <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold mb-2">Opened key</p>
                    {valueLoading ? (
                      <div className="flex justify-center py-4"><Loader2 className="h-4 w-4 animate-spin" /></div>
                    ) : opened ? (
                      <div className="space-y-1">
                        <p className="console-mono text-[12px] break-all">{opened.key}</p>
                        <p className="text-[12px] text-text-muted-v4">
                          {opened.sizeLabel} · {opened.ttlLabel}
                          {opened.expiresAt ? ` · expires ${opened.expiresAt.replace('T', ' ').slice(0, 19)} UTC` : ''}
                        </p>
                        <pre className="max-h-40 overflow-auto rounded-md border border-hairline p-2 text-[11px] font-mono whitespace-pre-wrap break-all">
                          {opened.value || '(empty value)'}
                        </pre>
                      </div>
                    ) : (
                      <p className="text-[12px] text-text-muted-v4">The stored value could not be opened.</p>
                    )}
                  </div>
                ) : (
                  <p className="text-[12px] text-text-muted-v4 border-t border-hairline pt-2">
                    Open a key to read the stored customer value. API keys and password hashes from other products are not listed here.
                  </p>
                )}
                <p className="text-[12px] text-text-muted-v4 border-t border-hairline pt-2">
                  Destructive KV changes stay on the customer desk and Action Gateway. This desk does not delete namespaces.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
