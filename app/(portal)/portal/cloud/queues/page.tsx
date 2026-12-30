'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Copy, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import { ActionExecutionResult } from '@/lib/action-gateway/types';
import { CONTACT } from '@/lib/contact';
import { ProductConnect } from '@/components/console/ProductConnect';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { sanitizeDeadLetterName, sanitizeMaxLength, sanitizeQueueName } from '@/lib/queues/inventory';
import { adapterConnected, apiError, dataOf, formatWhen, gatewayPending } from '@/lib/portal/desks/compute-http';

const DESK_WORKFLOW_ID = 'queues';

type CatalogPlan = {
  id: string;
  name: string;
  tier: string;
  monthlyPaise: number;
  features: string[];
};

type QueueItem = {
  id: string;
  name: string;
  durable: boolean;
  maxLength: number | null;
  deadLetterQueue: string | null;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  brokerName: string | null;
  vhost: string | null;
  createdAt: string;
};

type QueueMessage = {
  id: string;
  preview: string;
  createdAt: string;
};

type PendingMutation =
  | { action: 'create_queue'; name: string; durable: boolean; maxLength?: number; dlxName?: string; intentId: string }
  | { action: 'delete_queue'; id: string; intentId: string };

const LEAVES = [
  { id: 'overview', href: '/portal/cloud/queues', label: 'Overview' },
  { id: 'messages', href: '/portal/cloud/queues/messages', label: 'Messages' },
  { id: 'consumers', href: '/portal/cloud/queues/consumers', label: 'Consumers' },
  { id: 'dead-letter', href: '/portal/cloud/queues/dead-letter', label: 'Dead letter' },
  { id: 'metrics', href: '/portal/cloud/queues/metrics', label: 'Metrics' },
  { id: 'settings', href: '/portal/cloud/queues/settings', label: 'Settings' },
];

function formatInr(paise: number) {
  const rupees = Math.trunc(paise / 100);
  const remainder = paise % 100;
  const whole = rupees.toLocaleString('en-IN');
  return remainder ? `₹${whole}.${String(remainder).padStart(2, '0')}` : `₹${whole}`;
}

