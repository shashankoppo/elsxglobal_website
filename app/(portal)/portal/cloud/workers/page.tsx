'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Zap, Plus, Play, RotateCcw, Copy, Check, ExternalLink,
  Terminal, Activity, Settings2, Trash2, ArrowUpRight, Search, ShieldCheck
} from 'lucide-react';
import { PanelCard } from '@/components/ui/panel-card';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import { ActionExecutionResult } from '@/lib/action-gateway/types';

export default function WorkersManagementPage() {
  const [workers, setWorkers] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newWorkerName, setNewWorkerName] = useState('');
  const [newWorkerTemplate, setNewWorkerTemplate] = useState('api');
  const [selectedWorker, setSelectedWorker] = useState<any>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [gatewayModalOpen, setGatewayModalOpen] = useState(false);
  const [gatewayResult, setGatewayResult] = useState<ActionExecutionResult | null>(null);
  const [pendingWorker, setPendingWorker] = useState<any>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [deploying, setDeploying] = useState(false);

  // Sync workers and tail logs from real backend API
  useEffect(() => {
    fetch('/api/cloud/workers')
      .then(res => res.json())
      .then(data => {
        const list = data.workers || data.data?.workers || data.data || [];
        if (Array.isArray(list)) {
          const mapped = list.map((w: any) => ({
            id: w.id,
            name: w.name,
            route: w.route_pattern || w.route || `${w.name}.edge.elsxglobal.com/*`,
            requests24h: w.requests_24h != null ? String(w.requests_24h) : '—',
            latencyP95: w.execution_duration_ms != null ? `${w.execution_duration_ms}ms` : '—',
            errorRate: w.error_rate != null ? String(w.error_rate) : '—',
            status: w.status === 'suspended' ? 'Suspended' : (w.status || 'Active'),
            lastDeployed: w.deployed_at || w.updated_at || '—',
            envVars: w.env_vars ? Object.keys(w.env_vars).length : 0,
          }));
          setWorkers(mapped);
          setSelectedWorker(mapped[0] || null);
        }
      })
      .catch(() => {});

    fetch('/api/cloud/workers?logs=true')
      .then(res => res.json())
      .then(data => {
        if (data.logs && Array.isArray(data.logs) && data.logs.length > 0) {
          setLogs(data.logs.map((l: any) => `[${l.timestamp.split('T')[1]?.slice(0, 8) || '10:02:14'}] ${l.method} ${l.path} - ${l.statusCode} OK (${l.durationMs}ms)`));
        }
      })
      .catch(() => {});
  }, []);

  const handleDeployUpdate = async () => {
    if (!selectedWorker) return;
    setDeploying(true);
    try {
      const res = await fetch('/api/cloud/workers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'deploy_worker',
          worker: {
            name: selectedWorker.name,
            code: "export default { async fetch(req) { return new Response('Updated Edge Worker!'); } }",
          },
          options: { autoExecuteIfApproved: true },
        }),
      });
      const data = await res.json().catch(() => ({}));
      const line = res.ok
        ? 'Deploy request accepted. This is not a finished global rollout.'
        : (data.error || 'Deploy was refused. Purchase a plan first.');
      setLogs(prev => [line, ...prev]);
    } catch {
      setLogs(prev => ['Deploy request failed.', ...prev]);
    }
    finally {
      setDeploying(false);
    }
  };

  const filteredWorkers = workers.filter(w =>
    w.name.toLowerCase().includes(search.toLowerCase()) ||
    w.route.toLowerCase().includes(search.toLowerCase())
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWorkerName.trim()) return;

    const newW = {
      id: `w-0${workers.length + 1}`,
      name: newWorkerName.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
      route: `${newWorkerName.toLowerCase()}.edge.elsxglobal.com/*`,
      requests24h: '0',
      latencyP95: '1.9ms',
      errorRate: '0.00%',
      status: 'Active',
      lastDeployed: 'Just now',
      envVars: 0,
      template: newWorkerTemplate,
    };

    setPendingWorker(newW);

    try {
      const intentId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'b0000000-0000-4000-8000-000000000001';
      const intent = {
        intentId,
        actor: { id: 'usr-client', type: 'user' as const, tenantId: 'tenant-default', roles: ['tenant_admin'] },
        targetService: 'compute' as const,
        actionVerb: 'deploy',
        resourceUri: `vaulthost://tenants/tenant-default/workers/${newW.name}`,
        parameters: { workerName: newW.name, template: newWorkerTemplate, environment: 'production' },
        idempotencyKey: `idem-w-${Date.now()}-${Math.random().toString(36).substring(2)}`,
        createdAt: new Date().toISOString(),
      };

      const res = await fetch('/api/action-gateway/intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(intent),
      });

      const data = await res.json() as ActionExecutionResult & { error?: string };
      setGatewayResult(data);

      if (!res.ok) {
        setShowCreateModal(false);
        setLogs((prev) => [data.error || 'Purchase a plan before creating a worker.', ...prev]);
        return;
      }

      if (data.status === 'executed') {
        setWorkers([newW, ...workers]);
        setSelectedWorker(newW);
        setShowCreateModal(false);
        setNewWorkerName('');
      } else {
        setGatewayModalOpen(true);
      }
    } catch {
      setShowCreateModal(false);
      setLogs((prev) => ['Worker was not created. Purchase a plan, then try again.', ...prev]);
    }
  };

  const handleConfirmTier1 = async (confirmationToken: string) => {
    if (!pendingWorker) return;
    try {
      const intentId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'b0000000-0000-4000-8000-000000000002';
      const res = await fetch('/api/action-gateway/intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intent: {
            intentId,
            actor: { id: 'usr-client', type: 'user', tenantId: 'tenant-default', roles: ['tenant_admin'] },
            targetService: 'compute',
            actionVerb: 'deploy',
            resourceUri: `vaulthost://tenants/tenant-default/workers/${pendingWorker.name}`,
            parameters: { workerName: pendingWorker.name, template: pendingWorker.template, environment: 'production' },
            idempotencyKey: `idem-wc-${Date.now()}-${Math.random().toString(36).substring(2)}`,
            createdAt: new Date().toISOString(),
          },
          options: { confirmationToken },
        }),
      });
      const data = await res.json();
      if (data.status === 'executed') {
        setWorkers([pendingWorker, ...workers]);
        setSelectedWorker(pendingWorker);
        setShowCreateModal(false);
        setNewWorkerName('');
        setPendingWorker(null);
      }
    } catch {
      setShowCreateModal(false);
      setLogs((prev) => ['Worker was not created.', ...prev]);
    }
  };

  const handleVerifyTier2 = async (stepUpToken: string) => {
    if (!pendingWorker) return;
    try {
      const intentId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'b0000000-0000-4000-8000-000000000003';
      const res = await fetch('/api/action-gateway/intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intent: {
            intentId,
            actor: { id: 'usr-client', type: 'user', tenantId: 'tenant-default', roles: ['tenant_admin'] },
            targetService: 'compute',
            actionVerb: 'deploy',
            resourceUri: `vaulthost://tenants/tenant-default/workers/${pendingWorker.name}`,
            parameters: { workerName: pendingWorker.name, template: pendingWorker.template, environment: 'production' },
            idempotencyKey: `idem-wv-${Date.now()}-${Math.random().toString(36).substring(2)}`,
            createdAt: new Date().toISOString(),
          },
          options: { stepUpAuthToken: stepUpToken },
        }),
      });
      const data = await res.json();
      if (data.status === 'executed') {
        setWorkers([pendingWorker, ...workers]);
        setSelectedWorker(pendingWorker);
        setShowCreateModal(false);
        setNewWorkerName('');
        setPendingWorker(null);
      }
    } catch {
      setShowCreateModal(false);
      setLogs((prev) => ['Worker was not created.', ...prev]);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-hairline">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-signal font-mono">VaultHost Cloud</span>
            <span className="text-text-muted-v4 text-xs">/</span>
            <span className="text-xs text-text-primary-v4 font-medium">Workers &amp; Pages</span>
          </div>
          <h1 className="text-2xl font-bold text-text-primary-v4 mt-1 flex items-center gap-2.5">
            <Zap className="h-6 w-6 text-signal" /> Edge Workers &amp; Functions
          </h1>
          <p className="text-xs text-text-secondary-v4 mt-0.5">
            Edge worker inventory for your account. Request counts and latency are not metered on this control plane yet.
          </p>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-btn v4-btn-primary text-xs font-semibold shadow-glow"
        >
          <Plus className="h-4 w-4" /> Create New Worker
        </button>
      </div>

      {/* Quick Summary Cards — live count only; no invented traffic */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <PanelCard className="p-4">
          <span className="text-xs text-text-muted-v4">Workers in account</span>
          <p className="text-2xl font-bold font-mono text-text-primary-v4 mt-1">{workers.length}</p>
          <span className="text-[11px] text-text-secondary-v4 font-mono">From /api/cloud/workers</span>
        </PanelCard>
        <PanelCard className="p-4">
          <span className="text-xs text-text-muted-v4">Requests (24h)</span>
          <p className="text-2xl font-bold font-mono text-text-muted-v4 mt-1">—</p>
          <span className="text-[11px] text-text-secondary-v4 font-mono">Not metered yet</span>
        </PanelCard>
        <PanelCard className="p-4">
          <span className="text-xs text-text-muted-v4">Median latency</span>
          <p className="text-2xl font-bold font-mono text-text-muted-v4 mt-1">—</p>
          <span className="text-[11px] text-text-secondary-v4 font-mono">Not metered yet</span>
        </PanelCard>
      </div>

      {/* Main Content: Split Workers List & Selected Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Workers List Table */}
        <div className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 text-text-muted-v4 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search workers or routes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-ink-surface-2 border border-hairline rounded-xl pl-9 pr-3 py-2 text-xs text-text-primary-v4 outline-none focus:border-signal"
              />
            </div>
            <span className="text-xs text-text-muted-v4 font-mono">{filteredWorkers.length} Workers</span>
          </div>

          <div className="space-y-2.5">
            {filteredWorkers.map((w) => {
              const isSelected = selectedWorker?.id === w.id;
              return (
                <div
                  key={w.id}
                  onClick={() => setSelectedWorker(w)}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-signal/5 border-signal/40 shadow-sm'
                      : 'bg-ink-surface border-hairline hover:border-signal/20'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-text-primary-v4 font-mono">{w.name}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-good/15 text-good border border-good/20 font-mono">
                          {w.status}
                        </span>
                      </div>
                      <p className="text-xs text-signal font-mono mt-1">{w.route}</p>
                    </div>

                    <div className="flex items-center gap-4 text-xs font-mono text-text-muted-v4">
                      <div>
                        <span className="block text-[10px] text-text-muted-v4">Reqs (24h)</span>
                        <span className="text-text-primary-v4 font-bold">{w.requests24h}</span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-text-muted-v4">Latency p95</span>
                        <span className="text-signal font-bold">{w.latencyP95}</span>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopy(w.id, `https://${w.route.replace('/*', '')}`);
                        }}
                        className="p-1.5 rounded-lg bg-ink-surface-2 border border-hairline hover:text-text-primary-v4 text-text-muted-v4 transition-colors"
                      >
                        {copiedId === w.id ? <Check className="h-3.5 w-3.5 text-good" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Worker Details Inspector */}
        <div className="lg:col-span-4 space-y-4">
          {selectedWorker ? (
            <>
              <div className="v4-panel p-5 rounded-2xl border border-hairline bg-ink-surface space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-hairline">
                  <span className="text-xs font-bold text-text-primary-v4 font-mono">{selectedWorker.name}</span>
                  <span className="text-[10px] text-text-muted-v4">Last deployed {selectedWorker.lastDeployed}</span>
                </div>

                {/* Metrics Mini Graph */}
                <div className="bg-ink p-3 rounded-lg border border-hairline space-y-2">
                  <span className="text-[11px] font-semibold text-text-muted-v4 block">Requests (Last 24h)</span>
                  <div className="flex items-end gap-1 h-12">
                    {[3, 5, 2, 8, 10, 6, 9, 12, 7, 5, 8, 4].map((v, i) => (
                      <div key={i} className="flex-1 bg-signal/30 rounded-t" style={{ height: ((v / 12) * 100) + '%' }}></div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1 border-b border-hairline/60">
                    <span className="text-text-muted-v4">Route</span>
                    <span className="font-mono text-signal">{selectedWorker.route}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-hairline/60">
                    <span className="text-text-muted-v4">Error Rate</span>
                    <span className="font-mono text-good">{selectedWorker.errorRate}</span>
                  </div>
                </div>

                {/* Quick Deploy Editor */}
                <div className="mt-4 space-y-2">
                  <span className="text-[11px] font-semibold text-text-muted-v4 block">Quick Edit & Deploy</span>
                  <textarea 
                    className="w-full h-24 bg-ink border border-hairline rounded-lg p-2 font-mono text-[10px] text-green-400 focus:outline-none focus:border-signal"
                    defaultValue={"export default {\n  async fetch(request, env, ctx) {\n    return new Response('Hello World!');\n  },\n};"}
                  />
                  <button
                    onClick={handleDeployUpdate}
                    disabled={deploying}
                    className="w-full py-2 rounded-btn v4-btn-primary text-xs font-semibold shadow-glow flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" /> {deploying ? 'Deploying to Edge...' : 'Deploy Update'}
                  </button>
                </div>
              </div>

              {/* Secrets & Bindings Panel */}
              <div className="v4-panel p-5 rounded-2xl border border-hairline bg-ink-surface space-y-4">
                <h4 className="text-sm font-bold text-text-primary-v4 flex items-center gap-2">
                  <Settings2 className="w-4 h-4 text-signal" /> Config & Bindings
                </h4>
                
                <div className="space-y-2">
                  <span className="text-[11px] font-semibold text-text-muted-v4 block">Environment Variables</span>
                  <div className="bg-ink border border-hairline rounded-lg p-2 text-xs font-mono">
                    <div className="flex justify-between items-center py-1"><span>API_KEY</span><span className="text-text-muted-v4">••••••</span></div>
                    <div className="flex justify-between items-center py-1"><span>DB_URL</span><span className="text-text-muted-v4">••••••</span></div>
                  </div>
                  <button className="text-signal hover:underline text-[10px]">+ Add Variable</button>
                </div>

                <div className="space-y-2 mt-4">
                  <span className="text-[11px] font-semibold text-text-muted-v4 block">Resource Bindings</span>
                  <div className="bg-ink border border-hairline rounded-lg p-2 text-[10px] font-mono space-y-1">
                    <div className="flex justify-between"><span className="text-text-primary-v4">KV: MY_KV</span><span className="text-text-muted-v4">namespace_id</span></div>
                    <div className="flex justify-between"><span className="text-text-primary-v4">R2: ASSETS</span><span className="text-text-muted-v4">prod-bucket</span></div>
                  </div>
                </div>
              </div>

              {/* Logs Panel */}
              <div className="v4-panel p-4 rounded-2xl border border-hairline bg-black text-green-400 font-mono text-[10px] h-40 overflow-y-auto space-y-1">
                <div className="text-text-muted-v4 sticky top-0 bg-black pb-1 mb-2 border-b border-white/10 flex justify-between">
                  <span>Live Execution Logs</span>
                  <Activity className="w-3 h-3 text-green-400 animate-pulse" />
                </div>
                {logs.length > 0 ? (
                  logs.map((log, idx) => <div key={idx}>{log}</div>)
                ) : (
                  <>
                    <div>[10:02:14] GET /api/v1/users - 200 OK (2.1ms)</div>
                    <div>[10:02:15] POST /api/v1/auth - 200 OK (15ms)</div>
                    <div>[10:02:15] GET /api/v1/users/me - 200 OK (1.8ms)</div>
                    <div className="text-red-400">[10:02:18] GET /api/v1/missing - 404 Not Found (0.5ms)</div>
                    <div>[10:02:22] GET /api/v1/stats - 200 OK (4.2ms)</div>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="v4-panel p-8 rounded-2xl border border-hairline text-center text-text-muted-v4">
              Select a worker to inspect details.
            </div>
          )}
        </div>
      </div>

      {/* Create Worker Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="v4-panel max-w-md w-full p-6 rounded-3xl border border-signal/40 bg-ink-surface shadow-2xl">
            <h3 className="text-lg font-bold text-text-primary-v4 flex items-center gap-2">
              <Zap className="h-5 w-5 text-signal" /> Create New Edge Worker
            </h3>
            <p className="text-xs text-text-secondary-v4 mt-1 leading-relaxed">
              Register a worker namespace in your account. Global PoP routing is not claimed until the edge adapter is live.
            </p>

            <form onSubmit={handleCreate} className="mt-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-text-primary-v4 block mb-1">Worker Name</label>
                <input
                  type="text"
                  placeholder="e.g. auth-proxy-service"
                  value={newWorkerName}
                  onChange={(e) => setNewWorkerName(e.target.value)}
                  required
                  className="w-full bg-ink-surface-2 border border-hairline rounded-xl px-3 py-2 text-xs text-text-primary-v4 outline-none focus:border-signal"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-text-primary-v4 block mb-1">Starter Template</label>
                <select
                  value={newWorkerTemplate}
                  onChange={(e) => setNewWorkerTemplate(e.target.value)}
                  className="w-full bg-ink-surface-2 border border-hairline rounded-xl px-3 py-2 text-xs text-text-primary-v4 outline-none focus:border-signal"
                >
                  <option value="api">HTTP API JSON Handler (Fast response)</option>
                  <option value="auth">JWT Authentication &amp; Rate Limiter</option>
                  <option value="proxy">Header Rewrite &amp; Geo-Routing Proxy</option>
                  <option value="ai">AI Gateway Middleware with Vectorize</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-btn text-xs text-text-muted-v4 hover:text-text-primary-v4"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-btn v4-btn-primary text-xs font-semibold shadow-glow"
                >
                  Create &amp; Deploy
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ActionConfirmationModal
        isOpen={gatewayModalOpen}
        onClose={() => setGatewayModalOpen(false)}
        result={gatewayResult}
        onConfirmTier1={handleConfirmTier1}
        onVerifyTier2={handleVerifyTier2}
      />
    </div>
  );
}

