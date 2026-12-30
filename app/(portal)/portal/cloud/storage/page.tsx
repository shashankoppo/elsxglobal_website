'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, HardDrive, Loader2, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { ActionExecutionResult } from '@/lib/action-gateway/types';
import { STORAGE_REGIONS, formatBytes } from '@/lib/storage/objectKeys';
import { ProductConnect } from '@/components/console/ProductConnect';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  asList,
  asRecord,
  dataOf,
  formatWhen,
  gatewayPending,
  getJson,
  honestStorageCopy,
  matchesQuery,
  publicObjectPath,
  rewriteAdapterError,
  sendForm,
  sendJson,
  text,
} from '@/lib/portal/desks/ai-storage-http';

const DESK_WORKFLOW_ID = 'object-storage';

const STORAGE_DESK_PATH = '/portal/cloud/storage';
const STORAGE_HONESTY =
  'Buckets and objects stay on this account. Public objects answer at /s/<bucket>/<key> on this deployment. Empty stays empty.';

type Bucket = {
  id: string;
  name: string;
  region: string;
  regionLabel: string;
  objects: number;
  sizeBytes: number;
  sizeLabel: string;
  publicAccess: boolean;
  created: string;
  status: string;
};

type StorageObject = {
  id: string;
  key: string;
  sizeBytes: number;
  sizeLabel: string;
  contentType: string;
  etag: string;
  uploadedAt: string;
};

