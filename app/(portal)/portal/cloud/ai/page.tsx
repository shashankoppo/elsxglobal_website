'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Key, Loader2, Play, RefreshCw, Trash2 } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { ActionExecutionResult } from '@/lib/action-gateway/types';
import { CONTACT } from '@/lib/contact';
import { sanitizeKeyName } from '@/lib/ai/gatewayDesk';
import { ProductConnect } from '@/components/console/ProductConnect';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  asList,
  asRecord,
  dataOf,
  formatWhen,
  gatewayPending,
  getJson,
  matchesQuery,
  sendJson,
  text,
} from '@/lib/portal/desks/ai-storage-http';

const DESK_WORKFLOW_ID = 'ai-gateway';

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

type Playground = { available: boolean; title: string; detail: string };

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

type FulfillmentHint = { serviceId: string; planId: string | null; status: string | null; hint: string };

type Desk = {
  runtime: Runtime;
  playground: Playground;
  models: string[];
  keys: AiKey[];
  keysError: string | null;
  fulfillmentHints: FulfillmentHint[];
  spend: { last24h: SpendWindow; monthToDate: SpendWindow; recent: SpendRecord[] };
  sessionApi: string;
  publicChatPath: string;
  publicChatNote: string;
  honesty: string;
};

type PendingMutation =
  | { action: 'create_key'; name: string; intentId: string }
  | { action: 'revoke_key'; keyId: string; intentId: string }
  | { action: 'test_prompt'; prompt: string; model: string; intentId: string };

const EMPTY_SPEND: SpendWindow = {
  tokens: null,
  spendPaise: null,
  spendInr: null,
  recordCount: null,
  available: false,
  detail: 'Usage is unavailable until a completion writes a meter row.',
};

