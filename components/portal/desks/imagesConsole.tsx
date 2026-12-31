'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { LeafErrorPanel, LeafLoadingPanel } from '@/components/portal/leaves/LeafShell';
import { deskContractById } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  aiStorageRuntimeGet,
  aiStorageRuntimePost,
  catalogAction,
  createCatalog,
  dataOf,
  deleteCatalog,
  listCatalog,
  loadAiStorageCapabilities,
  matchesQuery,
  metaText,
  saveCatalogFields,
  sendForm,
  text,
  type CatalogEvent,
  type CatalogResource,
} from '@/lib/portal/desks/ai-storage-http';

const KIND = 'images';
const PATH = '/portal/desk/images';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm';

type VariantRow = {
  name: string;
  format: string;
  width: number;
  height: number;
  bytes: number;
  quality: number;
  fit: string;
  latencyMs: number;
  preview: string;
};

type OriginalInfo = {
  width: number;
  height: number;
  format: string;
  bytes: number;
  preview: string;
};

function asVariants(value: unknown): VariantRow[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const row = item as Record<string, unknown>;
      return {
        name: text(row.name),
        format: text(row.format),
        width: Number(row.width) || 0,
        height: Number(row.height) || 0,
        bytes: Number(row.bytes) || 0,
        quality: Number(row.quality) || 0,
        fit: text(row.fit),
        latencyMs: Number(row.latencyMs) || 0,
        preview: text(row.preview),
      };
    })
    .filter((row) => row.name);
}

async function drawLivePreview(
  sourceUrl: string,
  opts: {
    width: string;
    height: string;
    fit: string;
    cropLeft: string;
    cropTop: string;
    cropWidth: string;
    cropHeight: string;
    format: string;
    quality: string;
  },
): Promise<string | null> {
  const image = new Image();
  image.crossOrigin = 'use-credentials';
  const loaded = await new Promise<boolean>((resolve) => {
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    image.src = sourceUrl;
  });
  if (!loaded || !image.naturalWidth) return null;

  const cropWidth = Number(opts.cropWidth);
  const cropHeight = Number(opts.cropHeight);
  const useCrop = Number.isInteger(cropWidth) && Number.isInteger(cropHeight) && cropWidth > 0 && cropHeight > 0;
  const sx = useCrop ? Number(opts.cropLeft) || 0 : 0;
  const sy = useCrop ? Number(opts.cropTop) || 0 : 0;
  const sw = useCrop ? cropWidth : image.naturalWidth;
  const sh = useCrop ? cropHeight : image.naturalHeight;
  const targetW = Number(opts.width) || sw;
  const targetH = Number(opts.height) || sh;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, targetW);
  canvas.height = Math.max(1, targetH);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  let dx = 0;
  let dy = 0;
  let dw = canvas.width;
  let dh = canvas.height;
  if (opts.fit === 'contain' || opts.fit === 'inside') {
    const scale = Math.min(canvas.width / sw, canvas.height / sh);
    dw = Math.max(1, Math.round(sw * scale));
    dh = Math.max(1, Math.round(sh * scale));
    dx = Math.round((canvas.width - dw) / 2);
    dy = Math.round((canvas.height - dh) / 2);
  } else if (opts.fit === 'cover') {
    const scale = Math.max(canvas.width / sw, canvas.height / sh);
    const cw = canvas.width / scale;
    const ch = canvas.height / scale;
    const cx = sx + (sw - cw) / 2;
    const cy = sy + (sh - ch) / 2;
    ctx.drawImage(image, cx, cy, cw, ch, 0, 0, canvas.width, canvas.height);
    const mime = opts.format === 'png' ? 'image/png' : opts.format === 'webp' ? 'image/webp' : 'image/jpeg';
    return canvas.toDataURL(mime, Math.min(1, Math.max(0.01, Number(opts.quality) / 100 || 0.8)));
  }
  ctx.drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh);
  const mime = opts.format === 'png' ? 'image/png' : opts.format === 'webp' ? 'image/webp' : 'image/jpeg';
  return canvas.toDataURL(mime, Math.min(1, Math.max(0.01, Number(opts.quality) / 100 || 0.8)));
}

