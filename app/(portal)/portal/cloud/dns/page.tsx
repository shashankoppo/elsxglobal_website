'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Globe, Plus, ShieldCheck, RefreshCw, Trash2, Edit2, Check,
  Search, Shield, ArrowUpRight, CheckCircle2, Lock
} from 'lucide-react';
import { PanelCard } from '@/components/ui/panel-card';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import { ActionExecutionResult } from '@/lib/action-gateway/types';

export default function DNSManagementPage() {
  const [selectedDomain, setSelectedDomain] = useState('');
  const [records, setRecords] = useState<any[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newType, setNewType] = useState('A');
  const [newName, setNewName] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newProxied, setNewProxied] = useState(true);
  const [gatewayModalOpen, setGatewayModalOpen] = useState(false);
  const [gatewayResult, setGatewayResult] = useState<ActionExecutionResult | null>(null);
  const [pendingRecord, setPendingRecord] = useState<any>(null);

  // Sync records from real API
  useEffect(() => {
    fetch('/api/cloud/dns')
      .then(res => res.json())
      .then(data => {
        const list = data.records || data.data?.records || data.data || [];
        if (Array.isArray(list)) {
          const mapped = list.map((r: any) => ({
            id: r.id,
            type: r.type,
            name: r.name,
            content: r.content,
            ttl: r.ttl ? `${r.ttl}s` : 'Auto',
            proxied: Boolean(r.proxied),
          }));
          setRecords(mapped);
          if (mapped[0]?.name) setSelectedDomain(String(mapped[0].name));
        }
      })
      .catch(() => {});
  }, []);

  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newContent.trim()) return;

    const newRec = {
      id: `r-${Date.now()}`,
      type: newType,
      name: newName,
      content: newContent,
      ttl: 'Auto',
      proxied: newProxied
    };

    setPendingRecord(newRec);

    try {
      const intentId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'a0000000-0000-4000-8000-000000000001';
      const intent = {
        intentId,
        actor: {
          id: 'usr-client',
          type: 'user' as const,
          tenantId: 'tenant-default',
          roles: ['tenant_admin'],
        },
        targetService: 'dns' as const,
        actionVerb: 'create',
        resourceUri: `vaulthost://tenants/tenant-default/dns/${selectedDomain}/${newType}/${newName}`,
        parameters: { domain: selectedDomain, type: newType, name: newName, content: newContent, proxied: newProxied },
        idempotencyKey: `idem-${Date.now()}-${Math.random().toString(36).substring(2)}`,
        createdAt: new Date().toISOString(),
      };

      const res = await fetch('/api/action-gateway/intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(intent),
      });

      const data: ActionExecutionResult = await res.json();
      setGatewayResult(data);

      if (data.status === 'executed') {
        setRecords([newRec, ...records]);
        setShowAddModal(false);
        setNewName('');
        setNewContent('');
      } else {
        setGatewayModalOpen(true);
      }
    } catch {
      setShowAddModal(false);
    }
  };

  const handleConfirmTier1 = async (confirmationToken: string) => {
    if (!pendingRecord) return;
    try {
      const intentId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'a0000000-0000-4000-8000-000000000002';
      const res = await fetch('/api/action-gateway/intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intent: {
            intentId,
            actor: { id: 'usr-client', type: 'user', tenantId: 'tenant-default', roles: ['tenant_admin'] },
            targetService: 'dns',
            actionVerb: 'create',
            resourceUri: `vaulthost://tenants/tenant-default/dns/${selectedDomain}/${pendingRecord.type}/${pendingRecord.name}`,
            parameters: pendingRecord,
            idempotencyKey: `idem-c-${Date.now()}-${Math.random().toString(36).substring(2)}`,
            createdAt: new Date().toISOString(),
          },
          options: { confirmationToken },
        }),
      });
      const data = await res.json();
      if (data.status === 'executed') {
        setRecords([pendingRecord, ...records]);
        setShowAddModal(false);
        setNewName('');
        setNewContent('');
        setPendingRecord(null);
      }
    } catch {
      setShowAddModal(false);
    }
  };

  const handleVerifyTier2 = async (stepUpToken: string) => {
    if (!pendingRecord) return;
    try {
      const intentId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'a0000000-0000-4000-8000-000000000003';
      const res = await fetch('/api/action-gateway/intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intent: {
            intentId,
            actor: { id: 'usr-client', type: 'user', tenantId: 'tenant-default', roles: ['tenant_admin'] },
            targetService: 'dns',
            actionVerb: 'create',
            resourceUri: `vaulthost://tenants/tenant-default/dns/${selectedDomain}/${pendingRecord.type}/${pendingRecord.name}`,
            parameters: pendingRecord,
            idempotencyKey: `idem-v-${Date.now()}-${Math.random().toString(36).substring(2)}`,
            createdAt: new Date().toISOString(),
          },
          options: { stepUpAuthToken: stepUpToken },
        }),
      });
      const data = await res.json();
      if (data.status === 'executed') {
        setRecords([pendingRecord, ...records]);
        setShowAddModal(false);
        setNewName('');
        setNewContent('');
        setPendingRecord(null);
      }
    } catch {
      setShowAddModal(false);
    }
  };

  const handleDeleteRecord = async (id: string) => {
    try {
      await fetch('/api/cloud/dns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete_record',
          record: { id },
        }),
      });
    } catch {}
    setRecords(records.filter(r => r.id !== id));
  };

  const toggleProxy = (id: string) => {
    setRecords(records.map(r => r.id === id ? { ...r, proxied: !r.proxied } : r));
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-hairline">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-signal font-mono">VaultHost Cloud</span>
            <span className="text-text-muted-v4 text-xs">/</span>
            <span className="text-xs text-text-primary-v4 font-medium">Anycast DNS &amp; Domains</span>
          </div>
          <h1 className="text-2xl font-bold text-text-primary-v4 mt-1 flex items-center gap-2.5">
            <Globe className="h-6 w-6 text-signal" /> DNS records
          </h1>
          <p className="text-xs text-text-secondary-v4 mt-0.5">
            The only public site is elsxglobal.com. This page does not run a separate DNS network, and it does not sign DNSSEC until a real zone is delegated.
          </p>
        </div>
      </div>

      {/* Domain Bar & DNSSEC Status */}
      <div className="p-4 rounded-2xl bg-ink-surface border border-hairline flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-signal/10 text-signal border border-signal/20">
            <Globe className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-text-primary-v4 font-mono">{selectedDomain || 'elsxglobal.com'}</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-ink-surface-2 text-text-muted-v4 border border-hairline font-mono">
                No delegated zone
              </span>
            </div>
            <p className="text-xs text-text-muted-v4 mt-0.5">
              Nameservers are not ns1.vaulthost.net. Use the DNS host that actually serves elsxglobal.com.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-ink-surface-2 px-3 py-1.5 rounded-xl border border-hairline text-xs">
            <ShieldCheck className="h-4 w-4 text-text-muted-v4" />
            <span className="text-text-secondary-v4">DNSSEC:</span>
            <span className="font-semibold font-mono text-text-muted-v4">Not configured</span>
          </div>
        </div>
      </div>

      {/* DNS Records Table */}
      <div className="v4-panel rounded-2xl border border-hairline bg-ink-surface overflow-hidden">
        <div className="p-4 border-b border-hairline flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold text-text-primary-v4 block">DNS Management Records ({records.length})</span>
            <span className="text-[11px] text-text-muted-v4 font-mono mt-0.5 block">Automatic SSL Included</span>
          </div>
          
          <button
            onClick={() => setShowAddModal(!showAddModal)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-btn v4-btn-primary text-xs font-semibold shadow-glow"
          >
            {showAddModal ? 'Cancel' : <><Plus className="h-3.5 w-3.5" /> Add Record</>}
          </button>
        </div>

        {/* Inline Add Record Form */}
        {showAddModal && (
          <div className="p-5 border-b border-hairline bg-ink-surface-2/50">
            <h3 className="text-sm font-bold text-text-primary-v4 flex items-center gap-2 mb-3">
              <Plus className="h-4 w-4 text-signal" /> Add New DNS Record
            </h3>
            
            <form onSubmit={handleAddRecord} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="text-[11px] font-semibold text-text-secondary-v4 block mb-1 uppercase tracking-wider">Type</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value)}
                    className="w-full bg-ink-surface border border-hairline rounded-xl px-2.5 py-2 text-xs text-text-primary-v4 outline-none focus:border-signal"
                  >
                    <option value="A">A</option>
                    <option value="AAAA">AAAA</option>
                    <option value="CNAME">CNAME</option>
                    <option value="MX">MX</option>
                    <option value="TXT">TXT</option>
                  </select>
                </div>
                <div className="md:col-span-3">
                  <label className="text-[11px] font-semibold text-text-secondary-v4 block mb-1 uppercase tracking-wider">Name</label>
                  <input
                    type="text"
                    placeholder="@ or subdomain"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    required
                    className="w-full bg-ink-surface border border-hairline rounded-xl px-3 py-2 text-xs text-text-primary-v4 outline-none focus:border-signal"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-text-secondary-v4 block mb-1 uppercase tracking-wider">Target / Content</label>
                <input
                  type="text"
                  placeholder="e.g. 103.21.244.10"
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  required
                  className="w-full bg-ink-surface border border-hairline rounded-xl px-3 py-2 text-xs text-text-primary-v4 outline-none focus:border-signal"
                />
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-2">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="proxiedCheck"
                    checked={newProxied}
                    onChange={(e) => setNewProxied(e.target.checked)}
                    className="rounded accent-signal"
                  />
                  <label htmlFor="proxiedCheck" className="text-xs text-text-secondary-v4 cursor-pointer hover:text-text-primary-v4">
                    Proxy traffic through VaultHost (DDoS protection & WAF enabled)
                  </label>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2 rounded-btn text-xs text-text-muted-v4 hover:text-text-primary-v4 flex-1 sm:flex-none"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-btn v4-btn-primary text-xs font-semibold shadow-glow flex-1 sm:flex-none"
                  >
                    Save Record
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        <div className="overflow-x-auto terminal-scrollbar">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-hairline bg-ink-surface-2 text-text-muted-v4 font-mono text-[11px]">
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Content / Target</th>
                <th className="py-3 px-4">Proxy Status</th>
                <th className="py-3 px-4">TTL</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {records.map((r) => (
                <tr key={r.id} className="hover:bg-ink-surface-2/60 transition-colors font-mono">
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded font-bold text-signal bg-signal/10 border border-signal/20 text-[10px]">
                      {r.type}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-semibold text-text-primary-v4">{r.name}</td>
                  <td className="py-3 px-4 text-text-secondary-v4 max-w-xs truncate">{r.content}</td>
                  <td className="py-3 px-4">
                    <button
                      onClick={() => toggleProxy(r.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold transition-colors ${
                        r.proxied
                          ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                          : 'bg-ink-surface-2 text-text-muted-v4 border border-hairline'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${r.proxied ? 'bg-amber-400 animate-pulse' : 'bg-text-muted-v4'}`} />
                      {r.proxied ? 'Proxied (Orange Cloud)' : 'DNS Only'}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-text-muted-v4">{r.ttl}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => handleDeleteRecord(r.id)}
                      className="p-1.5 rounded hover:text-red-400 text-text-muted-v4 transition-colors"
                      title="Delete record"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 v4-panel p-5 border border-hairline rounded-2xl bg-ink-surface">
          <h3 className="text-sm font-bold text-text-primary-v4 mb-2">Query analytics</h3>
          <p className="text-sm text-text-secondary-v4">
            No query log is collected. Figures such as 892.4K queries or elsxglobal.cloud are not this platform. The public name is elsxglobal.com.
          </p>
          <Link href="/vaulthost/kb/access-your-vps" className="inline-block mt-3 text-xs text-signal">How access works after you buy a server</Link>
        </div>
        <div className="v4-panel p-5 border border-hairline rounded-2xl bg-ink-surface">
          <h3 className="text-sm font-bold text-text-primary-v4 mb-2">DNSSEC</h3>
          <p className="text-sm text-text-secondary-v4">Not signed. A key tag is shown only after a real zone is delegated and signed.</p>
          <Link href="/vaulthost/kb" className="inline-block mt-3 text-xs text-signal">Knowledge base</Link>
        </div>
      </div>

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