function parseDesk(json: unknown): Desk {
  const data = dataOf(json);
  const runtime = asRecord(data.runtime);
  const playground = asRecord(data.playground);
  const spend = asRecord(data.spend);
  const keys = asList(data.keys).map((row) => ({
    id: text(row.id),
    name: text(row.name),
    prefix: text(row.prefix, text(row.key_prefix)),
    createdAt: text(row.createdAt, text(row.created_at)),
    lastUsedAt: text(row.lastUsedAt, text(row.last_used_at)) || null,
    active: row.active !== false && row.is_active !== false,
  }));
  const parseWindow = (value: unknown): SpendWindow => {
    const row = asRecord(value);
    return {
      tokens: typeof row.tokens === 'number' ? row.tokens : null,
      spendPaise: typeof row.spendPaise === 'number' ? row.spendPaise : null,
      spendInr: typeof row.spendInr === 'number' ? row.spendInr : null,
      recordCount: typeof row.recordCount === 'number' ? row.recordCount : null,
      available: Boolean(row.available),
      detail: text(row.detail, EMPTY_SPEND.detail),
    };
  };
  return {
    runtime: {
      configured: Boolean(runtime.configured),
      reachable: Boolean(runtime.reachable),
      authenticated: Boolean(runtime.authenticated),
      operational: Boolean(runtime.operational),
      status: text(runtime.status, 'unknown'),
      title: text(runtime.title, 'Gateway probe'),
      detail: text(runtime.detail, 'Completions run after the gateway probe succeeds.'),
      latencyMs: typeof runtime.latencyMs === 'number' ? runtime.latencyMs : null,
      modelCount: typeof runtime.modelCount === 'number' ? runtime.modelCount : 0,
    },
    playground: {
      available: Boolean(playground.available),
      title: text(playground.title, 'Playground'),
      detail: text(playground.detail, 'Playground stays closed until the gateway probe succeeds.'),
    },
    models: Array.isArray(data.models) ? data.models.map((item) => String(item)).filter(Boolean) : [],
    keys,
    keysError: text(data.keysError) || null,
    fulfillmentHints: asList(data.fulfillmentHints).map((row) => ({
      serviceId: text(row.serviceId),
      planId: text(row.planId) || null,
      status: text(row.status) || null,
      hint: text(row.hint),
    })),
    spend: {
      last24h: parseWindow(spend.last24h),
      monthToDate: parseWindow(spend.monthToDate),
      recent: asList(spend.recent).map((row) => ({
        quantity: Number(row.quantity || 0),
        unit_price_paise: Number(row.unit_price_paise || 0),
        amount_paise: Number(row.amount_paise || 0),
        created_at: text(row.created_at) || null,
      })),
    },
    sessionApi: text(data.sessionApi, '/api/cloud/ai-gateway'),
    publicChatPath: text(data.publicChatPath, '/api/v1/ai/chat/completions'),
    publicChatNote: text(data.publicChatNote),
    honesty: text(data.honesty, 'Completions run after the gateway probe succeeds.'),
  };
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
    const result = await getJson('/api/cloud/ai-gateway', 'AI gateway desk could not be loaded.');
    if (!result.ok) {
      setDesk(null);
      setError(result.error || 'AI gateway desk could not be loaded.');
      setLoading(false);
      return;
    }
    const next = parseDesk(result.json);
    setDesk(next);
    setSelectedModel((prev) => (prev && next.models.includes(prev) ? prev : next.models[0] || ''));
    setLoading(false);
  }, []);

  useDeskSync({ path: '/portal/cloud/ai', onRemoteChange: () => void loadDesk() });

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
    const result = await sendJson(
      '/api/cloud/ai-gateway',
      'POST',
      {
        ...payload,
        options: confirmationToken || stepUpAuthToken || intentId ? { confirmationToken, stepUpAuthToken, intentId } : undefined,
      },
      'The AI gateway request failed.',
    );
    setBusy(false);
    const pendingGateway = gatewayPending(result.json);
    if (pendingGateway) {
      setGatewayResult(dataOf(result.json) as unknown as ActionExecutionResult);
      setGatewayOpen(true);
      setPending({ ...(payload as PendingMutation), intentId: pendingGateway.intentId || intentId || '' });
      return null;
    }
    if (result.status === 402) {
      setError(result.error || 'Purchase an AI gateway plan before creating keys or using the playground.');
      return null;
    }
    if (!result.ok) {
      setError(result.error || 'The AI gateway request failed.');
      return null;
    }
    return dataOf(result.json);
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
    const secret = text(data.secret);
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
    if (!desk?.playground.available || !desk.runtime.operational) {
      setError(desk?.playground.detail || 'Completions stay unavailable until the gateway probe succeeds.');
      setCompletion('');
      return;
    }
    if (!prompt.trim()) return;
    setCompletion('');
    const data = await mutate({ action: 'test_prompt', prompt: prompt.trim(), model: selectedModel });
    if (!data) return;
    setCompletion(text(data.response));
    setNotice(data.fellBack ? `Answered by fallback model ${text(data.model)}` : `Answered by ${text(data.model, 'model')}`);
    await loadDesk();
  };

  const confirmPending = async (token: string, tier: 'tier1' | 'tier2') => {
    if (!pending) return;
    const data = await mutate(pending, tier === 'tier1' ? token : undefined, tier === 'tier2' ? token : undefined, pending.intentId);
    setGatewayOpen(false);
    setPending(null);
    if (!data) return;
    if (pending.action === 'create_key' && text(data.secret)) {
      setRevealedSecret(text(data.secret));
      setNotice('Copy the secret now. It will not be shown again.');
    }
    if (pending.action === 'test_prompt' && text(data.response)) setCompletion(text(data.response));
    await loadDesk();
  };

  const filteredKeys = useMemo(() => {
    const rows = desk?.keys || [];
    return rows.filter((row) => matchesQuery(`${row.name} ${row.prefix} ${row.id}`, keySearch));
  }, [desk?.keys, keySearch]);

  const connected = Boolean(desk?.runtime.operational);

  return (
    <div className="v4-page space-y-4">
      <ConsolePageHeader
        title="AI gateway"
        description="Account keys, usage records, and a live gateway probe. Completions run after the gateway probe succeeds."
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

      <ProviderStatusBanner
        connected={connected}
        provider="AI gateway"
        detail={desk?.runtime.detail || 'Completions stay closed until a live probe of the configured gateway succeeds.'}
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Runtime" value={desk?.runtime.status || (loading ? null : 'unavailable')} />
        <HonestMeter label="Models listed" value={desk ? desk.models.length : null} />
        <HonestMeter label="Active keys" value={desk ? desk.keys.length : null} />
        <HonestMeter
          label="Tokens 24h"
          value={desk?.spend.last24h.available ? desk.spend.last24h.tokens : null}
        />
      </div>

      <ProductConnect product="ai" />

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
        <ConsoleEmpty title="Desk unavailable" hint={`Sign in and retry. ${CONTACT.email.support}`} action={<ConsoleBtn onClick={() => void loadDesk()}>Retry</ConsoleBtn>} />
      ) : null}

      {desk && tab === 'overview' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-hairline p-4 space-y-2">
            <p className="text-sm font-medium">Setup</p>
            <ol className="list-decimal space-y-1 pl-4 text-xs text-text-secondary-v4">
              <li>Purchase an AI gateway plan if create or playground returns a payment gate.</li>
              <li>Create a gateway key. The secret is shown once and stored as a hash.</li>
              <li>Wait for the live probe to list models. Completions stay closed until that probe succeeds.</li>
              <li>Call {desk.publicChatPath} with the key, or use the session playground on this desk.</li>
            </ol>
            <p className="text-xs text-text-muted-v4">{desk.honesty}</p>
          </div>
          <div className="rounded-2xl border border-hairline p-4 space-y-2">
            <p className="text-sm font-medium">{desk.runtime.title}</p>
            <p className="text-xs text-text-secondary-v4">{desk.runtime.detail}</p>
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
              <p className="text-xs text-text-secondary-v4">Copy this value now. The desk stores a hash and will not list the secret again.</p>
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
              action={<ConsoleBtn variant="primary" onClick={() => setShowCreate(true)}>Create key</ConsoleBtn>}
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
              <p className="text-xs text-text-muted-v4">These hints were stored when an AI plan was fulfilled. Full virtual keys are not kept on this desk.</p>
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
              { label: 'Tokens 24h', value: desk.spend.last24h.tokens == null ? 'Unavailable' : desk.spend.last24h.tokens.toLocaleString() },
              { label: 'Spend 24h', value: desk.spend.last24h.spendInr == null ? 'Unavailable' : `₹${desk.spend.last24h.spendInr.toFixed(2)}` },
              { label: 'Tokens MTD', value: desk.spend.monthToDate.tokens == null ? 'Unavailable' : desk.spend.monthToDate.tokens.toLocaleString() },
              { label: 'Spend MTD', value: desk.spend.monthToDate.spendInr == null ? 'Unavailable' : `₹${desk.spend.monthToDate.spendInr.toFixed(2)}` },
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
                    {Number(row.quantity || 0).toLocaleString()} tokens · ₹{(Number(row.amount_paise || 0) / 100).toFixed(2)}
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
          {!desk.playground.available || !desk.runtime.operational ? (
            <ConsoleEmpty title="Playground unavailable" hint={desk.playground.detail || 'Completions run after the gateway probe succeeds.'} />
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
              <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded border border-hairline">{desk.runtime.status}</span>
            </div>
            <p className="text-xs text-text-muted-v4">{desk.runtime.detail}</p>
            <p className="text-[11px] font-mono text-text-secondary-v4">
              Probe latency: {desk.runtime.latencyMs == null ? 'Unavailable' : `${desk.runtime.latencyMs} ms`}
            </p>
            <p className="text-[11px] font-mono text-text-secondary-v4">{desk.models.length ? desk.models.slice(0, 20).join(', ') : 'No models listed'}</p>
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