export function ImagesConsole({ leaf }: { leaf?: string }) {
  const contract = deskContractById(KIND);
  const activeLeaf = leaf || 'overview';
  const [rows, setRows] = useState<CatalogResource[]>([]);
  const [events, setEvents] = useState<CatalogEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [environment, setEnvironment] = useState('production');
  const [binding, setBinding] = useState('');
  const [triggerNote, setTriggerNote] = useState('');
  const [transformReady, setTransformReady] = useState(false);
  const [runtimeReason, setRuntimeReason] = useState('The image transform runtime has not answered.');
  const [file, setFile] = useState<File | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [original, setOriginal] = useState<OriginalInfo | null>(null);
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [lastTransformMs, setLastTransformMs] = useState<number | null>(null);
  const [variantName, setVariantName] = useState('thumb');
  const [width, setWidth] = useState('320');
  const [height, setHeight] = useState('240');
  const [fit, setFit] = useState('cover');
  const [cropLeft, setCropLeft] = useState('0');
  const [cropTop, setCropTop] = useState('0');
  const [cropWidth, setCropWidth] = useState('');
  const [cropHeight, setCropHeight] = useState('');
  const [format, setFormat] = useState('webp');
  const [quality, setQuality] = useState('80');
  const [livePreview, setLivePreview] = useState<string | null>(null);
  const [afterPreview, setAfterPreview] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [catalog, caps] = await Promise.all([listCatalog(KIND), loadAiStorageCapabilities()]);
    setRows(catalog.rows);
    setError(catalog.error || caps.error);
    setTransformReady(Boolean(caps.capabilities?.images.transform));
    setRuntimeReason(caps.capabilities?.images.reason || caps.error || 'The image transform runtime has not answered.');
    setSelectedId((prev) => (prev && catalog.rows.some((row) => row.id === prev) ? prev : catalog.rows[0]?.id || null));
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: PATH, onRemoteChange: () => void load() });
  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(
    () => rows.filter((row) => matchesQuery(`${row.name} ${metaText(row.metadata, 'originalFormat')} ${row.status}`, search)),
    [rows, search],
  );
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  const loadSelected = useCallback(async (id: string) => {
    const result = await aiStorageRuntimeGet('images', id);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const data = dataOf(result.json);
    const nextOriginal = data.original && typeof data.original === 'object' ? (data.original as Record<string, unknown>) : null;
    setOriginal(
      nextOriginal
        ? {
            width: Number(nextOriginal.width) || 0,
            height: Number(nextOriginal.height) || 0,
            format: text(nextOriginal.format),
            bytes: Number(nextOriginal.bytes) || 0,
            preview: text(nextOriginal.preview),
          }
        : null,
    );
    setVariants(asVariants(data.variants));
    setLastTransformMs(typeof data.lastTransformMs === 'number' ? data.lastTransformMs : null);
  }, []);

  useEffect(() => {
    if (!selected) {
      setOriginal(null);
      setVariants([]);
      setLastTransformMs(null);
      return;
    }
    setEnvironment(selected.environment || 'production');
    setBinding(metaText(selected.metadata, 'binding'));
    setTriggerNote(metaText(selected.metadata, 'triggerNote'));
    void loadSelected(selected.id);
  }, [selected, loadSelected]);

  useEffect(() => {
    if (!file) {
      setLocalPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setLocalPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const source = localPreview || original?.preview;
    if (!source || !transformReady) {
      setLivePreview(null);
      return;
    }
    let cancelled = false;
    void drawLivePreview(source, { width, height, fit, cropLeft, cropTop, cropWidth, cropHeight, format, quality }).then((url) => {
      if (!cancelled) setLivePreview(url);
    });
    return () => {
      cancelled = true;
    };
  }, [localPreview, original?.preview, transformReady, width, height, fit, cropLeft, cropTop, cropWidth, cropHeight, format, quality]);

  useEffect(() => {
    if ((activeLeaf !== 'events' && activeLeaf !== 'metrics' && activeLeaf !== 'logs') || !selected) return;
    void catalogAction(KIND, selected.id, activeLeaf === 'metrics' ? 'metrics' : 'logs').then((result) => {
      if (result.error) setError(result.error);
      setEvents(result.events);
    });
  }, [activeLeaf, selected]);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    const created = await createCatalog({
      kind: KIND,
      name: name.trim(),
      environment,
      metadata: { stored: false, variants: [] },
    });
    setBusy(false);
    if (created.error) setError(created.error);
    else {
      setName('');
      setNotice('Image record saved. Upload a file to store bytes.');
      await load();
    }
  }

  async function upload() {
    if (!selected || !file || !transformReady) return;
    setBusy(true);
    const form = new FormData();
    form.set('product', 'images');
    form.set('id', selected.id);
    form.set('file', file);
    const uploaded = await sendForm('/api/portal/ai-storage-runtime', form, 'The image bytes were not stored.');
    setBusy(false);
    if (!uploaded.ok) {
      setError(uploaded.error);
      return;
    }
    setFile(null);
    setAfterPreview(null);
    setNotice('Original image stored on this deployment.');
    setError(null);
    await load();
    await loadSelected(selected.id);
  }

  async function applyTransform() {
    if (!selected || !original || !transformReady) return;
    setBusy(true);
    const crop = cropWidth && cropHeight
      ? { left: Number(cropLeft) || 0, top: Number(cropTop) || 0, width: Number(cropWidth), height: Number(cropHeight) }
      : undefined;
    const result = await aiStorageRuntimePost({
      product: 'images',
      action: 'transform',
      id: selected.id,
      variant: variantName,
      width: width || undefined,
      height: height || undefined,
      fit,
      crop,
      format,
      quality: Number(quality),
    }, 'The transform did not complete.');
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const data = dataOf(result.json);
    const latency = typeof data.latencyMs === 'number' ? data.latencyMs : null;
    setLastTransformMs(latency);
    const preview = text(asRecordPreview(data.variant));
    setAfterPreview(preview ? `${preview}&t=${Date.now()}` : null);
    setNotice(latency == null ? 'Variant stored.' : `Variant stored in ${latency} ms.`);
    setError(null);
    await loadSelected(selected.id);
  }

  async function removeVariant(variant: string) {
    if (!selected) return;
    setBusy(true);
    const result = await aiStorageRuntimePost({
      product: 'images',
      action: 'delete-variant',
      id: selected.id,
      variant,
    }, 'The variant was not deleted.');
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (afterPreview?.includes(`preview=${encodeURIComponent(variant)}`)) setAfterPreview(null);
    setNotice(`Variant ${variant} deleted.`);
    await loadSelected(selected.id);
  }

  async function saveSettings() {
    if (!selected) return;
    setBusy(true);
    const saved = await saveCatalogFields(KIND, selected.id, { environment });
    setBusy(false);
    if (saved.error) setError(saved.error);
    else setNotice('Image settings saved.');
    await load();
  }

  async function saveBinding() {
    if (!selected) return;
    setBusy(true);
    const saved = await saveCatalogFields(KIND, selected.id, { binding });
    setBusy(false);
    if (saved.error) setError(saved.error);
    else setNotice('Binding saved. This desk stores the name. It does not attach a live image adapter.');
    await load();
  }

  async function saveTriggerNote() {
    if (!selected) return;
    setBusy(true);
    const saved = await saveCatalogFields(KIND, selected.id, { triggerNote });
    setBusy(false);
    if (saved.error) setError(saved.error);
    else setNotice('Trigger note saved. This desk does not start a transform from that note.');
    await load();
  }

  async function remove(row: CatalogResource) {
    if (!window.confirm(`Delete image ${row.name}?`)) return;
    await aiStorageRuntimePost({ product: 'images', action: 'delete-bytes', id: row.id }, 'Stored image bytes were not deleted.');
    const deleted = await deleteCatalog(row.id);
    if (deleted.error) setError(deleted.error);
    else setNotice('Image deleted.');
    await load();
  }

  if (!contract) return <ConsoleEmpty title="Unknown desk" hint="Images is not on this portal." />;
  if (!contract.leaves.some((item) => item.id === activeLeaf) && activeLeaf !== 'overview') {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on Images. Use the desk tabs to open a listed leaf." />;
  }

  const beforeSrc = localPreview || original?.preview || null;
  const storedCount = rows.filter((row) => Boolean(row.metadata?.stored)).length;

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title={contract.label}
        description="Upload an image, preview a transform, and store variants on this deployment."
        breadcrumbs={[{ href: '/portal', label: 'Portal' }, { href: `/portal/hub/${contract.group}`, label: contract.group }, { label: contract.label }]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      <ProviderStatusBanner
        connected={transformReady}
        provider="In-process image transforms"
        detail={transformReady ? 'In-process transforms run on this deployment and record measured latency.' : runtimeReason.replace(/\s*This is not a global Images CDN\.?/i, '').trim() || 'The image transform runtime has not answered.'}
      />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <HonestMeter label="Images" value={loading ? null : rows.length} />
        <HonestMeter label="Stored originals" value={loading ? null : storedCount} />
        <HonestMeter label="Variants" value={selected ? variants.length : null} />
        <HonestMeter label="Transform" value={transformReady ? 'available' : 'Unavailable'} />
        <HonestMeter label="Last transform ms" value={lastTransformMs} unavailable="Unavailable until a transform runs" />
      </div>
      <ConsoleTabs items={contract.leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {loading && rows.length === 0 && !error ? <LeafLoadingPanel label="Images" /> : null}
      {loading && rows.length > 0 ? <p className="text-xs text-text-muted-v4">Refreshing images…</p> : null}

      {activeLeaf === 'overview' || activeLeaf === 'library' || activeLeaf === 'deployments' || activeLeaf === 'bindings' ? (
        <div className="space-y-3 rounded border border-hairline p-3">
          <p className="text-sm font-medium">Record image</p>
          <div className="grid gap-2 md:grid-cols-2">
            <label className="grid gap-1 text-xs text-text-muted-v4">Name<input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Environment<input className={inputClass} value={environment} onChange={(e) => setEnvironment(e.target.value)} /></label>
          </div>
          <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>Record image</ConsoleBtn>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search images" />
      {!loading && filtered.length === 0 ? <ConsoleEmpty title="No images" hint="Record a name, then upload a JPEG, PNG, WebP, AVIF, or GIF." /> : null}

      {filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(20rem,28rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4"><tr><th className="p-2">Name</th><th className="p-2">Original</th><th className="p-2">Stored</th><th className="p-2">Status</th></tr></thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td className="p-2 font-medium">{row.name}</td>
                    <td className="p-2">{row.metadata?.stored ? `${metaText(row.metadata, 'originalWidth', '?')}×${metaText(row.metadata, 'originalHeight', '?')} ${metaText(row.metadata, 'originalFormat')}` : 'No file yet'}</td>
                    <td className="p-2">{row.metadata?.stored ? 'yes' : 'no'}</td>
                    <td className="p-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>

              {(activeLeaf === 'overview' || activeLeaf === 'library' || activeLeaf === 'deployments') ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">
                    Upload image
                    <input className={inputClass} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" onChange={(e) => setFile(e.target.files?.[0] || null)} />
                  </label>
                  <ConsoleBtn variant="primary" disabled={busy || !file || !transformReady} onClick={() => void upload()}>Store original</ConsoleBtn>
                </div>
              ) : null}

              {transformReady && (activeLeaf === 'overview' || activeLeaf === 'transforms' || activeLeaf === 'library' || activeLeaf === 'deployments') ? (
                <div className="space-y-2">
                  <p className="text-xs text-text-muted-v4">Live preview uses the browser canvas. Store variant runs sharp on this deployment and records the measured latency.</p>
                  <div className="grid gap-2 md:grid-cols-2">
                    <label className="grid gap-1 text-xs text-text-muted-v4">Variant<input className={inputClass} value={variantName} onChange={(e) => setVariantName(e.target.value)} /></label>
                    <label className="grid gap-1 text-xs text-text-muted-v4">Format
                      <select className={inputClass} value={format} onChange={(e) => setFormat(e.target.value)}>
                        <option value="jpeg">jpeg</option>
                        <option value="png">png</option>
                        <option value="webp">webp</option>
                        <option value="avif">avif</option>
                      </select>
                    </label>
                    <label className="grid gap-1 text-xs text-text-muted-v4">Width<input className={inputClass} value={width} onChange={(e) => setWidth(e.target.value)} /></label>
                    <label className="grid gap-1 text-xs text-text-muted-v4">Height<input className={inputClass} value={height} onChange={(e) => setHeight(e.target.value)} /></label>
                    <label className="grid gap-1 text-xs text-text-muted-v4">Fit
                      <select className={inputClass} value={fit} onChange={(e) => setFit(e.target.value)}>
                        <option value="cover">cover</option>
                        <option value="contain">contain</option>
                        <option value="fill">fill</option>
                        <option value="inside">inside</option>
                      </select>
                    </label>
                    <label className="grid gap-1 text-xs text-text-muted-v4">Quality<input className={inputClass} value={quality} onChange={(e) => setQuality(e.target.value)} /></label>
                    <label className="grid gap-1 text-xs text-text-muted-v4">Crop left<input className={inputClass} value={cropLeft} onChange={(e) => setCropLeft(e.target.value)} /></label>
                    <label className="grid gap-1 text-xs text-text-muted-v4">Crop top<input className={inputClass} value={cropTop} onChange={(e) => setCropTop(e.target.value)} /></label>
                    <label className="grid gap-1 text-xs text-text-muted-v4">Crop width<input className={inputClass} value={cropWidth} onChange={(e) => setCropWidth(e.target.value)} /></label>
                    <label className="grid gap-1 text-xs text-text-muted-v4">Crop height<input className={inputClass} value={cropHeight} onChange={(e) => setCropHeight(e.target.value)} /></label>
                  </div>
                  <div className="grid gap-2 md:grid-cols-2">
                    <figure className="space-y-1">
                      <figcaption className="text-xs text-text-muted-v4">Before</figcaption>
                      {beforeSrc ? <img src={beforeSrc} alt="Original image" className="max-h-48 w-full rounded border border-hairline object-contain bg-ink-surface" /> : <ConsoleEmpty title="No original" hint="Upload an image to preview it." />}
                    </figure>
                    <figure className="space-y-1">
                      <figcaption className="text-xs text-text-muted-v4">After {afterPreview ? 'stored variant' : 'live preview'}</figcaption>
                      {afterPreview || livePreview ? <img src={afterPreview || livePreview || ''} alt="Transformed preview" className="max-h-48 w-full rounded border border-hairline object-contain bg-ink-surface" /> : <ConsoleEmpty title="No preview" hint="Choose transform settings to preview the result." />}
                    </figure>
                  </div>
                  <ConsoleBtn variant="primary" disabled={busy || !original} onClick={() => void applyTransform()}>Store variant</ConsoleBtn>
                </div>
              ) : null}

              {!transformReady ? <ConsoleEmpty title="Transform unavailable" hint={runtimeReason} /> : null}

              {(activeLeaf === 'variants' || activeLeaf === 'deployments' || activeLeaf === 'overview') ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium">Stored variants</p>
                  {variants.length === 0 ? <ConsoleEmpty title="No variants stored" hint="Store a transform to create a named variant." /> : (
                    <ul className="space-y-2 text-xs">
                      {variants.map((item) => (
                        <li key={item.name} className="rounded border border-hairline p-2">
                          <div className="flex items-center justify-between gap-2">
                            <span>{item.name} · {item.width}×{item.height} · {item.format} · {item.latencyMs} ms</span>
                            <ConsoleBtn variant="danger" disabled={busy} onClick={() => void removeVariant(item.name)}>Delete</ConsoleBtn>
                          </div>
                          {item.preview ? <img src={item.preview} alt={`${item.name} variant`} className="mt-2 max-h-32 w-full rounded object-contain" /> : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}

              {activeLeaf === 'settings' ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">Environment<input className={inputClass} value={environment} onChange={(e) => setEnvironment(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveSettings()}>Save settings</ConsoleBtn>
                </div>
              ) : null}
              {activeLeaf === 'bindings' ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">Binding<input className={inputClass} value={binding} onChange={(e) => setBinding(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveBinding()}>Save binding</ConsoleBtn>
                  <p className="text-xs text-text-muted-v4">The binding stays a stored name. Upload stays on Library. Transform stays on Transforms.</p>
                </div>
              ) : null}
              {activeLeaf === 'triggers' ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">Trigger<input className={inputClass} value={triggerNote} onChange={(e) => setTriggerNote(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveTriggerNote()}>Record trigger</ConsoleBtn>
                  <ConsoleEmpty title="Trigger runtime unavailable" hint="This desk stores the trigger note. No image event trigger runtime is attached." />
                </div>
              ) : null}
              <ConsoleBtn variant="danger" onClick={() => void remove(selected)}>Delete image</ConsoleBtn>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeLeaf === 'events' || activeLeaf === 'metrics' || activeLeaf === 'logs' ? (
        <div className="space-y-2">
          {events.length === 0 ? <ConsoleEmpty title="No events yet" hint="Empty stays empty until this desk writes a change." /> : events.map((event, index) => (
            <div key={event.id || String(index)} className="rounded border border-hairline p-3 text-sm">
              {(event.action || 'event') + ' · ' + (event.outcome || event.detail || '')}
              <span className="block text-xs text-text-muted-v4">{event.created_at}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function asRecordPreview(value: unknown): string {
  if (!value || typeof value !== 'object') return '';
  return text((value as Record<string, unknown>).preview);
}

export default ImagesConsole;
