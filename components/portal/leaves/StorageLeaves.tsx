'use client';

import { useEffect, useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { Field, LeafShell, LeafTable, inputClass } from '@/components/portal/leaves/LeafShell';
import {
  asList,
  asRecord,
  dataOf,
  getJson,
  honestStorageCopy,
  matchesQuery,
  publicObjectPath,
  sendForm,
  sendJson,
  text,
} from '@/lib/portal/desks/ai-storage-http';
import { STORAGE_REGIONS } from '@/lib/storage/objectKeys';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';
import { useLeafGatewayConfirm, withGatewayOptions } from '@/components/portal/leaves/LeafGatewayConfirm';

const HONESTY = 'Objects answer at /s/<bucket>/<key> on this deployment.';

export function StorageLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/storage', '/api/cloud/storage');
  const payload = dataOf(state.payload);
  const buckets = asList(payload.buckets);
  const stats = asRecord(payload.stats);
  const copy = honestStorageCopy(text(payload.adapterTitle), text(payload.adapterDetail));
  const [search, setSearch] = useState('');
  const [bucketName, setBucketName] = useState('');
  const [region, setRegion] = useState('ap_south_mumbai');
  const [publicAccess, setPublicAccess] = useState(false);
  const [selected, setSelected] = useState('');
  const [prefix, setPrefix] = useState('');
  const [objects, setObjects] = useState<Record<string, unknown>[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [objectKey, setObjectKey] = useState('');
  const gateway = useLeafGatewayConfirm({ onSettled: () => state.load() });

  const filtered = useMemo(
    () => buckets.filter((row) => matchesQuery(`${text(row.name)} ${text(row.region)}`, search)),
    [buckets, search],
  );
  const active = filtered.find((row) => text(row.name) === selected || text(row.id) === selected) || filtered[0] || null;

  useEffect(() => {
    if (active) void loadObjects(text(active.id, text(active.name)));
    // Load objects for the selected bucket.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active ? text(active.id, text(active.name)) : '', state.loading]);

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

  async function createBucket(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/storage',
      'POST',
      withGatewayOptions(
        {
          action: 'create_bucket',
          bucket: { name: bucketName.trim(), region, publicAccess },
          publicAccess,
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => createBucket(next))) return;
    if (!result.ok) {
      state.setError(result.status === 402 ? result.error || 'Purchase the storage plan before creating a bucket.' : result.error);
    } else {
      setBucketName('');
      setPublicAccess(false);
    }
    await state.load();
  }

  async function upload() {
    if (!active || !file) return;
    const form = new FormData();
    form.set('bucket', text(active.id, text(active.name)));
    form.set('file', file);
    if (objectKey.trim()) form.set('key', objectKey.trim());
    state.setBusy(true);
    const result = await sendForm('/api/cloud/storage', form);
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    await loadObjects(text(active.id, text(active.name)));
    await state.load();
  }

  async function deleteObject(key: string, tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!active) return;
    if (!tokens && !window.confirm(`Delete object ${key}?`)) return;
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/storage',
      'POST',
      withGatewayOptions(
        {
          action: 'delete_object',
          bucketId: text(active.id),
          bucket: text(active.name, text(active.id)),
          key,
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => deleteObject(key, next))) return;
    if (!result.ok) state.setError(result.status === 402 ? result.error || 'Purchase the storage plan before deleting objects.' : result.error);
    await loadObjects(text(active.id, text(active.name)));
  }

  async function deleteBucket(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!active) return;
    if (!tokens && !window.confirm('Delete this bucket?')) return;
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/storage',
      'POST',
      withGatewayOptions(
        {
          action: 'delete_bucket',
          id: text(active.id),
          force: Number(active.objects || 0) > 0,
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => deleteBucket(next))) return;
    if (!result.ok) state.setError(result.status === 402 ? result.error || 'Purchase the storage plan before deleting a bucket.' : result.error);
    await state.load();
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
      metrics={[
        { label: 'Buckets', value: text(stats.totalBuckets, String(buckets.length)) },
        { label: 'Objects', value: text(stats.totalObjects, '0') },
        { label: 'Size', value: text(stats.totalSizeLabel, '0 B') },
      ]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner connected={text(payload.adapter) === 'minio'} provider="Object store adapter" detail={copy.detail} />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Buckets" value={state.loading ? null : buckets.length} />
        <HonestMeter label="Objects" value={state.loading ? null : text(stats.totalObjects, '0')} />
        <HonestMeter label="Stored" value={state.loading ? null : text(stats.totalSizeLabel, '0 B')} />
      </div>

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter buckets">
        <select
          className={inputClass}
          value={active ? text(active.id, text(active.name)) : ''}
          onChange={(event) => {
            setSelected(event.target.value);
            void loadObjects(event.target.value);
          }}
        >
          {filtered.map((row) => (
            <option key={text(row.id, text(row.name))} value={text(row.id, text(row.name))}>
              {text(row.name)}
            </option>
          ))}
        </select>
      </ConsoleToolbar>

      {leaf === 'overview' ? (
        <div className="space-y-2 text-xs text-text-secondary-v4">
          <p>{copy.title}. {HONESTY}</p>
          <p>Create a bucket on Buckets or Settings. Turn on public-read only when objects should answer at /s/&lt;bucket&gt;/&lt;key&gt;.</p>
          <LeafTable
            columns={['Bucket', 'Objects', 'Public read', 'Status']}
            rows={filtered.map((row) => ({
              id: text(row.id, text(row.name)),
              cells: [text(row.name), text(row.objects, '0'), row.publicAccess ? 'yes' : 'no', text(row.status, 'active')],
            }))}
            emptyTitle="No buckets"
            emptyHint="Create a bucket on Settings after an object storage plan is on the account."
          />
        </div>
      ) : null}

      {leaf === 'buckets' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <LeafTable
            columns={['Bucket', 'Objects', 'Public read', 'Region', 'Status']}
            rows={filtered.map((row) => ({
              id: text(row.id, text(row.name)),
              cells: [
                text(row.name),
                text(row.objects, '0'),
                row.publicAccess ? 'yes' : 'no',
                text(row.regionLabel, text(row.region, '—')),
                text(row.status, 'active'),
              ],
            }))}
            emptyTitle="No buckets"
            emptyHint="Create a bucket to store objects on this deployment."
          />
          <div className="space-y-2 rounded border border-hairline p-3">
            <Field label="Bucket name">
              <input className={inputClass} value={bucketName} onChange={(event) => setBucketName(event.target.value)} />
            </Field>
            <Field label="Inventory region">
              <select className={inputClass} value={region} onChange={(event) => setRegion(event.target.value)}>
                {STORAGE_REGIONS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex items-center gap-2 text-xs text-text-muted-v4">
              <input type="checkbox" checked={publicAccess} onChange={(event) => setPublicAccess(event.target.checked)} />
              Public-read. Objects then answer at /s/&lt;bucket&gt;/&lt;key&gt;.
            </label>
            <ConsoleBtn variant="primary" disabled={state.busy || !bucketName.trim()} onClick={() => void createBucket()}>
              Create bucket
            </ConsoleBtn>
          </div>
        </div>
      ) : null}

      {leaf === 'objects' ? (
        <div className="space-y-3">
          <div className="grid gap-2 md:grid-cols-3">
            <Field label="Prefix">
              <input
                className={inputClass}
                value={prefix}
                onChange={(event) => setPrefix(event.target.value)}
                onBlur={() => active && void loadObjects(text(active.id, text(active.name)), prefix)}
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
                  <span key={text(row.key)} className="flex flex-wrap gap-2">
                    <a
                      className="console-btn"
                      href={`/api/cloud/storage?bucket=${encodeURIComponent(text(active?.id, text(active?.name)))}&download=${encodeURIComponent(text(row.key))}`}
                    >
                      Download
                    </a>
                    {active?.publicAccess ? (
                      <a className="console-btn" href={publicObjectPath(text(active.name), text(row.key))} target="_blank" rel="noreferrer">
                        Public URL
                      </a>
                    ) : null}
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
              cells: [text(row.name), text(row.regionLabel, text(row.region, '—')), text(row.status, 'active')],
            }))}
            emptyTitle="No buckets"
            emptyHint="Create a bucket to store objects."
          />
          <div className="space-y-2 rounded border border-hairline p-3">
            <Field label="Bucket name">
              <input className={inputClass} value={bucketName} onChange={(event) => setBucketName(event.target.value)} />
            </Field>
            <Field label="Inventory region">
              <select className={inputClass} value={region} onChange={(event) => setRegion(event.target.value)}>
                {STORAGE_REGIONS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex items-center gap-2 text-xs text-text-muted-v4">
              <input type="checkbox" checked={publicAccess} onChange={(event) => setPublicAccess(event.target.checked)} />
              Public-read. Objects then answer at /s/&lt;bucket&gt;/&lt;key&gt;.
            </label>
            <div className="flex flex-wrap gap-2">
              <ConsoleBtn variant="primary" disabled={state.busy || !bucketName.trim()} onClick={() => void createBucket()}>
                Create bucket
              </ConsoleBtn>
              {active ? (
                <ConsoleBtn
                  variant="danger"
                  disabled={state.busy}
                  onClick={() => void deleteBucket()}
                >
                  Delete selected bucket
                </ConsoleBtn>
              ) : null}
            </div>
            <p className="text-xs text-text-muted-v4">
              Adapter keys stay unpublished unless the optional object-store adapter answers a probe. Portal upload stores objects on this account.
            </p>
          </div>
        </div>
      ) : null}
    </LeafShell>
    {gateway.modal}
    </>
  );
}
