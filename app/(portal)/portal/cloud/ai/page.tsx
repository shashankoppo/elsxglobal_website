'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Key, Loader2, Play, RefreshCw, Trash2 } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import { ActionExecutionResult } from '@/lib/action-gateway/types';
import { CONTACT } from '@/lib/contact';
import { sanitizeKeyName } from '@/lib/ai/gatewayDesk';
import { ProductConnect } from '@/components/console/ProductConnect';
import { useDeskSync } from '@/hooks/use-desk-sync';

type TabId = 'overview' | 'keys' | 'spend' | 'playground' | 'status';

type Runtime = {
  configured: boolean;
  reachable: boolean;
  authenticated: boolean;
  operational: boolean;
  status: string;
  title: string;
  detail: string;
  latencyMs: number | null;
  modelCount: number;
};

type Playground = {
  available: boolean;
  title: string;
  detail: string;
};

type AiKey = {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  active: boolean;
};

type SpendWindow = {
  tokens: number | null;
  spendPaise: number | null;
  spendInr: number | null;
  recordCount: number | null;
  available: boolean;
  detail: string;
};

type SpendRecord = {
  quantity: number;
  unit_price_paise: number;
  amount_paise: number;
  created_at: string | null;
};

type FulfillmentHint = {
  serviceId: string;
  planId: string | null;
  status: string | null;
  hint: string;
};

type Desk = {
  runtime: Runtime;
  playground: Playground;
  models: string[];
  keys: AiKey[];
  keysError: string | null;
  fulfillmentHints: FulfillmentHint[];
  spend: {
    last24h: SpendWindow;
    monthToDate: SpendWindow;
    recent: SpendRecord[];
  };
  sessionApi: string;
  publicChatPath: string;
  publicChatNote: string;
  honesty: string;
};

type PendingMutation =
  | { action: 'create_key'; name: string; intentId: string }
  | { action: 'revoke_key'; keyId: string; intentId: string }
  | { action: 'test_prompt'; prompt: string; model: string; intentId: string };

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

function formatWhen(value: string | null) {
  if (!value) return '—';
  return value.slice(0, 19).replace('T', ' ');
}

function formatTokens(value: number | null) {
  if (value == null) return '—';
  return value.toLocaleString();
}

function formatInr(value: number | null) {
  if (value == null) return '—';
  return `₹${value.toFixed(2)}`;
}

