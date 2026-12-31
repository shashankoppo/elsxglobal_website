'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { Field, LeafTable, Unsupported, inputClass } from '@/components/portal/leaves/LeafShell';
import { asList, asRecord, dataOf, getJson, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { formatWhen } from '@/lib/portal/desks/compute-http';
import { CRON_PRESETS, cronPresetLabel, sanitizeCronExpression } from '@/lib/workers/triggers';

type WorkerRow = Record<string, unknown>;

export function WorkersTriggersLeaf({
  workers,
  listLoading,
  busy,
  setBusy,
  setError,
  setNotice,
}: {
  workers: WorkerRow[];
  listLoading: boolean;
  busy: boolean;
  setBusy: (value: boolean) => void;
  setError: (value: string | null) => void;
  setNotice: (value: string | null) => void;
}) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [triggers, setTriggers] = useState<Record<string, unknown>[]>([]);
  const [queues, setQueues] = useState<Record<string, unknown>[]>([]);
  const [detail, setDetail] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [triggerType, setTriggerType] = useState('cron');
  const [triggerName, setTriggerName] = useState('');
  const [cronExpr, setCronExpr] = useState('0 * * * *');
  const [triggerQueue, setTriggerQueue] = useState('');
  const [formError, setFormError] = useState('');
  const [editingId, setEditingId] = useState('');
  const [editName, setEditName] = useState('');
  const [editCron, setEditCron] = useState('');
  const [editQueue, setEditQueue] = useState('');
  const [editType, setEditType] = useState('cron');

  const filteredWorkers = useMemo(
    () => workers.filter((row) => matchesQuery(`${text(row.name)} ${text(row.route)}`, search)),
    [workers, search],
  );
  const selected = filteredWorkers.find((row) => text(row.id) === selectedId) || filteredWorkers[0] || null;
  const selectedWorkerId = selected ? text(selected.id) : '';
  const httpTrigger = triggers.find((row) => text(row.type) === 'http') || null;
  const cronTriggers = triggers.filter((row) => text(row.type) === 'cron');
  const queueTriggers = triggers.filter((row) => text(row.type) === 'queue');
  const enabledCron = cronTriggers.filter((row) => row.enabled !== false).length;

  useEffect(() => {
    if (selectedWorkerId) setSelectedId(selectedWorkerId);
  }, [selectedWorkerId]);

  useEffect(() => {
    if (!selectedWorkerId || listLoading) return;
    void loadTriggers(selectedWorkerId);
    // Reload stored triggers when the selected worker changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedWorkerId, listLoading]);

  async function loadTriggers(id: string) {
    setLoading(true);
    setLoadError('');
    const result = await getJson(
      `/api/cloud/workers?bindings=1&triggers=1&attachable=1&id=${encodeURIComponent(id)}`,
    );
    setLoading(false);
    if (!result.ok) {
      setTriggers([]);
      setQueues([]);
      setLoadError(result.error || 'Worker triggers could not be loaded.');
      setError(result.error);
      return;
    }
    const next = dataOf(result.json);
    setTriggers(asList(next.triggers));
    const attachable = asList(next.attachable).filter((row) => text(row.kind) === 'queue');
    setQueues(attachable);
    setDetail(text(asRecord(next.triggersRuntime).detail));
    if (attachable[0] && !triggerQueue) setTriggerQueue(text(attachable[0].id) || text(attachable[0].name));
  }

  function validateCron(value: string): string | null {
    if (!sanitizeCronExpression(value)) return 'Cron must be a 5- or 6-field UTC expression such as 0 * * * *.';
    return null;
  }

  async function saveTrigger() {
    if (!selected) return;
    setFormError('');
    if (triggerType === 'cron') {
      const invalid = validateCron(cronExpr);
      if (invalid) {
        setFormError(invalid);
        return;
      }
    }
    if (triggerType === 'queue' && !triggerQueue.trim()) {
      setFormError('Choose a queue on this account. Queue consumers are not attached yet.');
      return;
    }
    setBusy(true);
    const result = await sendJson('/api/cloud/workers', 'POST', {
      action: 'create_trigger',
      workerId: text(selected.id),
      type: triggerType,
      triggerName: triggerName.trim() || undefined,
      cron: triggerType === 'cron' ? cronExpr.trim() : undefined,
      queue: triggerType === 'queue' ? triggerQueue.trim() : undefined,
    });
    setBusy(false);
    if (!result.ok) {
      setFormError(result.error || 'The trigger was not saved.');
      setError(result.error);
      return;
    }
    setNotice(text(dataOf(result.json).notice, 'Trigger saved.'));
    setTriggerName('');
    await loadTriggers(text(selected.id));
  }

  function startEdit(row: Record<string, unknown>) {
    setEditingId(text(row.id));
    setEditType(text(row.type, 'cron'));
    setEditName(text(row.name));
    setEditCron(text(row.scheduleOrResource));
    setEditQueue(text(row.scheduleOrResource));
    setFormError('');
  }

  async function saveEdit() {
    if (!selected || !editingId) return;
    setFormError('');
    if (editType === 'cron') {
      const invalid = validateCron(editCron);
      if (invalid) {
        setFormError(invalid);
        return;
      }
    }
    setBusy(true);
    const result = await sendJson('/api/cloud/workers', 'POST', {
      action: 'update_trigger',
      workerId: text(selected.id),
      triggerId: editingId,
      type: editType,
      triggerName: editName.trim(),
      cron: editType === 'cron' ? editCron.trim() : undefined,
      queue: editType === 'queue' ? editQueue.trim() : undefined,
    });
    setBusy(false);
    if (!result.ok) {
      setFormError(result.error || 'The trigger was not updated.');
      setError(result.error);
      return;
    }
    setNotice(text(dataOf(result.json).notice, 'Trigger updated.'));
    setEditingId('');
    await loadTriggers(text(selected.id));
  }

  async function setEnabled(row: Record<string, unknown>, enabled: boolean) {
    if (!selected) return;
    setBusy(true);
    const result = await sendJson('/api/cloud/workers', 'POST', {
      action: 'set_trigger_enabled',
      workerId: text(selected.id),
      triggerId: text(row.id) || undefined,
      type: text(row.type),
      enabled,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNotice(text(dataOf(result.json).notice, enabled ? 'Trigger enabled.' : 'Trigger disabled.'));
    await loadTriggers(text(selected.id));
  }

  async function runNow(row: Record<string, unknown>) {
    if (!selected) return;
    setBusy(true);
    const result = await sendJson('/api/cloud/workers', 'POST', {
      action: 'run_trigger',
      workerId: text(selected.id),
      triggerId: text(row.id) || undefined,
      type: text(row.type),
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNotice(text(dataOf(result.json).notice, `Invoked /w/${text(selected.name)}/.`));
    await loadTriggers(text(selected.id));
  }

  async function removeTrigger(triggerId: string) {
    if (!selected || !triggerId) return;
    setBusy(true);
    const result = await sendJson(
      `/api/cloud/workers?id=${encodeURIComponent(text(selected.id))}&trigger=${encodeURIComponent(triggerId)}`,
      'DELETE',
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNotice(text(dataOf(result.json).notice, 'Trigger record removed.'));
    if (editingId === triggerId) setEditingId('');
    await loadTriggers(text(selected.id));
  }

  if (listLoading) {
    return <p className="text-sm text-text-muted-v4">Loading workers…</p>;
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-text-secondary-v4">
        {detail ||
          'Each worker answers at /w/<name>/ on this deployment. Cron triggers fire on this control plane. Queue consumers stay later. Isolate fleets are not attached.'}
      </p>

      {!selected ? (
        <Unsupported
          title="No worker for triggers"
          hint="Create a worker, then attach HTTP, cron, or queue trigger records. Invoke stays at /w/<name>/ on this deployment."
        />
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-4">
            <HonestMeter label="HTTP" value={httpTrigger && httpTrigger.enabled !== false ? 'Enabled' : 'Disabled'} />
            <HonestMeter label="Cron enabled" value={enabledCron} />
            <HonestMeter label="Cron stored" value={cronTriggers.length} />
            <HonestMeter label="Queue stored" value={queueTriggers.length} />
          </div>

          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter workers or triggers">
            <select
              className={inputClass}
              value={text(selected.id)}
              onChange={(event) => {
                setSelectedId(event.target.value);
                setEditingId('');
                void loadTriggers(event.target.value);
              }}
            >
              {filteredWorkers.map((row) => (
                <option key={text(row.id)} value={text(row.id)}>
                  {text(row.name)}
                </option>
              ))}
            </select>
            <ConsoleBtn disabled={busy || loading} onClick={() => void loadTriggers(text(selected.id))}>
              Reload triggers
            </ConsoleBtn>
          </ConsoleToolbar>

          {loading ? <p className="text-sm text-text-muted-v4">Loading triggers…</p> : null}
          {loadError ? (
            <div className="space-y-2">
              <p className="text-sm text-bad">{loadError}</p>
              <ConsoleBtn disabled={busy} onClick={() => void loadTriggers(text(selected.id))}>
                Retry
              </ConsoleBtn>
            </div>
          ) : null}

          {!loading && !loadError ? (
            <>
              <section className="space-y-2 rounded border border-hairline p-3">
                <h3 className="text-sm font-medium text-text-primary-v4">HTTP trigger</h3>
                <p className="text-xs text-text-muted-v4">
                  Public requests use this path on this deployment. Disabling HTTP refuses browser and API calls.
                  Trusted cron fires still invoke /w/{text(selected.name)}/.
                </p>
                {httpTrigger ? (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <Link className="text-signal" href={`/w/${text(selected.name)}/`} target="_blank">
                      /w/{text(selected.name)}/
                    </Link>
                    <span className="text-text-secondary-v4">{text(httpTrigger.statusLabel)}</span>
                    <span className="text-xs text-text-muted-v4">
                      Last fire {formatWhen(httpTrigger.lastFiredAt)}
                      {httpTrigger.lastStatusCode != null ? ` · ${text(httpTrigger.lastStatusCode)}` : ''}
                    </span>
                    <ConsoleBtn disabled={busy} onClick={() => void runNow(httpTrigger)}>
                      Invoke now
                    </ConsoleBtn>
                    {httpTrigger.enabled === false ? (
                      <ConsoleBtn disabled={busy} onClick={() => void setEnabled(httpTrigger, true)}>
                        Enable HTTP
                      </ConsoleBtn>
                    ) : (
                      <ConsoleBtn disabled={busy} onClick={() => void setEnabled(httpTrigger, false)}>
                        Disable HTTP
                      </ConsoleBtn>
                    )}
                  </div>
                ) : (
                  <Unsupported title="No HTTP trigger" hint="The worker path is /w/<name>/ on this deployment." />
                )}
              </section>

              <section className="space-y-3 rounded border border-hairline p-3">
                <h3 className="text-sm font-medium text-text-primary-v4">{editingId ? 'Edit trigger' : 'Add trigger'}</h3>
                {editingId ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    <Field label="Type">
                      <select className={inputClass} value={editType} onChange={(event) => setEditType(event.target.value)}>
                        <option value="cron">Cron</option>
                        <option value="http">HTTP</option>
                        <option value="queue">Queue</option>
                      </select>
                    </Field>
                    <Field label="Trigger name">
                      <input className={inputClass} value={editName} onChange={(event) => setEditName(event.target.value)} />
                    </Field>
                    {editType === 'cron' ? (
                      <Field label="Cron expression (UTC)">
                        <input
                          className={inputClass}
                          value={editCron}
                          onChange={(event) => setEditCron(event.target.value)}
                          placeholder="0 * * * *"
                        />
                      </Field>
                    ) : null}
                    {editType === 'queue' ? (
                      <Field label="Queue on this account">
                        <select className={inputClass} value={editQueue} onChange={(event) => setEditQueue(event.target.value)}>
                          <option value="">Select a queue</option>
                          {queues.map((row) => (
                            <option key={text(row.id)} value={text(row.id) || text(row.name)}>
                              {text(row.name)}
                            </option>
                          ))}
                        </select>
                      </Field>
                    ) : null}
                    {editType === 'http' ? (
                      <p className="text-xs text-text-muted-v4 md:col-span-2">HTTP stays at /w/{text(selected.name)}/.</p>
                    ) : null}
                    <div className="flex flex-wrap gap-2 md:col-span-2">
                      <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveEdit()}>
                        Save trigger
                      </ConsoleBtn>
                      <ConsoleBtn disabled={busy} onClick={() => setEditingId('')}>
                        Cancel
                      </ConsoleBtn>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid gap-3 md:grid-cols-2">
                      <Field label="Type">
                        <select className={inputClass} value={triggerType} onChange={(event) => setTriggerType(event.target.value)}>
                          <option value="cron">Cron</option>
                          <option value="http">HTTP</option>
                          <option value="queue">Queue</option>
                        </select>
                      </Field>
                      <Field label="Trigger name">
                        <input
                          className={inputClass}
                          value={triggerName}
                          onChange={(event) => setTriggerName(event.target.value)}
                          placeholder={triggerType === 'cron' ? 'hourly' : triggerType === 'http' ? 'http' : 'queue-orders'}
                        />
                      </Field>
                      {triggerType === 'cron' ? (
                        <>
                          <Field label="Preset">
                            <select
                              className={inputClass}
                              value={CRON_PRESETS.some((item) => item.expression === cronExpr) ? cronExpr : ''}
                              onChange={(event) => {
                                if (event.target.value) setCronExpr(event.target.value);
                              }}
                            >
                              <option value="">Custom expression</option>
                              {CRON_PRESETS.map((item) => (
                                <option key={item.id} value={item.expression}>
                                  {item.label}
                                </option>
                              ))}
                            </select>
                          </Field>
                          <Field label="Cron expression (UTC)">
                            <input
                              className={inputClass}
                              value={cronExpr}
                              onChange={(event) => setCronExpr(event.target.value)}
                              placeholder="0 * * * *"
                            />
                          </Field>
                        </>
                      ) : null}
                      {triggerType === 'http' ? (
                        <p className="text-xs text-text-muted-v4 md:col-span-2">
                          Stores the HTTP trigger for /w/{text(selected.name)}/. This is not a custom domain or isolate route.
                        </p>
                      ) : null}
                      {triggerType === 'queue' ? (
                        <Field label="Queue on this account">
                          <select
                            className={inputClass}
                            value={triggerQueue}
                            onChange={(event) => setTriggerQueue(event.target.value)}
                          >
                            <option value="">Select a queue</option>
                            {queues.map((row) => (
                              <option key={text(row.id)} value={text(row.id) || text(row.name)}>
                                {text(row.name)}
                              </option>
                            ))}
                          </select>
                        </Field>
                      ) : null}
                    </div>
                    {triggerType === 'queue' && queues.length === 0 ? (
                      <Unsupported
                        title="No queues on this account"
                        hint="Create a queue first. Stored queue triggers are not consumed on this deployment."
                      />
                    ) : null}
                    <ConsoleBtn
                      variant="primary"
                      disabled={
                        busy ||
                        (triggerType === 'cron' && !cronExpr.trim()) ||
                        (triggerType === 'queue' && !triggerQueue.trim())
                      }
                      onClick={() => void saveTrigger()}
                    >
                      Store trigger
                    </ConsoleBtn>
                  </>
                )}
                {formError ? <p className="text-sm text-bad">{formError}</p> : null}
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-medium text-text-primary-v4">Cron schedules</h3>
                <LeafTable
                  columns={['Name', 'Expression', 'State', 'Last fire', 'Next due', 'Last status', '']}
                  rows={cronTriggers
                    .filter((row) => matchesQuery(`${text(row.name)} ${text(row.scheduleOrResource)} ${text(row.statusLabel)}`, search))
                    .map((row) => ({
                      id: text(row.id),
                      cells: [
                        text(row.name),
                        `${text(row.scheduleOrResource)} · ${cronPresetLabel(text(row.scheduleOrResource))}`,
                        text(row.statusLabel),
                        formatWhen(row.lastFiredAt),
                        row.enabled === false ? '—' : formatWhen(row.nextDueAt),
                        row.lastError ? text(row.lastError) : text(row.lastStatusCode, '—'),
                        <div key={text(row.id)} className="flex flex-wrap gap-1">
                          <ConsoleBtn disabled={busy} onClick={() => startEdit(row)}>
                            Edit
                          </ConsoleBtn>
                          <ConsoleBtn disabled={busy} onClick={() => void runNow(row)}>
                            Run now
                          </ConsoleBtn>
                          {row.enabled === false ? (
                            <ConsoleBtn disabled={busy} onClick={() => void setEnabled(row, true)}>
                              Enable
                            </ConsoleBtn>
                          ) : (
                            <ConsoleBtn disabled={busy} onClick={() => void setEnabled(row, false)}>
                              Disable
                            </ConsoleBtn>
                          )}
                          <ConsoleBtn disabled={busy} onClick={() => void removeTrigger(text(row.id))}>
                            Remove
                          </ConsoleBtn>
                        </div>,
                      ],
                    }))}
                  emptyTitle="No cron triggers"
                  emptyHint="Store a UTC cron expression. Due schedules fire /w/<name>/ on this control plane and record last fire."
                />
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-medium text-text-primary-v4">Queue triggers</h3>
                <LeafTable
                  columns={['Name', 'Queue', 'State', '']}
                  rows={queueTriggers
                    .filter((row) => matchesQuery(`${text(row.name)} ${text(row.resourceName, text(row.scheduleOrResource))}`, search))
                    .map((row) => ({
                      id: text(row.id),
                      cells: [
                        text(row.name),
                        text(row.resourceName, text(row.scheduleOrResource)),
                        text(row.statusLabel, 'Queue stored, not consumed'),
                        <div key={text(row.id)} className="flex flex-wrap gap-1">
                          <ConsoleBtn disabled={busy} onClick={() => startEdit(row)}>
                            Edit
                          </ConsoleBtn>
                          {row.enabled === false ? (
                            <ConsoleBtn disabled={busy} onClick={() => void setEnabled(row, true)}>
                              Enable
                            </ConsoleBtn>
                          ) : (
                            <ConsoleBtn disabled={busy} onClick={() => void setEnabled(row, false)}>
                              Disable
                            </ConsoleBtn>
                          )}
                          <ConsoleBtn disabled={busy} onClick={() => void removeTrigger(text(row.id))}>
                            Remove
                          </ConsoleBtn>
                        </div>,
                      ],
                    }))}
                  emptyTitle="No queue triggers"
                  emptyHint="Queue records can be stored. Consumers are not attached on this deployment."
                />
              </section>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
