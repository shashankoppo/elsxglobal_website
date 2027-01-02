'use client';

import { useEffect, useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { Field, LeafShell, LeafTable, Unsupported, inputClass, areaClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, getJson, matchesQuery, mutationError, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { adapterConnected, asRecord } from '@/lib/portal/desks/compute-http';
import { useLeafGatewayConfirm, withGatewayOptions } from '@/components/portal/leaves/LeafGatewayConfirm';

const HONESTY = 'Publish, consume, ack, and purge run on this deployment message store.';

export function QueuesLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/queues', '/api/cloud/queues');
  const payload = dataOf(state.payload);
  const queues = asList(payload.queues);
  const broker = asRecord(payload.broker || payload.backend);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('');
  const [dlx, setDlx] = useState('');
  const [maxLength, setMaxLength] = useState('');
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState<Record<string, unknown>[]>([]);
  const [consumed, setConsumed] = useState<Record<string, unknown> | null>(null);
  const gateway = useLeafGatewayConfirm({ onSettled: () => state.load() });

  const filtered = useMemo(
    () => queues.filter((row) => matchesQuery(`${text(row.name)} ${text(row.deadLetterQueue)}`, search)),
    [queues, search],
  );
  const selected = filtered.find((row) => text(row.id) === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (selected) void loadQueue(text(selected.id));
    // Load stored messages for the selected queue.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected ? text(selected.id) : '', state.loading]);

  async function loadQueue(id: string) {
    const result = await getJson(`/api/cloud/queues?id=${encodeURIComponent(id)}`);
    if (!result.ok) {
      state.setError(result.error);
      setMessages([]);
      return;
    }
    setMessages(asList(dataOf(result.json).messages));
  }

  async function createQueue(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/queues',
      'POST',
      withGatewayOptions(
        {
          action: 'create_queue',
          name: name.trim(),
          deadLetterQueue: dlx.trim() || undefined,
          maxLength: maxLength.trim() ? Number(maxLength) : undefined,
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => createQueue(next))) return;
    if (!result.ok) state.setError(mutationError(result, 'The queue was not saved.', 'Purchase the Queues plan before creating a queue.'));
    else state.setNotice(`Queue ${name.trim()} recorded.`);
    await state.load();
  }

  async function deleteQueue(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!selected) return;
    if (!tokens && !window.confirm('Delete this queue?')) return;
    state.setBusy(true);
    const result = await sendJson(
      `/api/cloud/queues?id=${encodeURIComponent(text(selected.id))}`,
      'DELETE',
      withGatewayOptions({}, tokens),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => deleteQueue(next))) return;
    if (!result.ok) state.setError(mutationError(result, 'The queue was not deleted.', 'Purchase the Queues plan before deleting a queue.'));
    else state.setNotice('Queue record deleted.');
    await state.load();
  }

  async function run(action: string, extra: Record<string, unknown> = {}) {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson('/api/cloud/queues', 'POST', {
      action,
      id: text(selected.id),
      queueId: text(selected.id),
      name: text(selected.name),
      queueName: text(selected.name),
      ...extra,
    });
    state.setBusy(false);
    if (!result.ok) {
      state.setError(mutationError(result, 'The queue action was not saved.', 'Purchase the Queues plan before changing this desk.'));
      return result;
    }
    if (action === 'consume') {
      const next = dataOf(result.json);
      setConsumed(next.message && typeof next.message === 'object' ? (next.message as Record<string, unknown>) : null);
    }
    if (action === 'ack') setConsumed(null);
    await loadQueue(text(selected.id));
    return result;
  }

  return (
    <>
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
      metrics={[{ label: 'Queues', value: queues.length }]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner
        connected={adapterConnected(broker)}
        provider="Queue broker"
        detail={text(broker.detail, 'Publish, consume, ack, and purge still run on this deployment.')}
      />
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter queues">
        <select
          className={inputClass}
          value={selected ? text(selected.id) : ''}
          onChange={(event) => {
            setSelectedId(event.target.value);
            void loadQueue(event.target.value);
          }}
        >
          {filtered.map((row) => (
            <option key={text(row.id)} value={text(row.id)}>
              {text(row.name)}
            </option>
          ))}
        </select>
      </ConsoleToolbar>

      {leaf === 'messages' || leaf === 'overview' ? (
        <div className="space-y-3">
          <Field label="Message body">
            <textarea className={areaClass} value={message} onChange={(event) => setMessage(event.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn
              variant="primary"
              disabled={!selected || !message.trim() || state.busy}
              onClick={() => void run('publish', { message })}
            >
              Publish
            </ConsoleBtn>
            <ConsoleBtn disabled={!selected || state.busy} onClick={() => void run('consume')}>
              Consume
            </ConsoleBtn>
            <ConsoleBtn
              disabled={!consumed || state.busy}
              onClick={() => void run('ack', { receipt: text(consumed?.receipt), messageId: text(consumed?.id) })}
            >
              Ack last consume
            </ConsoleBtn>
            <ConsoleBtn disabled={!selected || state.busy} onClick={() => void run('purge')}>
              Purge
            </ConsoleBtn>
          </div>
          {consumed ? (
            <p className="text-sm">
              In flight: {text(consumed.body)} · receipt {text(consumed.receipt)}
            </p>
          ) : null}
          <LeafTable
            columns={['Id', 'Preview', 'Created']}
            rows={messages
              .filter((row) => matchesQuery(`${text(row.preview)} ${text(row.body)} ${text(row.status)}`, search))
              .map((row) => ({
                id: text(row.id),
                cells: [text(row.id), text(row.preview, text(row.body)), text(row.createdAt, text(row.created_at))],
              }))}
            emptyTitle="No stored messages"
            emptyHint="Publish a message to store it on this queue."
          />
        </div>
      ) : null}

      {leaf === 'consumers' ? (
        <div className="space-y-3">
          <p className="text-sm text-text-secondary-v4">
            This desk can consume and ack from the portal. Worker or HTTP consumer attachments are not on the queues API.
          </p>
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn disabled={!selected || state.busy} onClick={() => void run('consume')}>
              Consume from portal
            </ConsoleBtn>
            <ConsoleBtn
              disabled={!consumed || state.busy}
              onClick={() => void run('ack', { receipt: text(consumed?.receipt), messageId: text(consumed?.id) })}
            >
              Ack
            </ConsoleBtn>
          </div>
          {consumed ? <p className="text-sm">In flight: {text(consumed.body)}</p> : null}
        </div>
      ) : null}

      {leaf === 'dead-letter' ? (
        <div className="space-y-3">
          <LeafTable
            columns={['Queue', 'Dead letter', 'Max length']}
            rows={filtered.map((row) => ({
              id: text(row.id),
              cells: [text(row.name), text(row.deadLetterQueue, '—'), text(row.maxLength, '—')],
            }))}
            emptyTitle="No queues"
            emptyHint="Create a queue with an optional dead-letter name."
          />
          <Unsupported
            title="Dead-letter routing is inventory only"
            hint="A stored dead-letter name is not proof that a broker is routing failed messages."
          />
        </div>
      ) : null}

      {leaf === 'metrics' ? (
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-4">
            <HonestMeter label="Stored messages" value={selected ? messages.length : null} unavailable="Select a queue" />
            <HonestMeter label="Available" value={selected?.messagesAvailable as number | null} />
            <HonestMeter label="In flight" value={selected?.messagesInFlight as number | null} />
            <HonestMeter label="Consumer lag" value={selected?.consumerLag as number | null} />
          </div>
          <Unsupported
            title="Throughput and lag are not published"
            hint="The queues API returns messagesAvailable, in-flight, lag, and throughput as unpublished. Message rows on the Messages leaf are the live store."
          />
        </div>
      ) : null}

      {leaf === 'settings' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <LeafTable
            columns={['Queue', 'Durable', 'Status']}
            rows={filtered.map((row) => ({
              id: text(row.id),
              cells: [text(row.name), row.durable === false ? 'no' : 'yes', text(row.inventoryStatusLabel, text(row.inventoryStatus))],
            }))}
            emptyTitle="No queues"
            emptyHint="Create a queue to store it on this account."
          />
          <div className="space-y-2 rounded border border-hairline p-3">
            <Field label="Name">
              <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Dead-letter queue">
              <input className={inputClass} value={dlx} onChange={(event) => setDlx(event.target.value)} />
            </Field>
            <Field label="Max length">
              <input className={inputClass} value={maxLength} onChange={(event) => setMaxLength(event.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <ConsoleBtn variant="primary" disabled={state.busy || !name.trim()} onClick={() => void createQueue()}>
                Create queue
              </ConsoleBtn>
              {selected ? (
                <ConsoleBtn
                  variant="danger"
                  disabled={state.busy}
                  onClick={() => void deleteQueue()}
                >
                  Delete selected
                </ConsoleBtn>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </LeafShell>
    {gateway.modal}
    </>
  );
}
