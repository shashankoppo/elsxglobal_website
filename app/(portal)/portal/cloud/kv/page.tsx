'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Database, Key, Loader2, Pencil, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import { ActionExecutionResult } from '@/lib/action-gateway/types';
import { CONTACT } from '@/lib/contact';
import { ProductConnect } from '@/components/console/ProductConnect';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  MAX_TTL_SECONDS,
  MAX_VALUE_BYTES,
  formatBytes,
  formatTtlLabel,
  sanitizeKvKey,
  sanitizeKvValue,
  sanitizeNamespaceDescription,
  sanitizeNamespaceName,
  sanitizeTtlSeconds,
} from '@/lib/kv/keys';

const KV_DESK_PATH = '/portal/cloud/kv';
const KV_HONESTY = 'Keys stay in the platform store on this deployment. Empty stays empty.';

type Namespace = {
  id: string;
  name: string;
  description: string | null;
  entryCount: number;
  sizeBytes: number;
  sizeLabel: string;
  createdAt: string;
};

type KvEntry = {
  key: string;
  value: string;
  preview: string;
  sizeBytes: number;
  ttlSeconds: number | null;
  expiresAt: string | null;
  updatedAt: string;
};

type PendingMutation =
  | { action: 'create_namespace'; name: string; description: string; intentId: string }
  | { action: 'update_namespace'; namespaceId: string; description: string; intentId: string }
  | { action: 'put'; namespaceId: string; key: string; value: string; ttl?: number; intentId: string }
  | { action: 'delete_key'; namespaceId: string; key: string; intentId: string }
  | { action: 'delete_namespace'; namespaceId: string; intentId: string };