export default function QueuesManagementPage() {
  const [queues, setQueues] = useState<QueueItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<QueueMessage[]>([]);
  const [messagesTitle, setMessagesTitle] = useState('No message rows on this desk');
  const [messagesDetail, setMessagesDetail] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [backend, setBackend] = useState({ configured: false, reachable: false, title: 'Queue inventory', detail: '' });
  const [honesty, setHonesty] = useState('');
  const [plans, setPlans] = useState<CatalogPlan[]>([]);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDurable, setNewDurable] = useState(true);
  const [newMaxLength, setNewMaxLength] = useState('');
  const [newDlxName, setNewDlxName] = useState('');
  const [publishBody, setPublishBody] = useState('');
  const [formError, setFormError] = useState('');
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [gatewayResult, setGatewayResult] = useState<ActionExecutionResult | null>(null);
  const [pending, setPending] = useState<PendingMutation | null>(null);
  const [receipt, setReceipt] = useState('');
  const [consumed, setConsumed] = useState('');

  const selected = queues.find((row) => row.id === selectedId) || null;
  const connected = adapterConnected(backend);

  const loadDesk = useCallback(async (keepId?: string | null) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/queues', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setQueues([]);
        setSelectedId(null);
        setMessages([]);
        setError(apiError(json, 'Queues could not be loaded.'));
        return;
      }
      const data = dataOf(json);
      const list = Array.isArray(data.queues) ? (data.queues as QueueItem[]) : [];
      setQueues(list);
      const broker = (data.broker || data.backend || {}) as Record<string, unknown>;
      setBackend({
        configured: Boolean(broker.configured),
        reachable: Boolean(broker.reachable),
        title: String(broker.title || (data.backend as { title?: string } | undefined)?.title || 'Queue inventory'),
        detail: String(broker.detail || (data.backend as { detail?: string } | undefined)?.detail || ''),
      });
      setHonesty(typeof data.honesty === 'string' ? data.honesty : '');
      const catalog = data.catalog && typeof data.catalog === 'object' ? (data.catalog as { plans?: CatalogPlan[] }) : {};
      setPlans(Array.isArray(catalog.plans) ? catalog.plans : []);
      setSelectedId((prev) => {
        const wanted = keepId === undefined ? prev : keepId;
        if (wanted && list.some((row) => row.id === wanted)) return wanted;
        return list[0]?.id || null;
      });
    } catch {
      setQueues([]);
      setSelectedId(null);
      setMessages([]);
      setError('Queues could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/cloud/queues?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessages([]);
        setError(apiError(json, 'Queue detail could not be loaded.'));
        return;
      }
      const data = dataOf(json);
      if (data.queue) {
        setQueues((prev) => prev.map((row) => (row.id === (data.queue as QueueItem).id ? (data.queue as QueueItem) : row)));
      }
      setMessages(Array.isArray(data.messages) ? (data.messages as QueueMessage[]) : []);
      const status = data.messagesStatus as { title?: string; detail?: string } | undefined;
      setMessagesTitle(status?.title || 'No message rows on this desk');
      setMessagesDetail(status?.detail || '');
    } catch {
      setMessages([]);
      setError('Queue detail could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useDeskSync({
    path: '/portal/cloud/queues',
    onRemoteChange: () => {
      void loadDesk(selectedId);
    },
  });

  useEffect(() => {
    void loadDesk();
  }, [loadDesk]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return queues;
    return queues.filter((row) =>
      [row.name, row.deadLetterQueue, row.inventoryStatusLabel, row.runtimeStatusLabel]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }, [queues, search]);

  const copyText = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  const mutate = async (payload: Record<string, unknown>, confirmationToken?: string, intentId?: string) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/queues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          options: confirmationToken || intentId ? { confirmationToken, intentId } : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 402) {
        setError(apiError(json, 'Purchase a queues plan before recording a queue.'));
        return false;
      }
      const pendingGateway = gatewayPending(json);
      if (pendingGateway) {
        setGatewayResult(pendingGateway as ActionExecutionResult);
        setGatewayOpen(true);
        return { pending: true as const, intentId: pendingGateway.intentId };
      }
      if (!res.ok || (json as { success?: boolean }).success === false) {
        setError(apiError(json, 'The queue request was not completed.'));
        return false;
      }
      return dataOf(json);
    } catch {
      setError('The queue request was not completed.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const createQueue = async (
    payload: { name: string; durable: boolean; maxLength?: number; dlxName?: string },
    confirmationToken?: string,
    intentId?: string,
  ) => {
    const result = await mutate({ action: 'create_queue', ...payload }, confirmationToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result && result.pending) {
      setPending({ action: 'create_queue', ...payload, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    setShowCreate(false);
    setNewName('');
    setNewMaxLength('');
    setNewDlxName('');
    setFormError('');
    setNotice(`Queue ${payload.name} recorded. Publish, consume, ack, and purge run on this deployment.`);
    await loadDesk((result as { queue?: QueueItem }).queue?.id);
  };

  const deleteQueue = async (id: string, confirmationToken?: string, intentId?: string) => {
    const result = await mutate({ action: 'delete_queue', id }, confirmationToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result && result.pending) {
      setPending({ action: 'delete_queue', id, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    setNotice('Queue record deleted.');
    await loadDesk(null);
  };

  const brokerNotice = async (action: 'publish' | 'purge' | 'consume') => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await fetch('/api/cloud/queues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          queueId: selected.id,
          queueName: selected.name,
          message: action === 'publish' ? publishBody.trim() || `portal-${Date.now()}` : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice(apiError(json, 'The queue action was not completed.'));
        return;
      }
      if (action === 'consume') {
        const data = dataOf(json) as { message?: { body?: string; receipt?: string } | null };
        if (!data.message) {
          setReceipt('');
          setConsumed('');
          setNotice('No available message.');
        } else {
          setReceipt(String(data.message.receipt || ''));
          setConsumed(String(data.message.body || ''));
          setNotice('Message consumed. Ack it within 30 seconds or it becomes available again.');
        }
      } else {
        setNotice(action === 'publish' ? 'Message published.' : 'Queue purged.');
        if (action === 'publish') setPublishBody('');
        if (action === 'purge') {
          setReceipt('');
          setConsumed('');
        }
      }
      await loadDetail(selected.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Queues"
        description="Create a queue, publish a message, then consume and ack it on this deployment."
        breadcrumbs={[
          { href: '/portal/cloud', label: 'Cloud' },
          { label: 'Queues' },
        ]}
        actions={
          <>
            <ConsoleBtn onClick={() => void loadDesk()} disabled={loading || busy}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </ConsoleBtn>
            <ConsoleBtn variant="primary" onClick={() => setShowCreate(true)}>
              <Plus className="h-3.5 w-3.5" /> Create queue
            </ConsoleBtn>
          </>
        }
      />

      <ConsoleTabs items={LEAVES.map((item) => ({ href: item.href, label: item.label, active: item.id === 'overview' }))} />

      <ProviderStatusBanner
        connected={connected}
        provider="Queue broker"
        detail={backend.detail || honesty || 'Publish, consume, ack, and purge still run on this deployment message store.'}
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        <HonestMeter label="Queues" value={queues.length} />
        <HonestMeter label="Stored messages" value={selected ? messages.length : null} unavailable="Select a queue" />
        <HonestMeter label="Available" value={null} />
        <HonestMeter label="Consumer lag" value={null} />
        <HonestMeter label="Throughput" value={null} />
      </div>

      <ProductConnect product="queues" resource={selected?.name} />

      {error ? (
        <div className="rounded border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</div>
      ) : null}
      {notice ? (
        <div className="rounded border border-green-500/30 bg-green-500/10 px-3 py-2 text-xs text-green-300">{notice}</div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 space-y-3">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter queues" />
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-8 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading queues
            </div>
          ) : filtered.length === 0 ? (
            <ConsoleEmpty
              title={queues.length === 0 ? 'No queues on this account' : 'No queues match this filter'}
              hint="Create a queue after a queues plan is on the account."
              action={
                queues.length === 0 ? (
                  <ConsoleBtn variant="primary" onClick={() => setShowCreate(true)}>
                    Create queue
                  </ConsoleBtn>
                ) : null
              }
            />
          ) : (
            <div className="overflow-hidden rounded border border-hairline">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-hairline text-xs text-text-muted-v4">
                  <tr>
                    <th className="px-3 py-2 font-medium">Queue</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr
                      key={row.id}
                      className={`border-b border-hairline last:border-0 cursor-pointer ${
                        selectedId === row.id ? 'bg-signal/5' : ''
                      }`}
                      onClick={() => setSelectedId(row.id)}
                    >
                      <td className="px-3 py-2 font-mono text-xs text-text-primary-v4">{row.name}</td>
                      <td className="px-3 py-2 text-[11px] text-text-muted-v4">
                        {row.inventoryStatusLabel}
                        <span className="block">{row.runtimeStatusLabel}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-8 space-y-3">
          {!selected ? (
            <ConsoleEmpty title="Select a queue" hint="Choose a queue to publish, consume, and inspect stored messages." />
          ) : (
            <>
              <div className="rounded border border-hairline bg-ink-surface p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold font-mono text-text-primary-v4">{selected.name}</h2>
                    <p className="text-[11px] text-text-muted-v4 mt-1">
                      {selected.durable ? 'Durable flag stored' : 'Non-durable flag stored'} · {selected.inventoryStatusLabel}
                    </p>
                    <p className="text-[11px] text-text-secondary-v4 mt-1">{selected.runtimeStatusLabel}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <ConsoleBtn onClick={() => void copyText('id', selected.id)}>
                      <Copy className="h-3.5 w-3.5" /> {copied === 'id' ? 'Copied ID' : 'Copy ID'}
                    </ConsoleBtn>
                    <ConsoleBtn
                      variant="danger"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`Delete queue ${selected.name}?`)) {
                          void deleteQueue(selected.id);
                        }
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </ConsoleBtn>
                  </div>
                </div>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-text-muted-v4">Dead-letter name</dt>
                    <dd className="font-mono text-text-primary-v4">{selected.deadLetterQueue || 'Not recorded'}</dd>
                  </div>
                  <div>
                    <dt className="text-text-muted-v4">Max length</dt>
                    <dd className="font-mono text-text-primary-v4">{selected.maxLength ?? 'Not recorded'}</dd>
                  </div>
                  <div>
                    <dt className="text-text-muted-v4">Broker name</dt>
                    <dd className="font-mono text-text-primary-v4">{selected.brokerName || 'Not recorded'}</dd>
                  </div>
                  <div>
                    <dt className="text-text-muted-v4">Created</dt>
                    <dd className="font-mono text-text-primary-v4">{formatWhen(selected.createdAt)}</dd>
                  </div>
                </dl>
              </div>

              <div className="rounded border border-hairline bg-ink-surface p-4 space-y-3">
                <h3 className="text-xs font-semibold text-text-primary-v4">{messagesTitle}</h3>
                <p className="text-[11px] text-text-secondary-v4 leading-relaxed">
                  {messagesDetail || 'Messages are listed only when stored rows exist for this queue.'}
                </p>
                <label className="block text-xs text-text-primary-v4">
                  Message body
                  <textarea
                    value={publishBody}
                    onChange={(event) => setPublishBody(event.target.value)}
                    className="mt-1 w-full min-h-[5rem] rounded border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                    placeholder="invoice.created"
                  />
                </label>
                {detailLoading ? (
                  <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-4">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading queue detail
                  </div>
                ) : messages.length === 0 ? (
                  <ConsoleEmpty title="No messages to show" hint="Publish a message to store it on this queue." />
                ) : (
                  <ul className="space-y-2">
                    {messages.map((row) => (
                      <li key={row.id} className="rounded border border-hairline bg-ink px-3 py-2">
                        <p className="text-[11px] font-mono text-text-muted-v4">{formatWhen(row.createdAt) || row.id}</p>
                        <p className="text-xs text-text-primary-v4 mt-1 break-all">{row.preview || 'Empty payload'}</p>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-wrap gap-2">
                  <ConsoleBtn variant="primary" onClick={() => void brokerNotice('publish')} disabled={busy}>
                    Publish
                  </ConsoleBtn>
                  <ConsoleBtn onClick={() => void brokerNotice('consume')} disabled={busy}>
                    Consume
                  </ConsoleBtn>
                  <ConsoleBtn onClick={() => void brokerNotice('purge')} disabled={busy}>
                    Purge
                  </ConsoleBtn>
                  <ConsoleBtn
                    onClick={() => {
                      if (!selected || !receipt) return;
                      setBusy(true);
                      void fetch('/api/cloud/queues', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'ack', queueId: selected.id, queueName: selected.name, receipt }),
                      })
                        .then(async (res) => {
                          const json = await res.json().catch(() => ({}));
                          if (!res.ok) {
                            setNotice(apiError(json, 'The message was not acknowledged.'));
                            return;
                          }
                          setReceipt('');
                          setConsumed('');
                          setNotice('Message acknowledged.');
                          await loadDetail(selected.id);
                        })
                        .finally(() => setBusy(false));
                    }}
                    disabled={busy || !receipt}
                  >
                    Ack
                  </ConsoleBtn>
                </div>
                {consumed ? <p className="text-xs text-text-secondary-v4 break-all">In flight: {consumed}</p> : null}
              </div>
            </>
          )}
        </div>
      </div>

      <p className="text-[11px] text-text-muted-v4">
        Need a plan first?{' '}
        <Link href="/vaulthost/pricing?category=queues" className="text-signal">
          View queue plans
        </Link>
        . Support: {CONTACT.email.support}.
      </p>

      {showCreate ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            className="w-full max-w-md rounded-2xl border border-hairline bg-ink-surface p-5 space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const name = sanitizeQueueName(newName);
              if (!name) {
                setFormError('Queue name must be 2–63 characters of letters, numbers, or hyphens.');
                return;
              }
              const dlxName = sanitizeDeadLetterName(newDlxName);
              if (dlxName === null) {
                setFormError('Dead-letter name must be 2–63 characters of letters, numbers, or hyphens.');
                return;
              }
              const maxLength = sanitizeMaxLength(newMaxLength);
              if (maxLength === null) {
                setFormError('Max length must be a whole number between 1 and 1,000,000.');
                return;
              }
              void createQueue({
                name,
                durable: newDurable,
                maxLength,
                dlxName,
              });
            }}
          >
            <h3 className="text-sm font-semibold text-text-primary-v4">Create a queue</h3>
            <p className="text-[11px] text-text-muted-v4">Publish, consume, ack, and purge run on this deployment.</p>
            {formError ? <p className="text-xs text-red-300">{formError}</p> : null}
            <label className="block text-xs text-text-secondary-v4">
              Name
              <input
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                required
                className="mt-1 w-full rounded border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="invoice-jobs"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-text-secondary-v4">
              <input type="checkbox" checked={newDurable} onChange={(event) => setNewDurable(event.target.checked)} />
              Store durable flag
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Max length (optional)
              <input
                value={newMaxLength}
                onChange={(event) => setNewMaxLength(event.target.value)}
                className="mt-1 w-full rounded border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="50000"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Dead-letter name (optional)
              <input
                value={newDlxName}
                onChange={(event) => setNewDlxName(event.target.value)}
                className="mt-1 w-full rounded border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="invoice-jobs-dlq"
              />
            </label>
            {plans.length > 0 ? (
              <p className="text-[11px] text-text-muted-v4">
                Catalog: {plans.map((plan) => `${plan.name} ${formatInr(plan.monthlyPaise)}/mo`).join(' · ')}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <ConsoleBtn type="button" onClick={() => setShowCreate(false)}>
                Cancel
              </ConsoleBtn>
              <ConsoleBtn variant="primary" type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Create'}
              </ConsoleBtn>
            </div>
          </form>
        </div>
      ) : null}

      {gatewayOpen && gatewayResult ? (
        <ActionConfirmationModal
          isOpen={gatewayOpen}
          result={gatewayResult}
          onClose={() => setGatewayOpen(false)}
          onConfirmTier1={async (token) => {
            if (pending?.action === 'create_queue') {
              await createQueue(pending, token, pending.intentId);
            }
            if (pending?.action === 'delete_queue') {
              await deleteQueue(pending.id, token, pending.intentId);
            }
            setGatewayOpen(false);
          }}
          onVerifyTier2={async () => undefined}
        />
      ) : null}
    </div>
  );
}
