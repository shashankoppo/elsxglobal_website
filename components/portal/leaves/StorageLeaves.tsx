'use client';

import { useEffect, useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { Field, LeafShell, LeafTable, Unsupported, inputClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, getJson, matchesQuery, sendForm, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';

const HONESTY = 'Objects answer at /s/<bucket>/<key> on this deployment.';

export function StorageLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/storage', '/api/cloud/storage');
  const payload = dataOf(state.payload);
  const buckets = asList(payload.buckets);
  const stats = payload.stats && typeof payload.stats === 'object' ? (payload.stats as Record<string, unknown>) : {};
  const [search, setSearch] = useState('');
  const [bucketName, setBucketName] = useState('');
  const [selected, setSelected] = useState('');
  const [prefix, setPrefix] = useState('');
  const [objects, setObjects] = useState<Record<string, unknown>[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [objectKey, setObjectKey] = useState('');

  const filtered = useMemo(
    () => buckets.filter((row) => matchesQuery(`${text(row.name)} ${text(row.region)}`, search)),
    [buckets, search],
  );
  const active = filtered.find((row) => text(row.name) === selected || text(row.id) === selected) || filtered[0] || null;

  useEffect(() => {
    if (active) void loadObjects(text(active.name, text(active.id)));
    // Load objects for the selected bucket.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active ? text(active.name, text(active.id)) : '', state.loading]);

  async function loadObjects(bucket: string, nextPrefix = prefix) {
    const result = await getJson(
      `/api/cloud/storage?bucket=${encodeURIComponent(bucket)}${nextPrefix ? `&prefix=${encodeURIComponent(nextPrefix)}` : ''}`,
    );
    if (!result.ok) {
      state.setError(result.error);
      setObjects([]);
      return;
    }
    setObjects(asList(dataOf(result.json).objects));
  }

  async function createBucket() {
    state.setBusy(true);
    const result = await sendJson('/api/cloud/storage', 'POST', { action: 'create_bucket', name: bucketName.trim() });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  async function upload() {
    if (!active || !file) return;
    const form = new FormData();
    form.set('bucket', text(active.name, text(active.id)));
    form.set('file', file);
    if (objectKey.trim()) form.set('key', objectKey.trim());
    state.setBusy(true);
    const result = await sendForm('/api/cloud/storage', form);
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    await loadObjects(text(active.name, text(active.id)));
    await state.load();
  }

  async function deleteObject(key: string) {
    if (!active) return;
    state.setBusy(true);
    const result = await sendJson('/api/cloud/storage', 'POST', {
      action: 'delete_object',
      bucket: text(active.name, text(active.id)),
      key,
    });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    await loadObjects(text(active.name, text(active.id)));
  }

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      error={state.error}
      notice={state.notice}
      honesty={HONESTY}
      metrics={[
        { label: 'Buckets', value: text(stats.totalBuckets, String(buckets.length)) },
        { label: 'Objects', value: text(stats.totalObjects, '0') },
        { label: 'Size', value: text(stats.totalSizeLabel, '0 B') },
      ]}
      onRefresh={() => void state.load()}
    >
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter buckets">
        <select
          className={inputClass}
          value={active ? text(active.name, text(active.id)) : ''}
          onChange={(event) => {
            setSelected(event.target.value);
            void loadObjects(event.target.value);
          }}
        >
          {filtered.map((row) => (
            <option key={text(row.id, text(row.name))} value={text(row.name, text(row.id))}>
              {text(row.name)}
            </option>
          ))}
        </select>
      </ConsoleToolbar>

      {leaf === 'objects' || leaf === 'overview' ? (
        <div className="space-y-3">
          <div className="grid gap-2 md:grid-cols-3">
            <Field label="Prefix">
              <input
                className={inputClass}
                value={prefix}
                onChange={(event) => setPrefix(event.target.value)}
                onBlur={() => active && void loadObjects(text(active.name, text(active.id)), prefix)}
              />
            </Field>
            <Field label="Object key">
              <input className={inputClass} value={objectKey} onChange={(event) => setObjectKey(event.target.value)} />
            </Field>
            <Field label="File">
              <input className={inputClass} type="file" onChange={(event) => setFile(event.target.files?.[0] || null)} />
            </Field>
          </div>
          <ConsoleBtn variant="primary" disabled={!active || !file || state.busy} onClick={() => void upload()}>
            Upload object
          </ConsoleBtn>
          <LeafTable
            columns={['Key', 'Size', 'Type', 'Uploaded', '']}
            rows={objects
              .filter((row) => matchesQuery(text(row.key), search))
              .map((row) => ({
                id: text(row.id, text(row.key)),
                cells: [
                  text(row.key),
                  text(row.sizeLabel, text(row.sizeBytes)),
                  text(row.contentType),
                  text(row.uploadedAt),
                  <span key={text(row.key)} className="flex gap-2">
                    <a
                      className="console-btn"
                      href={`/api/cloud/storage?bucket=${encodeURIComponent(text(active?.name, text(active?.id)))}&download=${encodeURIComponent(text(row.key))}`}
                    >
                      Download
                    </a>
                    <ConsoleBtn variant="danger" onClick={() => void deleteObject(text(row.key))}>
                      Delete
                    </ConsoleBtn>
                  </span>,
                ],
              }))}
            emptyTitle="No objects in this bucket"
            emptyHint="Upload a file to store an object on this deployment."
          />
        </div>
      ) : null}

      {leaf === 'metrics' ? (
        <LeafTable
          columns={['Bucket', 'Objects', 'Size', 'Public read']}
          rows={filtered.map((row) => ({
            id: text(row.id, text(row.name)),
            cells: [text(row.name), text(row.objects, '0'), text(row.sizeLabel, text(row.sizeBytes, '0')), row.publicAccess ? 'yes' : 'no'],
          }))}
          emptyTitle="No bucket meters"
          emptyHint="Create a bucket to record object counts from inventory."
        />
      ) : null}

      {leaf === 'settings' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <LeafTable
            columns={['Bucket', 'Region', 'Status']}
            rows={filtered.map((row) => ({
              id: text(row.id, text(row.name)),
              cells: [text(row.name), text(row.region, '—'), text(row.status, 'active')],
            }))}
            emptyTitle="No buckets"
            emptyHint="Create a bucket to store objects."
          />
          <div className="space-y-2 rounded border border-hairline p-3">
            <Field label="Bucket name">
              <input className={inputClass} value={bucketName} onChange={(event) => setBucketName(event.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <ConsoleBtn variant="primary" disabled={state.busy || !bucketName.trim()} onClick={() => void createBucket()}>
                Create bucket
              </ConsoleBtn>
              {active ? (
                <ConsoleBtn
                  variant="danger"
                  disabled={state.busy}
                  onClick={() =>
                    void sendJson(`/api/cloud/storage?name=${encodeURIComponent(text(active.name))}`, 'DELETE').then(() => state.load())
                  }
                >
                  Delete selected bucket
                </ConsoleBtn>
              ) : null}
            </div>
            <Unsupported
              title="Access keys stay unpublished"
              hint="Live object-store access keys are issued only after an adapter is published. Use portal upload for objects on this account."
            />
          </div>
        </div>
      ) : null}
    </LeafShell>
  );
}
