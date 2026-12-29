'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw, Search, Send } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import { AutoToolbar, DeskPager, useAutoDesk } from './desk-kit';
import { QUEUE_STATUSES } from '@/lib/queues/inventory';
import {
  adminApiError,
  queueMatchesQuery,
  queuesInventoryEmptyCopy,
  summarizeQueues,
  type AdminQueue,
  type AdminQueueMessageMeta,
} from '@/lib/admin/queuesDesk';

type DetailCopy = { available?: boolean; detail?: string; title?: string };

function formatWhen(value: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN');
}

export function QueuesDesk({ showToast }: { showToast: (t: 'success' | 'error', m: string) => void }) {
  const [queues, setQueues] = useState<AdminQueue[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [adapterTitle, setAdapterTitle] = useState('VaultQueues');
  const [adapterDetail, setAdapterDetail] = useState('');
  const [detailQueue, setDetailQueue] = useState<AdminQueue | null>(null);
  const [messages, setMessages] = useState<AdminQueueMessageMeta[]>([]);
  const [messagesMeta, setMessagesMeta] = useState<DetailCopy>({});

  const selected = detailQueue && detailQueue.id === selectedId
    ? detailQueue
    : queues.find((row) => row.id === selectedId) || null;
  const stats = useMemo(() => summarizeQueues(queues), [queues]);
  const emptyCopy = queuesInventoryEmptyCopy(Boolean(error));

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('list-queues-inventory', {});
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setQueues([]);
        setError(adminApiError(json, 'Queues inventory could not be loaded.'));
        return;
      }
      const data = (json as { data?: { queues?: AdminQueue[]; adapterTitle?: string; adapterDetail?: string } }).data;
      const list = Array.isArray(data?.queues) ? data.queues : [];
      setQueues(list);
      setAdapterTitle(data?.adapterTitle || 'VaultQueues');
      setAdapterDetail(data?.adapterDetail || '');
      setSelectedId((prev) => (prev && list.some((row) => row.id === prev) ? prev : list[0]?.id || null));
    } catch {
      setQueues([]);
      setError('Queues inventory could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (queueId: string) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await adminFetch('list-queues-inventory', { queueId });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDetailQueue(null);
        setMessages([]);
        setDetailError(adminApiError(json, 'Queue detail could not be loaded.'));
        showToast('error', adminApiError(json, 'Queue detail could not be loaded.'));
        return;
      }
      const data = (json as {
        data?: {
          queue?: AdminQueue;
          messages?: AdminQueueMessageMeta[];
          messagesMeta?: DetailCopy;
          adapterTitle?: string;
          adapterDetail?: string;
        };
      }).data;
      setDetailQueue(data?.queue || null);
      setMessages(Array.isArray(data?.messages) ? data.messages : []);
      setMessagesMeta(data?.messagesMeta || {});
      if (data?.adapterTitle) setAdapterTitle(data.adapterTitle);
      if (data?.adapterDetail) setAdapterDetail(data.adapterDetail);
    } catch {
      setDetailQueue(null);
      setMessages([]);
      setDetailError('Queue detail could not be loaded.');
      showToast('error', 'Queue detail could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  }, [showToast]);

  useEffect(() => { void loadInventory(); }, [loadInventory]);
  useEffect(() => {
    if (!selectedId) {
      setDetailQueue(null);
      setMessages([]);
      setDetailError('');
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filtered = useMemo(() => {
    return queues.filter((row) => {
      if (status !== 'all' && row.status !== status) return false;
      return queueMatchesQuery(row, query);
    });
  }, [queues, query, status]);
  const desk = useAutoDesk(filtered, 'queues', { source: queues, skip: ['status'] });

  return (
    <div className="space-y-3 console-page">
      <div className="console-header">
        <div>
          <h1>VaultQueues inventory</h1>
          <p>
            Staff view of customer queues. Empty means nothing is stored. Publish, consume, and purge
            stay unavailable. Exactly-once delivery and a live queue fleet are not shown.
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
          { label: 'Queues', value: stats.queues },
          { label: 'Recorded', value: stats.recorded },
          { label: 'Paused', value: stats.paused },
          { label: 'Stored message rows', value: stats.storedMessages == null ? 'Unavailable' : stats.storedMessages },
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
            placeholder="Search queue, failed-queue, owner email, or tenant…"
            aria-label="Search queues"
          />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-1.5 rounded-md bg-background border border-border text-[13px]">
          <option value="all">All statuses</option>
          {QUEUE_STATUSES.map((value) => (
            <option key={value} value={value}>{value}</option>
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
          <p className="title">{error ? emptyCopy.title : queues.length > 0 ? 'No matching queues' : emptyCopy.title}</p>
          <p className="hint">{error ? emptyCopy.hint : queues.length > 0 ? 'Search or status filter hid every stored row.' : emptyCopy.hint}</p>
        </div>
      ) : (
        <div className="console-split">
          <div className="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Queue</th>
                  <th>Owner</th>
                  <th>Max length</th>
                  <th>Failed queue</th>
                  <th>Status</th>
                  <th>Broker probe</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {desk.visible.map((row) => (
                  <tr key={row.id} data-selected={selectedId === row.id || undefined} className="cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td>
                      <p className="font-medium console-mono">{row.name}</p>
                      <p className="console-mono text-text-muted-v4">{row.id.slice(0, 8)}</p>
                    </td>
                    <td className="text-[12px]">
                      <p>{row.ownerEmail || 'Email unavailable'}</p>
                      <p className="console-mono text-text-muted-v4">{row.tenantId.slice(0, 8) || '—'}</p>
                    </td>
                    <td className="text-[12px]">{row.maxLength == null ? 'Not stored' : row.maxLength}</td>
                    <td className="console-mono text-[12px]">{row.deadLetterQueue || 'None stored'}</td>
                    <td><span className="console-chip">{row.inventoryStatusLabel}</span></td>
                    <td className="text-[12px]">{row.brokerProbeLabel}</td>
                    <td className="text-[12px]">{formatWhen(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <DeskPager desk={desk} />
          </div>

          <div className="console-panel p-3 min-h-[280px]">
            {!selected ? (
              <p className="text-[12px] text-text-muted-v4 py-8 text-center">Select a queue for stored fields and broker status.</p>
            ) : (
              <div className="space-y-3">
                <div>
                  <h2 className="text-[13px] font-semibold flex items-center gap-1.5"><Send className="h-3.5 w-3.5" />{selected.name}</h2>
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
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Max length</dt><dd>{selected.maxLength == null ? 'Not stored' : selected.maxLength}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Failed queue</dt><dd className="console-mono">{selected.deadLetterQueue || 'None stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Durable</dt><dd>{selected.durable ? 'Stored as durable' : 'Stored as non-durable'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Vhost</dt><dd className="console-mono">{selected.vhost || 'Not stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Broker name</dt><dd className="console-mono">{selected.brokerName || 'None recorded'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Created</dt><dd>{formatWhen(selected.createdAt)}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Stored rows</dt><dd>{selected.messageCount == null ? 'Unavailable' : selected.messageCount}</dd></div>
                </dl>
                <p className="text-[12px] text-text-muted-v4">
                  This desk stores account inventory only. Publish, consume, and purge stay unavailable.
                  Exactly-once delivery is not claimed.
                </p>
                <div className="border-t border-hairline pt-2">
                  <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold mb-2">Stored message metadata</p>
                  {detailLoading ? (
                    <div className="flex justify-center py-6"><Loader2 className="h-4 w-4 animate-spin" /></div>
                  ) : detailError ? (
                    <p className="text-[12px] text-text-muted-v4">Message metadata could not be read.</p>
                  ) : messagesMeta.available === false ? (
                    <p className="text-[12px] text-text-muted-v4">{messagesMeta.detail}</p>
                  ) : messages.length === 0 ? (
                    <p className="text-[12px] text-text-muted-v4">{messagesMeta.detail || 'No stored message rows for this queue.'}</p>
                  ) : (
                    <ul className="space-y-1 max-h-[180px] overflow-auto">
                      {messages.map((item) => (
                        <li key={item.id} className="text-[12px] border-b border-hairline/60 pb-1">
                          <p className="console-mono">{item.id.slice(0, 8)}</p>
                          <p className="text-text-muted-v4">{formatWhen(item.createdAt)}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <p className="text-[12px] text-text-muted-v4 border-t border-hairline pt-2">
                  Destructive queue changes stay on the customer desk and Action Gateway. This desk does not delete queues or dump message payloads.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