export default function StorageManagementPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [buckets, setBuckets] = useState<Bucket[]>([]);
  const [objects, setObjects] = useState<StorageObject[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [objectSearch, setObjectSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [objectsLoading, setObjectsLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [adapter, setAdapter] = useState('platform');
  const [adapterTitle, setAdapterTitle] = useState('Platform file store');
  const [adapterDetail, setAdapterDetail] = useState('');
  const [maxUploadBytes, setMaxUploadBytes] = useState(10 * 1024 * 1024);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRegion, setNewRegion] = useState('ap_south_mumbai');
  const [newPublic, setNewPublic] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [gatewayResult, setGatewayResult] = useState<ActionExecutionResult | null>(null);
  const [pendingCreate, setPendingCreate] = useState<{ name: string; region: string; publicAccess: boolean } | null>(null);

  const selected = buckets.find((b) => b.id === selectedId) || null;
  const selectedIdRef = useRef(selectedId);
  const objectSearchRef = useRef(objectSearch);
  selectedIdRef.current = selectedId;
  objectSearchRef.current = objectSearch;

  const loadBuckets = useCallback(async () => {
    setLoading(true);
    setError('');
    const result = await getJson('/api/cloud/storage', 'Storage could not be loaded.');
    if (!result.ok) {
      setBuckets([]);
      setError(result.error || 'Storage could not be loaded.');
      setLoading(false);
      return;
    }
    const data = dataOf(result.json);
    const list = asList(data.buckets).map((row) => ({
      id: text(row.id),
      name: text(row.name),
      region: text(row.region),
      regionLabel: text(row.regionLabel, text(row.region, '—')),
      objects: Number(row.objects || 0),
      sizeBytes: Number(row.sizeBytes || 0),
      sizeLabel: text(row.sizeLabel, formatBytes(Number(row.sizeBytes || 0))),
      publicAccess: Boolean(row.publicAccess),
      created: text(row.created, text(row.created_at)),
      status: text(row.status, 'active'),
    }));
    setBuckets(list);
    const copy = honestStorageCopy(text(data.adapterTitle), text(data.adapterDetail));
    setAdapter(text(data.adapter, 'platform'));
    setAdapterTitle(copy.title);
    setAdapterDetail(copy.detail);
    if (data.maxUploadBytes) setMaxUploadBytes(Number(data.maxUploadBytes));
    setSelectedId((prev) => (prev && list.some((b) => b.id === prev) ? prev : list[0]?.id || null));
    setLoading(false);
  }, []);

  const loadObjects = useCallback(async (bucketId: string, prefix: string) => {
    setObjectsLoading(true);
    const params = new URLSearchParams({ bucket: bucketId });
    if (prefix.trim()) params.set('prefix', prefix.trim());
    const result = await getJson(`/api/cloud/storage?${params.toString()}`, 'Objects could not be loaded.');
    if (!result.ok) {
      setObjects([]);
      setError(result.error || 'Objects could not be loaded.');
      setObjectsLoading(false);
      return;
    }
    setObjects(
      asList(dataOf(result.json).objects).map((row) => ({
        id: text(row.id, text(row.key)),
        key: text(row.key),
        sizeBytes: Number(row.sizeBytes || 0),
        sizeLabel: text(row.sizeLabel, formatBytes(Number(row.sizeBytes || 0))),
        contentType: text(row.contentType, 'application/octet-stream'),
        etag: text(row.etag),
        uploadedAt: text(row.uploadedAt),
      })),
    );
    setObjectsLoading(false);
  }, []);

  const { live } = useDeskSync({
    path: STORAGE_DESK_PATH,
    onRemoteChange: () => {
      void loadBuckets();
      const bucketId = selectedIdRef.current;
      if (bucketId) void loadObjects(bucketId, objectSearchRef.current);
    },
  });

  useEffect(() => {
    void loadBuckets();
  }, [loadBuckets]);

  useEffect(() => {
    if (!selectedId) {
      setObjects([]);
      return;
    }
    void loadObjects(selectedId, objectSearch);
  }, [selectedId, objectSearch, loadObjects]);

  const filteredBuckets = useMemo(
    () => buckets.filter((b) => matchesQuery(`${b.name} ${b.id}`, search)),
    [buckets, search],
  );

  const totals = useMemo(() => {
    const bytes = buckets.reduce((sum, b) => sum + (b.sizeBytes || 0), 0);
    const objectsCount = buckets.reduce((sum, b) => sum + (b.objects || 0), 0);
    return { bytes, objectsCount };
  }, [buckets]);

  const copyText = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  const createBucket = async (
    payload: { name: string; region: string; publicAccess: boolean },
    confirmationToken?: string,
  ) => {
    setBusy(true);
    setError('');
    const result = await sendJson(
      '/api/cloud/storage',
      'POST',
      {
        action: 'create_bucket',
        bucket: payload,
        publicAccess: payload.publicAccess,
        options: confirmationToken ? { confirmationToken } : undefined,
      },
      'The bucket was not created.',
    );
    setBusy(false);
    if (result.status === 402) {
      setError(result.error || 'Purchase an object storage plan before creating a bucket.');
      return;
    }
    const pending = gatewayPending(result.json);
    if (pending) {
      setPendingCreate(payload);
      setGatewayResult(dataOf(result.json) as unknown as ActionExecutionResult);
      setGatewayOpen(true);
      return;
    }
    if (!result.ok) {
      setError(rewriteAdapterError(result.error || 'The bucket was not created.'));
      return;
    }
    setShowCreate(false);
    setNewName('');
    setNewPublic(false);
    setNotice(`Bucket ${payload.name} created.`);
    await loadBuckets();
    const created = asRecord(dataOf(result.json).bucket);
    if (text(created.id)) setSelectedId(text(created.id));
  };

  const uploadFiles = async (files: FileList | null) => {
    if (!selected || !files?.length) return;
    setBusy(true);
    setError('');
    for (const file of Array.from(files)) {
      const form = new FormData();
      form.set('bucket', selected.id);
      form.set('key', file.name);
      form.set('file', file);
      const result = await sendForm('/api/cloud/storage', form, `Upload failed for ${file.name}.`);
      if (!result.ok) {
        setError(result.error || `Upload failed for ${file.name}.`);
        setBusy(false);
        if (fileRef.current) fileRef.current.value = '';
        return;
      }
    }
    setNotice(files.length === 1 ? `Uploaded ${files[0].name}.` : `Uploaded ${files.length} objects.`);
    await loadBuckets();
    await loadObjects(selected.id, objectSearch);
    setBusy(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  const deleteObject = async (key: string) => {
    if (!selected) return;
    if (!window.confirm(`Delete object ${key}?`)) return;
    setBusy(true);
    const result = await sendJson('/api/cloud/storage', 'POST', {
      action: 'delete_object',
      bucketId: selected.id,
      key,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'The object was not deleted.');
      return;
    }
    setNotice(`Deleted ${key}.`);
    await loadBuckets();
    await loadObjects(selected.id, objectSearch);
  };

  const deleteBucket = async () => {
    if (!selected) return;
    const force = selected.objects > 0;
    const prompt = force
      ? `Bucket ${selected.name} still has ${selected.objects} object(s). Delete the bucket and its objects?`
      : `Delete empty bucket ${selected.name}?`;
    if (!window.confirm(prompt)) return;
    setBusy(true);
    const result = await sendJson('/api/cloud/storage', 'POST', { action: 'delete_bucket', id: selected.id, force });
    setBusy(false);
    const pending = gatewayPending(result.json);
    if (pending) {
      setGatewayResult(dataOf(result.json) as unknown as ActionExecutionResult);
      setGatewayOpen(true);
      return;
    }
    if (!result.ok) {
      setError(result.error || 'The bucket was not deleted.');
      return;
    }
    setNotice(`Deleted bucket ${selected.name}.`);
    setSelectedId(null);
    await loadBuckets();
  };

  const connected = adapter === 'minio';

  return (
    <div className="space-y-5">
      <ConsolePageHeader
        title="Object storage"
        description={STORAGE_HONESTY}
        breadcrumbs={[
          { href: '/portal/cloud', label: 'Cloud' },
          { label: 'Object storage' },
        ]}
        actions={
          <>
            <ConsoleBtn onClick={() => void loadBuckets()} disabled={loading || busy}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </ConsoleBtn>
            <ConsoleBtn variant="primary" onClick={() => setShowCreate(true)}>
              <Plus className="h-3.5 w-3.5" /> Create bucket
            </ConsoleBtn>
          </>
        }
      />

      <ProviderStatusBanner
        connected={connected}
        provider="Object store adapter"
        detail={adapterDetail || STORAGE_HONESTY}
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <HonestMeter label="Buckets" value={loading ? null : buckets.length} />
        <HonestMeter label="Objects" value={loading ? null : totals.objectsCount} />
        <HonestMeter label="Stored" value={loading ? null : formatBytes(totals.bytes)} />
        <HonestMeter label="Upload limit" value={formatBytes(maxUploadBytes)} />
        <HonestMeter label="Live sync" value={live ? 'connected' : 'reconnecting'} />
      </div>

      <ProductConnect product="storage" resource={selected?.name} />

      <div className="rounded-xl border border-hairline bg-ink-surface px-4 py-3">
        <p className="text-xs font-semibold text-text-primary-v4">{adapterTitle}</p>
        <p className="text-[11px] text-text-secondary-v4 mt-1 leading-relaxed">{adapterDetail || STORAGE_HONESTY}</p>
        <p className="text-[11px] text-text-muted-v4 mt-1 leading-relaxed">{STORAGE_HONESTY}</p>
        <ol className="mt-2 list-decimal space-y-1 pl-4 text-[11px] text-text-secondary-v4">
          <li>Create a bucket. Turn on public-read only when objects should answer at /s/&lt;bucket&gt;/&lt;key&gt;.</li>
          <li>Upload from this desk. Authenticated download stays on /api/cloud/storage.</li>
          <li>Empty stays empty until an object is stored.</li>
        </ol>
      </div>

      {error ? <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">{error}</div> : null}
      {notice ? <div className="rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-xs text-green-300">{notice}</div> : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 space-y-3">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter buckets" />
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-8 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading buckets
            </div>
          ) : filteredBuckets.length === 0 ? (
            <ConsoleEmpty
              title={buckets.length === 0 ? 'No buckets yet' : 'No buckets match this filter'}
              hint="Empty stays empty. Create a bucket after an object storage plan is on the account."
              action={
                buckets.length === 0 ? (
                  <ConsoleBtn variant="primary" onClick={() => setShowCreate(true)}>
                    Create bucket
                  </ConsoleBtn>
                ) : null
              }
            />
          ) : (
            <div className="space-y-2">
              {filteredBuckets.map((bucket) => (
                <button
                  key={bucket.id}
                  type="button"
                  onClick={() => setSelectedId(bucket.id)}
                  className={`w-full text-left p-3 rounded-xl border ${
                    selectedId === bucket.id ? 'border-signal bg-signal/5' : 'border-hairline bg-ink-surface'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold font-mono truncate text-text-primary-v4">{bucket.name}</p>
                      <p className="text-[11px] text-text-muted-v4 mt-0.5">{bucket.regionLabel}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-mono text-text-primary-v4">{bucket.sizeLabel}</p>
                      <p className="text-[11px] text-text-muted-v4">{bucket.objects} objects</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 space-y-3">
          {!selected ? (
            <ConsoleEmpty title="Select a bucket" hint="Choose a bucket to browse objects, upload files, and copy identifiers." />
          ) : (
            <>
              <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <HardDrive className="h-4 w-4 text-signal" />
                      <h2 className="text-sm font-semibold font-mono text-text-primary-v4">{selected.name}</h2>
                    </div>
                    <p className="text-[11px] text-text-muted-v4 mt-1">
                      {selected.regionLabel} · {selected.status} · created {selected.created ? selected.created.slice(0, 10) : '—'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <ConsoleBtn onClick={() => void copyText('id', selected.id)}>
                      <Copy className="h-3.5 w-3.5" /> {copied === 'id' ? 'Copied ID' : 'Copy ID'}
                    </ConsoleBtn>
                    <ConsoleBtn variant="danger" onClick={() => void deleteBucket()} disabled={busy}>
                      <Trash2 className="h-3.5 w-3.5" /> Delete bucket
                    </ConsoleBtn>
                  </div>
                </div>
                <p className="text-[11px] text-text-secondary-v4">
                  Public-read is {selected.publicAccess ? 'on' : 'off'}. Authenticated downloads stay on this desk.
                  {selected.publicAccess
                    ? ` Public objects answer at /s/${selected.name}/ plus the object key.`
                    : ' Public URLs stay closed until public-read is on at create time.'}
                </p>
              </div>

              <div
                className="rounded-xl border border-dashed border-hairline bg-ink px-4 py-6 text-center"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void uploadFiles(e.dataTransfer.files);
                }}
              >
                <Upload className="h-5 w-5 mx-auto text-text-muted-v4 mb-2" />
                <p className="text-sm text-text-primary-v4">Drop files here or choose from disk</p>
                <p className="text-[11px] text-text-muted-v4 mt-1">Portal uploads are stored. Maximum {formatBytes(maxUploadBytes)} per object.</p>
                <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => void uploadFiles(e.target.files)} />
                <div className="mt-3">
                  <ConsoleBtn variant="primary" onClick={() => fileRef.current?.click()} disabled={busy}>
                    {busy ? 'Working…' : 'Upload objects'}
                  </ConsoleBtn>
                </div>
              </div>

              <ConsoleToolbar search={objectSearch} onSearchChange={setObjectSearch} searchPlaceholder="Filter object keys" />

              {objectsLoading ? (
                <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-8 justify-center">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading objects
                </div>
              ) : objects.length === 0 ? (
                <ConsoleEmpty title="This bucket is empty" hint="Empty stays empty. Upload a file to create the first object record." />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-hairline">
                  <table className="w-full text-xs">
                    <thead className="bg-ink-surface text-text-muted-v4">
                      <tr>
                        <th className="text-left font-medium px-3 py-2">Key</th>
                        <th className="text-left font-medium px-3 py-2">Size</th>
                        <th className="text-left font-medium px-3 py-2">Type</th>
                        <th className="text-left font-medium px-3 py-2">Uploaded</th>
                        <th className="text-right font-medium px-3 py-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {objects.map((obj) => (
                        <tr key={obj.id} className="border-t border-hairline">
                          <td className="px-3 py-2 font-mono text-text-primary-v4">{obj.key}</td>
                          <td className="px-3 py-2">{obj.sizeLabel}</td>
                          <td className="px-3 py-2 text-text-muted-v4">{obj.contentType}</td>
                          <td className="px-3 py-2 text-text-muted-v4">{formatWhen(obj.uploadedAt)}</td>
                          <td className="px-3 py-2">
                            <div className="flex justify-end gap-2">
                              <a
                                className="inline-flex items-center gap-1 text-signal"
                                href={`/api/cloud/storage?bucket=${encodeURIComponent(selected.id)}&download=${encodeURIComponent(obj.key)}`}
                              >
                                <Download className="h-3.5 w-3.5" /> Download
                              </a>
                              {selected.publicAccess ? (
                                <a
                                  className="inline-flex items-center gap-1 text-signal"
                                  href={publicObjectPath(selected.name, obj.key)}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  Public URL
                                </a>
                              ) : null}
                              <button type="button" className="text-red-400" onClick={() => void deleteObject(obj.key)}>
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {showCreate ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            className="w-full max-w-md rounded-2xl border border-hairline bg-ink-surface p-5 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void createBucket({ name: newName, region: newRegion, publicAccess: newPublic });
            }}
          >
            <h3 className="text-sm font-semibold text-text-primary-v4">Create bucket</h3>
            <label className="block text-xs text-text-secondary-v4">
              Name
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="app-assets"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Inventory region
              <select
                value={newRegion}
                onChange={(e) => setNewRegion(e.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
              >
                {STORAGE_REGIONS.map((region) => (
                  <option key={region.id} value={region.id}>
                    {region.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs text-text-secondary-v4">
              <input type="checkbox" checked={newPublic} onChange={(e) => setNewPublic(e.target.checked)} />
              Public-read. Objects then answer at /s/&lt;bucket&gt;/&lt;key&gt;.
            </label>
            <div className="flex justify-end gap-2">
              <ConsoleBtn type="button" onClick={() => setShowCreate(false)}>
                Cancel
              </ConsoleBtn>
              <ConsoleBtn variant="primary" type="submit" disabled={busy}>
                Create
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
            if (pendingCreate) await createBucket(pendingCreate, token);
            setGatewayOpen(false);
          }}
          onVerifyTier2={async () => undefined}
        />
      ) : null}
    </div>
  );
}