export default function AIGatewayPortalPage() {
  const [tab, setTab] = useState<TabId>('overview');
  const [desk, setDesk] = useState<Desk | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [keySearch, setKeySearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [formError, setFormError] = useState('');
  const [revealedSecret, setRevealedSecret] = useState('');
  const [prompt, setPrompt] = useState('Summarize what this AI gateway desk can do in one sentence.');
  const [selectedModel, setSelectedModel] = useState('');
  const [completion, setCompletion] = useState('');
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [gatewayResult, setGatewayResult] = useState<ActionExecutionResult | null>(null);
  const [pending, setPending] = useState<PendingMutation | null>(null);

  const loadDesk = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/ai-gateway');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDesk(null);
        setError(apiError(json, 'AI gateway desk could not be loaded.'));
        return;
      }
      const data = (json.data || json) as Desk;
      setDesk(data);
      const models = Array.isArray(data.models) ? data.models : [];
      setSelectedModel((prev) => (prev && models.includes(prev) ? prev : models[0] || ''));
    } catch {
      setDesk(null);
      setError('AI gateway desk could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useDeskSync({
    path: '/portal/cloud/ai',
    onRemoteChange: () => {
      void loadDesk();
    },
  });

  useEffect(() => {
    void loadDesk();
  }, [loadDesk]);

  const copyText = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  const mutate = async (
    payload: Record<string, unknown>,
    confirmationToken?: string,
    stepUpAuthToken?: string,
    intentId?: string,
  ) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/cloud/ai-gateway', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          options:
            confirmationToken || stepUpAuthToken || intentId
              ? { confirmationToken, stepUpAuthToken, intentId }
              : undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (res.status === 402) {
        setError(apiError(json, 'Purchase an AI gateway plan before creating keys or using the playground.'));
        return null;
      }
      const pendingGateway = gatewayPayload(json);
      if (pendingGateway) {
        setGatewayResult(pendingGateway);
        setGatewayOpen(true);
        setPending({
          ...(payload as PendingMutation),
          intentId: pendingGateway.intentId || intentId || '',
        } as PendingMutation);
        return null;
      }
      if (!res.ok) {
        setError(apiError(json, 'The AI gateway request failed.'));
        return null;
      }
      return (json.data || json) as Record<string, unknown>;
    } catch {
      setError('The AI gateway request failed.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const createKey = async () => {
    const name = sanitizeKeyName(newKeyName);
    if (!name) {
      setFormError('Key name must be 1–64 letters, numbers, spaces, dots, underscores, or hyphens.');
      return;
    }
    setFormError('');
    const data = await mutate({ action: 'create_key', name });
    if (!data) return;
    const secret = typeof data.secret === 'string' ? data.secret : '';
    setRevealedSecret(secret);
    setShowCreate(false);
    setNewKeyName('');
    setNotice(secret ? 'Copy the secret now. It will not be shown again.' : 'Gateway key created.');
    await loadDesk();
  };

  const revokeKey = async (keyId: string) => {
    const data = await mutate({ action: 'revoke_key', keyId });
    if (!data) return;
    setNotice('Gateway key revoked.');
    await loadDesk();
  };

  const sendPrompt = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!desk?.playground.available) {
      setError(desk?.playground.detail || 'Playground unavailable.');
      return;
    }
    if (!prompt.trim()) return;
    setCompletion('');
    const data = await mutate({
      action: 'test_prompt',
      prompt: prompt.trim(),
      model: selectedModel,
    });
    if (!data) return;
    setCompletion(typeof data.response === 'string' ? data.response : '');
    setNotice(
      data.fellBack
        ? `Answered by fallback model ${String(data.model || '')}`
        : `Answered by ${String(data.model || 'model')}`,
    );
    await loadDesk();
  };

  const confirmPending = async (token: string, tier: 'tier1' | 'tier2') => {
    if (!pending) return;
    const data = await mutate(
      pending,
      tier === 'tier1' ? token : undefined,
      tier === 'tier2' ? token : undefined,
      pending.intentId,
    );
    setGatewayOpen(false);
    setPending(null);
    if (!data) return;
    if (pending.action === 'create_key' && typeof data.secret === 'string') {
      setRevealedSecret(data.secret);
      setNotice('Copy the secret now. It will not be shown again.');
    }
    if (pending.action === 'test_prompt' && typeof data.response === 'string') {
      setCompletion(data.response);
    }
    await loadDesk();
  };

  const filteredKeys = useMemo(() => {
    const rows = desk?.keys || [];
    const q = keySearch.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => [row.name, row.prefix, row.id].some((value) => value.toLowerCase().includes(q)));
  }, [desk?.keys, keySearch]);

  const runtimeTone = desk?.runtime.operational ? 'good' : desk?.runtime.configured ? 'warn' : 'bad';

  return (
    <div className="v4-page space-y-4">
      <ConsolePageHeader
        title="AI gateway"
        description="Account keys, usage records, and a live gateway probe. Completions run after the gateway probe succeeds. LiteLLM is optional and is not in the default stack."
        breadcrumbs={[
          { href: '/portal/cloud', label: 'Cloud' },
          { label: 'AI gateway' },
        ]}
        actions={
          <ConsoleBtn onClick={() => void loadDesk()} disabled={loading || busy}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </ConsoleBtn>
        }
      />

      <ProductConnect product="ai" />

      <ConsoleStatStrip
        items={[
          { label: 'Runtime', value: desk?.runtime.status || (loading ? '…' : 'unknown'), tone: runtimeTone },
          { label: 'Models listed', value: desk?.models.length ?? (loading ? '…' : 0) },
          { label: 'Active keys', value: desk?.keys.length ?? (loading ? '…' : 0) },
          { label: 'Tokens 24h', value: formatTokens(desk?.spend.last24h.tokens ?? (loading ? null : 0)) },
        ]}
      />

      <ConsoleTabs
        items={[
          { label: 'Overview', active: tab === 'overview', onClick: () => setTab('overview') },
          { label: 'Keys', active: tab === 'keys', onClick: () => setTab('keys') },
          { label: 'Spend', active: tab === 'spend', onClick: () => setTab('spend') },
          { label: 'Playground', active: tab === 'playground', onClick: () => setTab('playground') },
          { label: 'Status', active: tab === 'status', onClick: () => setTab('status') },
        ]}
      />

      {loading ? (
        <p className="text-xs text-text-muted-v4 inline-flex items-center gap-2">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading AI gateway desk…
        </p>
      ) : null}
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      {notice ? <p className="text-sm text-emerald-400">{notice}</p> : null}

      {!loading && !desk && error ? (
        <ConsoleEmpty
          title="Desk unavailable"
          hint={`Sign in and retry. ${CONTACT.email.support}`}
          action={<ConsoleBtn onClick={() => void loadDesk()}>Retry</ConsoleBtn>}
        />
      ) : null}

      {desk && tab === 'overview' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-hairline p-4 space-y-2">
            <p className="text-sm font-medium">{desk.runtime.title}</p>
            <p className="text-xs text-text-secondary-v4">{desk.runtime.detail}</p>
            <p className="text-xs text-text-muted-v4">{desk.honesty}</p>
          </div>
          <div className="rounded-2xl border border-hairline p-4 space-y-2">
            <p className="text-sm font-medium">How to call it</p>
            <p className="text-xs text-text-secondary-v4">{desk.publicChatNote}</p>
            <div className="flex items-center gap-2 font-mono text-xs bg-ink-surface-2 border border-hairline rounded-xl px-3 py-2">
              <code className="truncate">{desk.publicChatPath}</code>
              <button type="button" onClick={() => void copyText('chat', desk.publicChatPath)} className="text-muted-foreground">
                <Copy className="h-3.5 w-3.5" />
              </button>
              {copied === 'chat' ? <span className="text-[11px]">Copied</span> : null}
            </div>
            <p className="text-xs text-text-muted-v4">
              Session playground: <code>{desk.sessionApi}</code>. Support: {CONTACT.email.support}
            </p>
          </div>
        </div>
      ) : null}

      {desk && tab === 'keys' ? (
        <div className="space-y-4">
          <ConsoleToolbar search={keySearch} onSearchChange={setKeySearch} searchPlaceholder="Filter keys…">
            <ConsoleBtn variant="primary" onClick={() => setShowCreate(true)} disabled={busy}>
              <Key className="h-3.5 w-3.5" /> Create key
            </ConsoleBtn>
          </ConsoleToolbar>

          {revealedSecret ? (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-2">
              <p className="text-sm font-medium">Secret shown once</p>
              <p className="text-xs text-text-secondary-v4">
                Copy this value now. The desk stores a hash and will not list the secret again.
              </p>
              <div className="flex items-center gap-2 font-mono text-xs bg-ink-surface-2 border border-hairline rounded-xl px-3 py-2">
                <code className="truncate">{revealedSecret}</code>
                <button type="button" onClick={() => void copyText('secret', revealedSecret)}>
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
              <ConsoleBtn onClick={() => setRevealedSecret('')}>Hide secret</ConsoleBtn>
            </div>
          ) : null}

          {desk.keysError ? <p className="text-sm text-red-400">{desk.keysError}</p> : null}

          {filteredKeys.length === 0 ? (
            <ConsoleEmpty
              title="No gateway keys"
              hint="Create a key to authenticate the public chat path. Secrets are shown once and never listed."
            />
          ) : (
            <div className="space-y-2">
              {filteredKeys.map((row) => (
                <div key={row.id} className="rounded-xl border border-hairline p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">{row.name}</p>
                    <p className="text-xs font-mono text-text-muted-v4">{row.prefix}</p>
                    <p className="text-[11px] text-text-muted-v4">
                      Created {formatWhen(row.createdAt)} · Last used {formatWhen(row.lastUsedAt)}
                    </p>
                  </div>
                  <ConsoleBtn variant="danger" onClick={() => void revokeKey(row.id)} disabled={busy}>
                    <Trash2 className="h-3.5 w-3.5" /> Revoke
                  </ConsoleBtn>
                </div>
              ))}
            </div>
          )}

          {(desk.fulfillmentHints || []).length > 0 ? (
            <div className="rounded-2xl border border-hairline p-4 space-y-2">
              <p className="text-sm font-medium">Fulfillment key hints</p>
              <p className="text-xs text-text-muted-v4">
                These hints were stored when an AI plan was fulfilled. Full virtual keys are not kept on this desk.
              </p>
              {desk.fulfillmentHints.map((row) => (
                <p key={row.serviceId} className="text-xs font-mono">
                  {row.planId || 'AI plan'} · {row.hint} · {row.status || 'recorded'}
                </p>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {desk && tab === 'spend' ? (
        <div className="space-y-4">
          <ConsoleStatStrip
            items={[
              { label: 'Tokens 24h', value: formatTokens(desk.spend.last24h.tokens) },
              { label: 'Spend 24h', value: formatInr(desk.spend.last24h.spendInr) },
              { label: 'Tokens MTD', value: formatTokens(desk.spend.monthToDate.tokens) },
              { label: 'Spend MTD', value: formatInr(desk.spend.monthToDate.spendInr) },
            ]}
          />
          <p className="text-xs text-text-secondary-v4">{desk.spend.last24h.detail}</p>
          {(desk.spend.recent || []).length === 0 ? (
            <ConsoleEmpty title="No usage rows" hint={desk.spend.last24h.detail} />
          ) : (
            <div className="space-y-2">
              {desk.spend.recent.map((row, index) => (
                <div key={`${row.created_at}-${index}`} className="rounded-xl border border-hairline p-3 text-xs font-mono flex justify-between gap-3">
                  <span>{formatWhen(row.created_at)}</span>
                  <span>
                    {Number(row.quantity || 0).toLocaleString()} tokens · {formatInr(Number(row.amount_paise || 0) / 100)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {desk && tab === 'playground' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-hairline p-4 space-y-2">
            <p className="text-sm font-medium">{desk.playground.title}</p>
            <p className="text-xs text-text-secondary-v4">{desk.playground.detail}</p>
          </div>
          {!desk.playground.available ? (
            <ConsoleEmpty title="Playground unavailable" hint={desk.playground.detail} />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <form onSubmit={(e) => void sendPrompt(e)} className="rounded-2xl border border-hairline p-4 space-y-3">
                <label className="block text-xs">
                  Model
                  <select
                    value={selectedModel}
                    onChange={(e) => setSelectedModel(e.target.value)}
                    className="mt-1 w-full bg-ink border border-hairline rounded-lg px-2 py-2 text-xs font-mono"
                  >
                    {desk.models.map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </select>
                </label>
                <textarea
                  rows={6}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  className="w-full bg-ink border border-hairline rounded-xl p-3 text-xs font-mono resize-none"
                />
                <ConsoleBtn variant="primary" type="submit" disabled={busy}>
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                  Send
                </ConsoleBtn>
              </form>
              <div className="rounded-2xl border border-hairline p-4 min-h-[220px]">
                <p className="text-xs font-mono mb-2">Response</p>
                {completion ? (
                  <pre className="text-xs font-mono whitespace-pre-wrap break-words text-text-secondary-v4">{completion}</pre>
                ) : (
                  <p className="text-xs text-text-muted-v4">Run a prompt to see the model reply or an error.</p>
                )}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {desk && tab === 'status' ? (
        <div className="space-y-3">
          <div className="rounded-xl border border-hairline p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-medium text-sm">{desk.runtime.title}</h3>
              <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded border border-hairline">
                {desk.runtime.status}
              </span>
            </div>
            <p className="text-xs text-text-muted-v4">{desk.runtime.detail}</p>
            <p className="text-[11px] font-mono text-text-secondary-v4">
              Probe latency: {desk.runtime.latencyMs == null ? '—' : `${desk.runtime.latencyMs} ms`}
            </p>
            <p className="text-[11px] font-mono text-text-secondary-v4">
              {desk.models.length ? desk.models.slice(0, 20).join(', ') : 'No models listed'}
            </p>
          </div>
        </div>
      ) : null}

      {showCreate ? (
        <div className="fixed inset-0 z-40 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-hairline bg-ink p-5 space-y-3">
            <p className="text-sm font-medium">Create gateway key</p>
            <label className="block text-xs">
              Name
              <input
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs"
              />
            </label>
            {formError ? <p className="text-[11px] text-red-300">{formError}</p> : null}
            <div className="flex justify-end gap-2">
              <ConsoleBtn onClick={() => setShowCreate(false)}>Cancel</ConsoleBtn>
              <ConsoleBtn variant="primary" onClick={() => void createKey()} disabled={busy}>
                Create
              </ConsoleBtn>
            </div>
          </div>
        </div>
      ) : null}

      <ActionConfirmationModal
        isOpen={gatewayOpen}
        result={gatewayResult}
        onClose={() => {
          setGatewayOpen(false);
          setPending(null);
        }}
        onConfirmTier1={(token) => confirmPending(token, 'tier1')}
        onVerifyTier2={(token) => confirmPending(token, 'tier2')}
      />
    </div>
  );
}