function apiError(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string') return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

function gatewayPayload(json: Record<string, unknown>): ActionExecutionResult | null {
  const data = (json.data || json) as ActionExecutionResult & { gateway?: ActionExecutionResult };
  if (data?.status && data.status !== 'executed') return data;
  if (data?.gateway?.status && data.gateway.status !== 'executed') return data.gateway;
  return null;
}

export default function KvManagementPage() {
  const [namespaces, setNamespaces] = useState<Namespace[]>([]);
  const [entries, setEntries] = useState<KvEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [nsSearch, setNsSearch] = useState('');
  const [keySearch, setKeySearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [keysLoading, setKeysLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [backendTitle, setBackendTitle] = useState('Account key-value inventory');
  const [backendDetail, setBackendDetail] = useState('');
  const [stats, setStats] = useState({ totalNamespaces: 0, totalKeys: 0, totalSizeLabel: '0 B' });
  const [truncated, setTruncated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [showCreateNs, setShowCreateNs] = useState(false);
  const [newNsName, setNewNsName] = useState('');
  const [newNsDescription, setNewNsDescription] = useState('');
  const [nsFormError, setNsFormError] = useState('');
  const [showEditNs, setShowEditNs] = useState(false);
  const [editNsDescription, setEditNsDescription] = useState('');
  const [showEntryForm, setShowEntryForm] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [entryKey, setEntryKey] = useState('');
  const [entryValue, setEntryValue] = useState('');
  const [entryTtl, setEntryTtl] = useState('');
  const [entryFormError, setEntryFormError] = useState('');
  const [showBulk, setShowBulk] = useState(false);
  const [bulkJson, setBulkJson] = useState('');
  const [bulkError, setBulkError] = useState('');
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [gatewayResult, setGatewayResult] = useState<ActionExecutionResult | null>(null);
  const [pending, setPending] = useState<PendingMutation | null>(null);

  const selected = namespaces.find((ns) => ns.id === selectedId) || null;
  const selectedEntry = entries.find((entry) => entry.key === selectedKey) || null;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const loadNamespaces = useCallback(async (keepId?: string | null) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/kv');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNamespaces([]);
        setError(apiError(json, 'Namespaces could not be loaded.'));
        return;
      }
      const data = json.data || json;
      const list = Array.isArray(data.namespaces) ? data.namespaces : [];
      setNamespaces(list);
      setBackendTitle(data.backend?.title || 'Account key-value inventory');
      setBackendDetail(data.backend?.detail || '');
      setStats({
        totalNamespaces: Number(data.stats?.totalNamespaces || list.length),
        totalKeys: Number(data.stats?.totalKeys || 0),
        totalSizeLabel: data.stats?.totalSizeLabel || '0 B',
      });
      setSelectedId((prev) => {
        const wanted = keepId === undefined ? prev : keepId;
        if (wanted && list.some((ns: Namespace) => ns.id === wanted)) return wanted;
        return list[0]?.id || null;
      });
    } catch {
      setNamespaces([]);
      setError('Namespaces could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadEntries = useCallback(async (namespaceId: string) => {
    setKeysLoading(true);
    try {
      const res = await fetch(`/api/cloud/kv?namespace=${encodeURIComponent(namespaceId)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEntries([]);
        setError(apiError(json, 'Keys could not be loaded.'));
        return;
      }
      const data = json.data || json;
      const list = Array.isArray(data.entries) ? data.entries : [];
      setEntries(list);
      setTruncated(Boolean(data.truncated));
      setSelectedKey((prev) => (prev && list.some((entry: KvEntry) => entry.key === prev) ? prev : list[0]?.key || null));
    } catch {
      setEntries([]);
      setError('Keys could not be loaded.');
    } finally {
      setKeysLoading(false);
    }
  }, []);

  const { live } = useDeskSync({
    path: KV_DESK_PATH,
    onRemoteChange: () => {
      const namespaceId = selectedIdRef.current;
      void loadNamespaces(namespaceId);
      if (namespaceId) void loadEntries(namespaceId);
    },
  });

  useEffect(() => {
    void loadNamespaces();
  }, [loadNamespaces]);

  useEffect(() => {
    if (!selectedId) {
      setEntries([]);
      setSelectedKey(null);
      return;
    }
    void loadEntries(selectedId);
  }, [selectedId, loadEntries]);

  const filteredNamespaces = useMemo(() => {
    const q = nsSearch.trim().toLowerCase();
    if (!q) return namespaces;
    return namespaces.filter((ns) => ns.name.includes(q) || (ns.description || '').toLowerCase().includes(q));
  }, [namespaces, nsSearch]);

  const filteredEntries = useMemo(() => {
    const q = keySearch.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((entry) => entry.key.toLowerCase().includes(q) || entry.value.toLowerCase().includes(q));
  }, [entries, keySearch]);

  const copyText = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  const mutate = async (payload: Record<string, unknown>, confirmationToken?: string, intentId?: string) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/kv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          options: confirmationToken || intentId ? { confirmationToken, intentId } : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 402) {
        setError(apiError(json, 'Purchase a KV plan before creating a namespace.'));
        return false;
      }
      const pendingGateway = gatewayPayload(json);
      if (pendingGateway) {
        setGatewayResult(pendingGateway);
        setGatewayOpen(true);
        return { pending: true as const, intentId: pendingGateway.intentId };
      }
      if (!res.ok || json.success === false) {
        setError(apiError(json, 'The key-value change was not saved.'));
        return false;
      }
      return json.data || json;
    } catch {
      setError('The key-value change was not saved.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const remove = async (namespaceId: string, key?: string, confirmationToken?: string, intentId?: string) => {
    setBusy(true);
    setError('');
    try {
      const params = new URLSearchParams({ namespace: namespaceId });
      if (key) params.set('key', key);
      const res = await fetch(`/api/cloud/kv?${params.toString()}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          options: confirmationToken || intentId ? { confirmationToken, intentId } : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      const pendingGateway = gatewayPayload(json);
      if (pendingGateway) {
        setGatewayResult(pendingGateway);
        setGatewayOpen(true);
        return { pending: true as const, intentId: pendingGateway.intentId };
      }
      if (!res.ok) {
        setError(apiError(json, key ? 'The key was not deleted.' : 'The namespace was not deleted.'));
        return false;
      }
      return json.data || json;
    } catch {
      setError(key ? 'The key was not deleted.' : 'The namespace was not deleted.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const createNamespace = async (name: string, description: string, confirmationToken?: string, intentId?: string) => {
    setNsFormError('');
    const safeName = sanitizeNamespaceName(name);
    const safeDescription = sanitizeNamespaceDescription(description);
    if (!safeName) {
      setNsFormError('Use 2–63 characters: letters, numbers, hyphen, or underscore.');
      return;
    }
    if (safeDescription === null) {
      setNsFormError('Description must be 240 characters or fewer.');
      return;
    }
    const result = await mutate(
      { action: 'create_namespace', name: safeName, description: safeDescription },
      confirmationToken,
      intentId,
    );
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'create_namespace', name: safeName, description: safeDescription, intentId: result.intentId });
      return;
    }
    if (!result) {
      setNsFormError('The namespace was not created.');
      return;
    }
    setShowCreateNs(false);
    setNewNsName('');
    setNewNsDescription('');
    setNotice(`Namespace ${safeName} saved on this account.`);
    const createdId = (result as { namespace?: Namespace }).namespace?.id;
    await loadNamespaces(createdId || selectedId);
  };

  const updateNamespace = async (confirmationToken?: string, intentId?: string) => {
    if (!selected) return;
    const description = sanitizeNamespaceDescription(editNsDescription);
    if (description === null) {
      setNsFormError('Description must be 240 characters or fewer.');
      return;
    }
    const result = await mutate(
      { action: 'update_namespace', namespaceId: selected.id, description },
      confirmationToken,
      intentId,
    );
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'update_namespace', namespaceId: selected.id, description, intentId: result.intentId });
      return;
    }
    if (!result) return;
    setShowEditNs(false);
    setNotice('Namespace description saved.');
    await loadNamespaces(selected.id);
  };

  const saveEntry = async (confirmationToken?: string, intentId?: string) => {
    if (!selected) return;
    setEntryFormError('');
    const key = sanitizeKvKey(entryKey);
    const value = sanitizeKvValue(entryValue);
    const ttl = sanitizeTtlSeconds(entryTtl);
    if (!key) {
      setEntryFormError('Key is required, cannot contain line breaks, and must be 512 characters or fewer.');
      return;
    }
    if (value === null) {
      setEntryFormError(`Value must be ${formatBytes(MAX_VALUE_BYTES)} or smaller.`);
      return;
    }
    if (ttl === null) {
      setEntryFormError(`TTL must be a whole number of seconds up to ${MAX_TTL_SECONDS}, or left empty.`);
      return;
    }
    const result = await mutate(
      { action: 'put', namespaceId: selected.id, key, value, ttl },
      confirmationToken,
      intentId,
    );
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'put', namespaceId: selected.id, key, value, ttl, intentId: result.intentId });
      return;
    }
    if (!result) {
      setEntryFormError('The key was not saved.');
      return;
    }
    setShowEntryForm(false);
    setNotice(isEditing ? `Updated key ${key}.` : `Saved key ${key}.`);
    setSelectedKey(key);
    await loadNamespaces(selected.id);
    await loadEntries(selected.id);
  };

  const deleteKey = async (key: string, confirmationToken?: string, intentId?: string) => {
    if (!selected) return;
    if (!confirmationToken && !window.confirm(`Delete key ${key} from this namespace?`)) return;
    const result = await remove(selected.id, key, confirmationToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'delete_key', namespaceId: selected.id, key, intentId: result.intentId });
      return;
    }
    if (!result) return;
    setNotice(`Deleted key ${key}.`);
    setSelectedKey(null);
    await loadNamespaces(selected.id);
    await loadEntries(selected.id);
  };

  const deleteNamespace = async (confirmationToken?: string, intentId?: string) => {
    if (!selected) return;
    if (!confirmationToken && !window.confirm(`Delete namespace ${selected.name} and its keys from this account?`)) return;
    const result = await remove(selected.id, undefined, confirmationToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'delete_namespace', namespaceId: selected.id, intentId: result.intentId });
      return;
    }
    if (!result) return;
    setNotice(`Deleted namespace ${selected.name}.`);
    setSelectedId(null);
    await loadNamespaces(null);
  };

  const importBulk = async () => {
    if (!selected) return;
    setBulkError('');
    try {
      const parsed = JSON.parse(bulkJson.trim());
      if (typeof parsed !== 'object' || Array.isArray(parsed) || parsed === null) {
        setBulkError('Paste a JSON object of key-value pairs.');
        return;
      }
      const pairs = Object.entries(parsed);
      if (pairs.length === 0) {
        setBulkError('The JSON object has no keys.');
        return;
      }
      if (pairs.length > 100) {
        setBulkError('Import 100 keys or fewer at a time.');
        return;
      }
      setBusy(true);
      let saved = 0;
      for (const [rawKey, rawValue] of pairs) {
        const key = sanitizeKvKey(rawKey);
        const value = sanitizeKvValue(rawValue);
        if (!key || value === null) {
          setBulkError(`Skipped remaining keys after invalid entry ${rawKey}.`);
          break;
        }
        const res = await fetch('/api/cloud/kv', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'put', namespaceId: selected.id, key, value }),
        });
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          setBulkError(apiError(json, `Key ${key} was not saved.`));
          break;
        }
        saved += 1;
      }
      setBusy(false);
      if (saved > 0) {
        setNotice(`Saved ${saved} of ${pairs.length} keys.`);
        await loadNamespaces(selected.id);
        await loadEntries(selected.id);
      }
      if (saved === pairs.length) {
        setShowBulk(false);
        setBulkJson('');
      }
    } catch {
      setBulkError('JSON could not be parsed.');
    }
  };

  const confirmPending = async (token: string) => {
    if (!pending) return;
    const intentId = pending.intentId || gatewayResult?.intentId;
    if (pending.action === 'create_namespace') await createNamespace(pending.name, pending.description, token, intentId);
    if (pending.action === 'update_namespace') {
      setEditNsDescription(pending.description);
      await updateNamespace(token, intentId);
    }
    if (pending.action === 'put') {
      setEntryKey(pending.key);
      setEntryValue(pending.value);
      setEntryTtl(pending.ttl ? String(pending.ttl) : '');
      await saveEntry(token, intentId);
    }
    if (pending.action === 'delete_key') await deleteKey(pending.key, token, intentId);
    if (pending.action === 'delete_namespace') await deleteNamespace(token, intentId);
    setPending(null);
    setGatewayOpen(false);
  };

  const openCreateEntry = (existing?: KvEntry) => {
    setIsEditing(Boolean(existing));
    setEntryKey(existing?.key || '');
    setEntryValue(existing?.value || '');
    setEntryTtl(existing?.ttlSeconds ? String(existing.ttlSeconds) : '');
    setEntryFormError('');
    setShowEntryForm(true);
  };

  return (
    <div className="space-y-5">
      <ConsolePageHeader
        title="VaultKV"
        description={KV_HONESTY}
        breadcrumbs={[
          { href: '/portal/cloud', label: 'Cloud' },
          { label: 'VaultKV' },
        ]}
        actions={
          <>
            <ConsoleBtn onClick={() => void loadNamespaces(selectedId)} disabled={loading || busy}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </ConsoleBtn>
            <ConsoleBtn variant="primary" onClick={() => { setNsFormError(''); setShowCreateNs(true); }}>
              <Plus className="h-3.5 w-3.5" /> New namespace
            </ConsoleBtn>
          </>
        }
      />

      <ProductConnect product="kv" resource={namespaces.find((row) => row.id === selectedId)?.name} />

      <ConsoleStatStrip
        items={[
          { label: 'Namespaces', value: stats.totalNamespaces },
          { label: 'Keys', value: stats.totalKeys },
          { label: 'Stored', value: stats.totalSizeLabel, tone: 'signal' },
          { label: 'Store', value: 'Platform store' },
          { label: 'Live sync', value: live ? 'connected' : 'reconnecting', tone: live ? 'signal' : 'warn' },
        ]}
      />

      <div className="rounded-xl border border-hairline bg-ink-surface px-4 py-3">
        <p className="text-xs font-semibold text-text-primary-v4">{backendTitle}</p>
        <p className="text-[11px] text-text-secondary-v4 mt-1 leading-relaxed">
          {backendDetail || KV_HONESTY}
        </p>
        <p className="text-[11px] text-text-muted-v4 mt-1 leading-relaxed">{KV_HONESTY}</p>
      </div>

      {error ? <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">{error}</div> : null}
      {notice ? <div className="rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-xs text-green-300">{notice}</div> : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 space-y-3">
          <ConsoleToolbar search={nsSearch} onSearchChange={setNsSearch} searchPlaceholder="Filter namespaces" />
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-8 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading namespaces
            </div>
          ) : filteredNamespaces.length === 0 ? (
            <ConsoleEmpty
              title={namespaces.length === 0 ? 'No namespaces yet' : 'No namespaces match this filter'}
              hint="Empty stays empty. Create a namespace after a KV plan is on the account."
              action={
                namespaces.length === 0 ? (
                  <ConsoleBtn variant="primary" onClick={() => setShowCreateNs(true)}>
                    New namespace
                  </ConsoleBtn>
                ) : null
              }
            />
          ) : (
            <div className="space-y-2">
              {filteredNamespaces.map((ns) => (
                <button
                  key={ns.id}
                  type="button"
                  onClick={() => setSelectedId(ns.id)}
                  className={`w-full text-left p-3 rounded-xl border ${
                    selectedId === ns.id ? 'border-signal bg-signal/5' : 'border-hairline bg-ink-surface'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold font-mono truncate text-text-primary-v4">{ns.name}</p>
                      <p className="text-[11px] text-text-muted-v4 mt-0.5 truncate">{ns.description || 'No description'}</p>
                    </div>
                    <p className="text-[11px] text-text-muted-v4 shrink-0">{ns.entryCount} keys</p>
                  </div>
                  <p className="text-[11px] text-text-muted-v4 mt-1">{ns.sizeLabel}</p>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 space-y-3">
          {!selected ? (
            <ConsoleEmpty title="Select a namespace" hint="Choose a namespace to search keys, copy values, and set optional TTL." />
          ) : (
            <>
              <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Database className="h-4 w-4 text-signal" />
                      <h2 className="text-sm font-semibold font-mono text-text-primary-v4">{selected.name}</h2>
                    </div>
                    <p className="text-[11px] text-text-muted-v4 mt-1">
                      {selected.entryCount} keys · {selected.sizeLabel}
                      {selected.createdAt ? ` · created ${selected.createdAt.slice(0, 10)}` : ''}
                    </p>
                    <p className="text-[11px] text-text-secondary-v4 mt-1">{selected.description || 'No description yet.'}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <ConsoleBtn onClick={() => void copyText('ns', selected.name)}>
                      <Copy className="h-3.5 w-3.5" /> {copied === 'ns' ? 'Copied name' : 'Copy name'}
                    </ConsoleBtn>
                    <ConsoleBtn
                      onClick={() => {
                        setEditNsDescription(selected.description || '');
                        setNsFormError('');
                        setShowEditNs(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </ConsoleBtn>
                    <ConsoleBtn variant="primary" onClick={() => openCreateEntry()}>
                      <Plus className="h-3.5 w-3.5" /> Add key
                    </ConsoleBtn>
                    <ConsoleBtn onClick={() => { setBulkError(''); setShowBulk(true); }}>
                      <Upload className="h-3.5 w-3.5" /> Import JSON
                    </ConsoleBtn>
                    <ConsoleBtn variant="danger" onClick={() => void deleteNamespace()} disabled={busy}>
                      <Trash2 className="h-3.5 w-3.5" /> Delete namespace
                    </ConsoleBtn>
                  </div>
                </div>
                <p className="text-[11px] text-text-muted-v4">
                  Read and write through <span className="font-mono">/api/cloud/kv</span> with this account session.
                  Help:{' '}
                  <a className="text-signal" href={`mailto:${CONTACT.email.support}`}>
                    {CONTACT.email.support}
                  </a>
                </p>
              </div>

              <ConsoleToolbar search={keySearch} onSearchChange={setKeySearch} searchPlaceholder="Search keys or values" />
              {truncated ? (
                <p className="text-[11px] text-amber-300">Showing the first 500 keys in this namespace. Narrow the search if a key is missing.</p>
              ) : null}

              {keysLoading ? (
                <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-8 justify-center">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading keys
                </div>
              ) : filteredEntries.length === 0 ? (
                <ConsoleEmpty
                  title={entries.length === 0 ? 'This namespace has no keys' : 'No keys match this search'}
                  hint="Empty stays empty. Add a key, or import a JSON object of pairs. Expired keys are removed from this list."
                  action={
                    entries.length === 0 ? (
                      <ConsoleBtn variant="primary" onClick={() => openCreateEntry()}>
                        Add key
                      </ConsoleBtn>
                    ) : null
                  }
                />
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
                  <div className="xl:col-span-7 overflow-x-auto rounded-xl border border-hairline">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-hairline bg-ink-surface-2 text-text-muted-v4">
                          <th className="py-2 px-3">Key</th>
                          <th className="py-2 px-3">Value</th>
                          <th className="py-2 px-3">TTL</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-hairline">
                        {filteredEntries.map((entry) => (
                          <tr
                            key={entry.key}
                            className={`cursor-pointer ${selectedKey === entry.key ? 'bg-signal/5' : 'hover:bg-ink-surface-2/60'}`}
                            onClick={() => setSelectedKey(entry.key)}
                          >
                            <td className="py-2 px-3 font-mono text-text-primary-v4">{entry.key}</td>
                            <td className="py-2 px-3 font-mono text-text-secondary-v4 max-w-[14rem] truncate">{entry.preview}</td>
                            <td className="py-2 px-3 text-text-muted-v4">{formatTtlLabel(entry.ttlSeconds, entry.expiresAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="xl:col-span-5 rounded-xl border border-hairline bg-ink-surface p-4 space-y-3">
                    {selectedEntry ? (
                      <>
                        <div className="flex items-center gap-2">
                          <Key className="h-4 w-4 text-signal" />
                          <p className="text-sm font-semibold font-mono text-text-primary-v4 break-all">{selectedEntry.key}</p>
                        </div>
                        <p className="text-[11px] text-text-muted-v4">
                          {formatBytes(selectedEntry.sizeBytes)} · {formatTtlLabel(selectedEntry.ttlSeconds, selectedEntry.expiresAt)}
                          {selectedEntry.expiresAt ? ` · expires ${selectedEntry.expiresAt.replace('T', ' ').slice(0, 19)} UTC` : ''}
                        </p>
                        <pre className="max-h-56 overflow-auto rounded-lg border border-hairline bg-ink p-3 text-[11px] font-mono text-text-secondary-v4 whitespace-pre-wrap break-all">
                          {selectedEntry.value || '(empty value)'}
                        </pre>
                        <div className="flex flex-wrap gap-2">
                          <ConsoleBtn onClick={() => void copyText('key', selectedEntry.key)}>
                            <Copy className="h-3.5 w-3.5" /> {copied === 'key' ? 'Copied key' : 'Copy key'}
                          </ConsoleBtn>
                          <ConsoleBtn onClick={() => void copyText('value', selectedEntry.value)}>
                            <Copy className="h-3.5 w-3.5" /> {copied === 'value' ? 'Copied value' : 'Copy value'}
                          </ConsoleBtn>
                          <ConsoleBtn onClick={() => openCreateEntry(selectedEntry)}>
                            <Pencil className="h-3.5 w-3.5" /> Edit
                          </ConsoleBtn>
                          <ConsoleBtn variant="danger" onClick={() => void deleteKey(selectedEntry.key)} disabled={busy}>
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </ConsoleBtn>
                        </div>
                      </>
                    ) : (
                      <ConsoleEmpty title="Select a key" hint="Choose a row to preview the stored value and copy it." />
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {showCreateNs ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            className="w-full max-w-md rounded-2xl border border-hairline bg-ink-surface p-5 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void createNamespace(newNsName, newNsDescription);
            }}
          >
            <h3 className="text-sm font-semibold text-text-primary-v4">New namespace</h3>
            <label className="block text-xs text-text-secondary-v4">
              Name
              <input
                value={newNsName}
                onChange={(e) => setNewNsName(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs font-mono text-text-primary-v4"
                placeholder="app-config"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Description
              <input
                value={newNsDescription}
                onChange={(e) => setNewNsDescription(e.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="Optional note for this account"
              />
            </label>
            {nsFormError ? <p className="text-xs text-red-300">{nsFormError}</p> : null}
            <p className="text-[11px] text-text-muted-v4">The namespace is stored for this signed-in account only.</p>
            <div className="flex justify-end gap-2">
              <ConsoleBtn type="button" onClick={() => setShowCreateNs(false)}>Cancel</ConsoleBtn>
              <ConsoleBtn variant="primary" type="submit" disabled={busy}>Save namespace</ConsoleBtn>
            </div>
          </form>
        </div>
      ) : null}

      {showEditNs && selected ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            className="w-full max-w-md rounded-2xl border border-hairline bg-ink-surface p-5 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void updateNamespace();
            }}
          >
            <h3 className="text-sm font-semibold text-text-primary-v4">Edit namespace</h3>
            <p className="text-xs font-mono text-text-primary-v4">{selected.name}</p>
            <label className="block text-xs text-text-secondary-v4">
              Description
              <input
                value={editNsDescription}
                onChange={(e) => setEditNsDescription(e.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
              />
            </label>
            {nsFormError ? <p className="text-xs text-red-300">{nsFormError}</p> : null}
            <div className="flex justify-end gap-2">
              <ConsoleBtn type="button" onClick={() => setShowEditNs(false)}>Cancel</ConsoleBtn>
              <ConsoleBtn variant="primary" type="submit" disabled={busy}>Save</ConsoleBtn>
            </div>
          </form>
        </div>
      ) : null}

      {showEntryForm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            className="w-full max-w-lg rounded-2xl border border-hairline bg-ink-surface p-5 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void saveEntry();
            }}
          >
            <h3 className="text-sm font-semibold text-text-primary-v4">{isEditing ? 'Edit key' : 'Add key'}</h3>
            <label className="block text-xs text-text-secondary-v4">
              Key
              <input
                value={entryKey}
                onChange={(e) => setEntryKey(e.target.value)}
                disabled={isEditing}
                required
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs font-mono text-text-primary-v4 disabled:opacity-60"
                placeholder="user:4821:prefs"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Value
              <textarea
                rows={6}
                value={entryValue}
                onChange={(e) => setEntryValue(e.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs font-mono text-text-primary-v4"
                placeholder='{"theme":"dark"}'
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              TTL seconds (optional)
              <input
                type="number"
                min={1}
                max={MAX_TTL_SECONDS}
                value={entryTtl}
                onChange={(e) => setEntryTtl(e.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs font-mono text-text-primary-v4"
                placeholder="Leave empty for no expiry"
              />
            </label>
            {entryFormError ? <p className="text-xs text-red-300">{entryFormError}</p> : null}
            <div className="flex justify-end gap-2">
              <ConsoleBtn type="button" onClick={() => setShowEntryForm(false)}>Cancel</ConsoleBtn>
              <ConsoleBtn variant="primary" type="submit" disabled={busy}>Save key</ConsoleBtn>
            </div>
          </form>
        </div>
      ) : null}

      {showBulk && selected ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            className="w-full max-w-lg rounded-2xl border border-hairline bg-ink-surface p-5 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void importBulk();
            }}
          >
            <h3 className="text-sm font-semibold text-text-primary-v4">Import JSON into {selected.name}</h3>
            <textarea
              rows={8}
              value={bulkJson}
              onChange={(e) => setBulkJson(e.target.value)}
              required
              className="w-full rounded-lg border border-hairline bg-ink p-3 text-xs font-mono text-text-primary-v4"
              placeholder={'{\n  "feature:checkout": "on"\n}'}
            />
            {bulkError ? <p className="text-xs text-red-300">{bulkError}</p> : null}
            <div className="flex justify-end gap-2">
              <ConsoleBtn type="button" onClick={() => setShowBulk(false)}>Cancel</ConsoleBtn>
              <ConsoleBtn variant="primary" type="submit" disabled={busy}>Import keys</ConsoleBtn>
            </div>
          </form>
        </div>
      ) : null}

      <ActionConfirmationModal
        isOpen={gatewayOpen}
        onClose={() => setGatewayOpen(false)}
        result={gatewayResult}
        onConfirmTier1={confirmPending}
        onVerifyTier2={confirmPending}
      />
    </div>
  );
}
