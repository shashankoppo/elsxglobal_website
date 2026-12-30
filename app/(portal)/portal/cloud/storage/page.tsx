'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, HardDrive, Loader2, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import { ActionExecutionResult } from '@/lib/action-gateway/types';
import { STORAGE_REGIONS, formatBytes } from '@/lib/storage/objectKeys';
import { ProductConnect } from '@/components/console/ProductConnect';
import { useDeskSync } from '@/hooks/use-desk-sync';

const STORAGE_DESK_PATH = '/portal/cloud/storage';
const STORAGE_HONESTY =
  'Buckets and objects stay on this account. Public objects answer at /s/<bucket>/<key> on this deployment. Empty stays empty.';

function honestAdapterCopy(title: string, detail: string) {
  const blob = `${title} ${detail}`;
  if (/s3/i.test(blob)) {
    return {
      title: 'Object store on this deployment',
      detail:
        'Object bytes are stored for this account. Authenticated downloads stay on this desk. Public objects answer at /s/<bucket>/<key>.',
    };
  }
  return {
    title: title || 'Platform file store',
    detail:
      detail ||
      'Object bytes are stored on this deployment’s file store. Public objects answer at /s/<bucket>/<key>.',
  };
}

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

function apiError(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string }; data?: { error?: string } };
  if (typeof body.error === 'string') return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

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
  const [adapterTitle, setAdapterTitle] = useState('Platform file store');
  const [adapterDetail, setAdapterDetail] = useState('');
  const [maxUploadBytes, setMaxUploadBytes] = useState(10 * 1024 * 1024);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRegion, setNewRegion] = useState('ap_south_mumbai');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [gatewayResult, setGatewayResult] = useState<ActionExecutionResult | null>(null);
  const [pendingCreate, setPendingCreate] = useState<{ name: string; region: string } | null>(null);

  const selected = buckets.find((b) => b.id === selectedId) || null;
  const selectedIdRef = useRef(selectedId);
  const objectSearchRef = useRef(objectSearch);
  selectedIdRef.current = selectedId;
  objectSearchRef.current = objectSearch;

  const loadBuckets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/storage');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBuckets([]);
        setError(apiError(json, 'Storage could not be loaded.'));
        return;
      }
      const data = json.data || json;
      const list = Array.isArray(data.buckets) ? data.buckets : [];
      setBuckets(list);
      const adapter = honestAdapterCopy(data.adapterTitle || 'Platform file store', data.adapterDetail || '');
      setAdapterTitle(adapter.title);
      setAdapterDetail(adapter.detail);
      if (data.maxUploadBytes) setMaxUploadBytes(Number(data.maxUploadBytes));
      setSelectedId((prev) => (prev && list.some((b: Bucket) => b.id === prev) ? prev : list[0]?.id || null));
    } catch {
      setBuckets([]);
      setError('Storage could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadObjects = useCallback(async (bucketId: string, prefix: string) => {
    setObjectsLoading(true);
    try {
      const params = new URLSearchParams({ bucket: bucketId });
      if (prefix.trim()) params.set('prefix', prefix.trim());
      const res = await fetch(`/api/cloud/storage?${params.toString()}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setObjects([]);
        setError(apiError(json, 'Objects could not be loaded.'));
        return;
      }
      const data = json.data || json;
      setObjects(Array.isArray(data.objects) ? data.objects : []);
    } catch {
      setObjects([]);
    } finally {
      setObjectsLoading(false);
    }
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

  const filteredBuckets = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return buckets;
    return buckets.filter((b) => b.name.toLowerCase().includes(q) || b.id.toLowerCase().includes(q));
  }, [buckets, search]);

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

  const createBucket = async (payload: { name: string; region: string }, confirmationToken?: string) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/storage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_bucket',
          bucket: payload,
          options: confirmationToken ? { confirmationToken } : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 402) {
        setError(apiError(json, 'Purchase an object storage plan before creating a bucket.'));
        return;
      }
      const data = json.data || json;
      if (data.status && data.status !== 'executed') {
        setPendingCreate(payload);
        setGatewayResult(data as ActionExecutionResult);
        setGatewayOpen(true);
        return;
      }
      if (!res.ok || json.success === false) {
        setError(apiError(json, 'The bucket was not created.'));
        return;
      }
      setShowCreate(false);
      setNewName('');
      setNotice(`Bucket ${payload.name} created.`);
      await loadBuckets();
      if (data.bucket?.id) setSelectedId(data.bucket.id);
    } catch {
      setError('The bucket was not created.');
    } finally {
      setBusy(false);
    }
  };

  const uploadFiles = async (files: FileList | null) => {
    if (!selected || !files?.length) return;
    setBusy(true);
    setError('');
    try {
      for (const file of Array.from(files)) {
        const form = new FormData();
        form.set('bucket', selected.id);
        form.set('key', file.name);
        form.set('file', file);
        const res = await fetch('/api/cloud/storage', { method: 'POST', body: form });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(apiError(json, `Upload failed for ${file.name}.`));
          return;
        }
      }
      setNotice(files.length === 1 ? `Uploaded ${files[0].name}.` : `Uploaded ${files.length} objects.`);
      await loadBuckets();
      await loadObjects(selected.id, objectSearch);
    } catch {
      setError('The upload did not complete.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const deleteObject = async (key: string) => {
    if (!selected) return;
    if (!window.confirm(`Delete object ${key}?`)) return;
    setBusy(true);
    try {
      const res = await fetch('/api/cloud/storage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_object', bucketId: selected.id, key }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(apiError(json, 'The object was not deleted.'));
        return;
      }
      setNotice(`Deleted ${key}.`);
      await loadBuckets();
      await loadObjects(selected.id, objectSearch);
    } finally {
      setBusy(false);
    }
  };

  const deleteBucket = async () => {
    if (!selected) return;
    const force = selected.objects > 0;
    const prompt = force
      ? `Bucket ${selected.name} still has ${selected.objects} object(s). Delete the bucket and its objects?`
      : `Delete empty bucket ${selected.name}?`;
    if (!window.confirm(prompt)) return;
    setBusy(true);
    try {
      const res = await fetch('/api/cloud/storage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_bucket', id: selected.id, force }),
      });
      const json = await res.json().catch(() => ({}));
      const data = json.data || json;
      if (data.status && data.status !== 'executed') {
        setGatewayResult(data as ActionExecutionResult);
        setGatewayOpen(true);
        return;
      }
      if (!res.ok) {
        setError(apiError(json, 'The bucket was not deleted.'));
        return;
      }
      setNotice(`Deleted bucket ${selected.name}.`);
      setSelectedId(null);
      await loadBuckets();
    } finally {
      setBusy(false);
    }
  };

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

      <ProductConnect product="storage" resource={selected?.name} />

      <ConsoleStatStrip
        items={[
          { label: 'Buckets', value: buckets.length },
          { label: 'Objects', value: totals.objectsCount },
          { label: 'Stored', value: formatBytes(totals.bytes), tone: 'signal' },
          { label: 'Upload limit', value: formatBytes(maxUploadBytes) },
          { label: 'Live sync', value: live ? 'connected' : 'reconnecting', tone: live ? 'signal' : 'warn' },
        ]}
      />

      <div className="rounded-xl border border-hairline bg-ink-surface px-4 py-3">
        <p className="text-xs font-semibold text-text-primary-v4">{adapterTitle}</p>
        <p className="text-[11px] text-text-secondary-v4 mt-1 leading-relaxed">
          {adapterDetail || STORAGE_HONESTY}
        </p>
        <p className="text-[11px] text-text-muted-v4 mt-1 leading-relaxed">{STORAGE_HONESTY}</p>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">{error}</div>
      ) : null}
      {notice ? (
        <div className="rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-xs text-green-300">{notice}</div>
      ) : null}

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
                    <ConsoleBtn onClick={() => void copyText('uri', `vault://${selected.name}`)}>
                      <Copy className="h-3.5 w-3.5" /> {copied === 'uri' ? 'Copied URI' : 'Copy URI'}
                    </ConsoleBtn>
                    <ConsoleBtn variant="danger" onClick={() => void deleteBucket()} disabled={busy}>
                      <Trash2 className="h-3.5 w-3.5" /> Delete bucket
                    </ConsoleBtn>
                  </div>
                </div>
                <p className="text-[11px] text-text-secondary-v4">
                  Public-read is {selected.publicAccess ? 'on' : 'off'}. Authenticated downloads stay on this desk. Public objects answer at /s/{selected.name}/ plus the object key.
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
                <input
                  ref={fileRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => void uploadFiles(e.target.files)}
                />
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
                          <td className="px-3 py-2 text-text-muted-v4">{obj.uploadedAt ? obj.uploadedAt.slice(0, 19).replace('T', ' ') : '—'}</td>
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
                                  href={`/s/${encodeURIComponent(selected.name)}/${obj.key.split('/').map(encodeURIComponent).join('/')}`}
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
              void createBucket({ name: newName, region: newRegion });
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
