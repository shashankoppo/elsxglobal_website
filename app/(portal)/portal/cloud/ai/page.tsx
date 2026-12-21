'use client';

import { useState, useEffect } from 'react';
import {
  Bot, Copy, Check, Play, AlertTriangle, CheckCircle2, Loader2, RefreshCw,
} from 'lucide-react';
import { PanelCard } from '@/components/ui/panel-card';
import Link from 'next/link';

type ProviderStatus = {
  id: string;
  name: string;
  status: string;
  availableModels: string[];
  note: string;
};

type GatewayStatus = {
  stats?: {
    providersLive?: boolean;
    modelCount?: number;
    tokens24h?: number | null;
    spend24h?: number | null;
    spend24hPaise?: number | null;
    note?: string;
  };
  providers?: ProviderStatus[];
  models?: string[];
  sessionApi?: string;
  publicOpenAiBaseNote?: string;
};

export default function AIGatewayPortalPage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'playground' | 'status'>('overview');
  const [status, setStatus] = useState<GatewayStatus | null>(null);
  const [statusError, setStatusError] = useState('');
  const [testPrompt, setTestPrompt] = useState(
    'Summarize what VaultAI Gateway is in one sentence.'
  );
  const [selectedModel, setSelectedModel] = useState('');
  const [testResult, setTestResult] = useState<Record<string, unknown> | null>(null);
  const [testing, setTesting] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [copied, setCopied] = useState(false);

  async function loadStatus() {
    setStatusError('');
    try {
      const res = await fetch('/api/cloud/ai-gateway');
      const json = await res.json();
      if (!res.ok) {
        setStatusError(
          typeof json.error === 'string' ? json.error : json.error?.message || 'Unable to load status'
        );
        return;
      }
      const data = (json.data || json) as GatewayStatus;
      setStatus(data);
      const models = data.models || data.providers?.[0]?.availableModels || [];
      if (models.length && !selectedModel) setSelectedModel(models[0]);
    } catch {
      setStatusError('Unable to load AI gateway status');
    }
  }

  useEffect(() => {
    void loadStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleCopy = (text: string) => {
    void navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleTest = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!testPrompt.trim()) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/cloud/ai-gateway', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'test_prompt',
          prompt: testPrompt,
          model: selectedModel || 'gpt-4o',
        }),
      });
      const data = await res.json();
      setTestResult(data);
      if (res.status === 402) {
        showToast('error', 'Buy an AI gateway plan before using the playground.');
        return;
      }
      if (res.status === 202) {
        showToast('error', 'Action gateway asked for confirmation — unexpected for chat.');
        return;
      }
      if (!res.ok) {
        const message =
          typeof data.error === 'string' ? data.error : data.error?.message || 'Request failed';
        showToast('error', message);
        return;
      }
      const payload = data.data || data;
      if (payload.response) {
        showToast(
          'success',
          payload.fellBack
            ? `Answered by fallback ${payload.model}`
            : `Answered by ${payload.model || 'model'}`
        );
      } else {
        showToast('error', 'No completion was returned.');
      }
    } catch {
      showToast('error', 'Gateway test failed');
    } finally {
      setTesting(false);
    }
  };

  const live = Boolean(status?.stats?.providersLive);
  const models = status?.models || status?.providers?.[0]?.availableModels || [];

  return (
    <div className="v4-page space-y-6">
      {toastMsg && (
        <div
          className={`fixed top-6 right-6 z-50 px-4 py-3 rounded-xl border text-xs font-semibold shadow-2xl flex items-center gap-2 ${
            toastMsg.type === 'success'
              ? 'bg-green-500/10 border-green-500/30 text-green-400'
              : 'bg-red-500/10 border-red-500/30 text-red-400'
          }`}
        >
          {toastMsg.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <AlertTriangle className="h-4 w-4" />
          )}
          {toastMsg.text}
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-hairline">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-signal font-mono">VaultHost Cloud</span>
            <span className="text-text-muted-v4 text-xs">/</span>
            <span className="text-xs text-text-primary-v4 font-medium">VaultAI Gateway</span>
          </div>
          <h1 className="text-2xl font-bold text-text-primary-v4 mt-1 flex items-center gap-2.5">
            <Bot className="h-6 w-6 text-signal" /> AI gateway
          </h1>
          <p className="text-xs text-text-secondary-v4 mt-0.5 max-w-2xl">
            Paid beta control plane in front of LiteLLM. Completions only when the proxy is configured.
            No fabricated cache hit rates or spend charts.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadStatus()}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-btn border border-hairline text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('playground')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-btn v4-btn-primary text-xs font-semibold"
          >
            <Play className="h-3.5 w-3.5" /> Open playground
          </button>
        </div>
      </div>

      <div className="flex gap-2 border-b border-hairline overflow-x-auto pb-1">
        {(['overview', 'playground', 'status'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-xs font-semibold border-b-2 capitalize ${
              activeTab === tab
                ? 'border-signal text-signal'
                : 'border-transparent text-text-muted-v4 hover:text-text-primary-v4'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <PanelCard className="p-4">
              <span className="text-xs text-text-muted-v4">Proxy</span>
              <p className="text-2xl font-bold font-mono mt-1">{live ? 'Up' : 'Down'}</p>
              <span className="text-[11px] text-text-muted-v4">From live LiteLLM /models</span>
            </PanelCard>
            <PanelCard className="p-4">
              <span className="text-xs text-text-muted-v4">Models listed</span>
              <p className="text-2xl font-bold font-mono mt-1">{status?.stats?.modelCount ?? '—'}</p>
              <span className="text-[11px] text-text-muted-v4">Empty until proxy is up</span>
            </PanelCard>
            <PanelCard className="p-4">
              <span className="text-xs text-text-muted-v4">Tokens / spend (24h)</span>
              <p className="text-2xl font-bold font-mono mt-1">
                {status?.stats?.tokens24h != null
                  ? `${Number(status.stats.tokens24h).toLocaleString()}`
                  : '—'}
                {status?.stats?.spend24h != null ? (
                  <span className="text-sm font-sans text-text-muted-v4 ml-2">
                    ₹{Number(status.stats.spend24h).toFixed(2)}
                  </span>
                ) : null}
              </p>
              <span className="text-[11px] text-text-muted-v4">From usage_records ai_tokens</span>
            </PanelCard>
            <PanelCard className="p-4">
              <span className="text-xs text-text-muted-v4">Plan</span>
              <p className="text-lg font-bold mt-1">
                <Link href="/vaulthost/pricing?category=ai_services" className="text-signal underline text-sm">
                  AI gateway SKUs
                </Link>
              </p>
              <span className="text-[11px] text-text-muted-v4">Required before playground</span>
            </PanelCard>
          </div>

          <div className="p-4 rounded-2xl border border-hairline bg-ink-surface space-y-2 text-sm">
            <p className="font-medium">How to call it</p>
            <p className="text-xs text-text-secondary-v4">
              {status?.publicOpenAiBaseNote ||
                'Use the session playground below. A public OpenAI-compatible host is not mounted on this app yet.'}
            </p>
            <div className="flex items-center gap-2 font-mono text-xs bg-ink-surface-2 border border-hairline rounded-xl px-3 py-2">
              <code className="text-signal truncate">{status?.sessionApi || '/api/cloud/ai-gateway'}</code>
              <button
                type="button"
                onClick={() => handleCopy(status?.sessionApi || '/api/cloud/ai-gateway')}
                className="text-muted-foreground"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
            <p className="text-xs">
              Guide:{' '}
              <Link href="/vaulthost/kb" className="text-signal underline">
                Knowledge base
              </Link>
              {' · '}
              <Link href="/portal/profile" className="text-signal underline">
                Profile API keys
              </Link>{' '}
              (platform API keys; LiteLLM virtual keys provisioned on AI plan fulfillment when proxy is configured)
            </p>
          </div>
          {statusError && <p className="text-sm text-red-400">{statusError}</p>}
        </div>
      )}

      {activeTab === 'playground' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleTest} className="v4-panel p-5 rounded-2xl border border-hairline space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Play className="w-4 h-4 text-signal" /> Playground
              </h3>
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="bg-ink border border-hairline rounded-lg px-2 py-1 text-xs font-mono max-w-[14rem]"
              >
                {models.length === 0 && <option value="">No models (proxy down)</option>}
                {models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={6}
              value={testPrompt}
              onChange={(e) => setTestPrompt(e.target.value)}
              className="w-full bg-ink border border-hairline rounded-xl p-3 text-xs font-mono resize-none"
            />
            <p className="text-[11px] text-text-muted-v4">
              Requires a paid AI gateway plan. Failed routes do not invent answers. Successful chats meter{' '}
              <code>ai_tokens</code>.
            </p>
            <button
              type="submit"
              disabled={testing}
              className="px-5 py-2 rounded-btn v4-btn-primary text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-2"
            >
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              Send
            </button>
          </form>

          <div className="v4-panel p-5 rounded-2xl border border-hairline min-h-[280px]">
            <h3 className="text-xs font-bold font-mono mb-3">RESPONSE</h3>
            {!testResult && (
              <p className="text-xs text-text-muted-v4">Run a prompt to see the model reply or error.</p>
            )}
            {testResult && (
              <pre className="text-xs font-mono whitespace-pre-wrap break-words text-text-secondary-v4">
                {String(
                  (testResult.data as { response?: string } | undefined)?.response ||
                    (testResult as { response?: string }).response ||
                    JSON.stringify(testResult, null, 2)
                )}
              </pre>
            )}
          </div>
        </div>
      )}

      {activeTab === 'status' && (
        <div className="space-y-3">
          {(status?.providers || []).map((p) => (
            <div key={p.id} className="rounded-xl border border-hairline p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-medium text-sm">{p.name}</h3>
                <span
                  className={`text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded border ${
                    p.status === 'operational'
                      ? 'border-emerald-500/30 text-emerald-500'
                      : 'border-amber-500/30 text-amber-600'
                  }`}
                >
                  {p.status}
                </span>
              </div>
              <p className="text-xs text-text-muted-v4">{p.note}</p>
              <p className="text-[11px] font-mono text-text-secondary-v4">
                {p.availableModels.length
                  ? p.availableModels.slice(0, 12).join(', ') +
                    (p.availableModels.length > 12 ? '…' : '')
                  : 'No models listed'}
              </p>
            </div>
          ))}
          {!status?.providers?.length && (
            <p className="text-sm text-muted-foreground">{statusError || 'No status yet.'}</p>
          )}
        </div>
      )}
    </div>
  );
}
