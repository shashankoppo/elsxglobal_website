'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from './desk-kit';
import { useState, useEffect } from 'react';
import { adminFetch } from './admin-fetch';
import { useAdmin } from '../layout-client';
import { Loader2, Plus, Server, Edit3, Trash2, CheckCircle, AlertCircle, Save, X as XIcon, Lock } from 'lucide-react';

const PROVIDER_LABELS: Record<string, string> = {
  proxmox: 'Proxmox VE',
  'local-compute': 'Local Docker compute',
  docker: 'Docker (local compute)',
  local: 'Local Docker compute',
  baremetal: 'Bare-Metal / Manual',
  hestiacp: 'HestiaCP',
  cyberpanel: 'CyberPanel',
  pterodactyl: 'Pterodactyl',
};

function providerLabel(raw: unknown): string {
  const key = String(raw || '').trim().toLowerCase();
  return PROVIDER_LABELS[key] || String(raw || '—');
}

function isLocalComputeType(raw: unknown): boolean {
  const key = String(raw || '').trim().toLowerCase();
  return key === 'local-compute' || key === 'docker' || key === 'local';
}

export function NodesTab({ showToast }: { showToast: (t: 'success' | 'error', m: string) => void }) {
  const adminCtx = useAdmin();
  const canWrite = Boolean(
    adminCtx?.admin?.permissions?.includes('admin.nodes.write') || adminCtx?.admin?.role === 'master',
  );
  const [nodes, setNodes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [planeBanner, setPlaneBanner] = useState<string>('Loading fulfillment mode…');
  const [effectiveMode, setEffectiveMode] = useState<'manual' | 'auto'>('manual');
  const [loadError, setLoadError] = useState('');

  const fetchNodes = async () => {
    setLoading(true);
    setLoadError('');
    const [nodesRes, planeRes] = await Promise.all([
      adminFetch('get-nodes'),
      adminFetch('get-fulfillment-plane'),
    ]);
    const nodesJson = await nodesRes.json().catch(() => ({}));
    if (nodesRes.ok) {
      setNodes(nodesJson.data || []);
    } else {
      setNodes([]);
      setLoadError(nodesJson.error || 'Infrastructure nodes could not be loaded');
    }
    if (planeRes.ok) {
      const json = await planeRes.json();
      const d = json.data || {};
      setPlaneBanner(d.banner || 'MANUAL fulfillment');
      setEffectiveMode(d.effectiveMode === 'auto' ? 'auto' : 'manual');
    } else {
      const planeJson = await planeRes.json().catch(() => ({}));
      setPlaneBanner(planeJson.error || 'Fulfillment mode could not be loaded');
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchNodes();
  }, []);

  const handleSave = async () => {
    if (!editing) return;
    setSaving(true);
    const nextKey = String(editing.api_key || '').trim();
    const nodeMeta = {
      id: editing.id,
      name: editing.name,
      provider_type: editing.provider_type,
      hostname: editing.hostname,
      ip_address: editing.ip_address,
      ssh_port: editing.ssh_port,
      region: editing.region,
      cpu_cores: editing.cpu_cores,
      ram_gb: editing.ram_gb,
      status: editing.status,
    };
    const res = await adminFetch('save-node', {
      node: !editing.id && nextKey ? { ...nodeMeta, api_key: nextKey } : nodeMeta,
    });
    if (res.ok) {
      if (nextKey && editing.id) {
        const keyRes = await adminFetch('set-node-api-key', { id: editing.id, api_key: nextKey });
        if (!keyRes.ok) {
          const err = await keyRes.json().catch(() => ({}));
          showToast('error', err.error || 'Node saved, but the key could not be updated');
          setSaving(false);
          fetchNodes();
          return;
        }
      }
      showToast('success', 'Node saved successfully');
      setEditing(null);
      fetchNodes();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast('error', err.error || 'Failed to save node');
    }
    setSaving(false);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this infrastructure node?')) return;
    const res = await adminFetch('delete-node', { id });
    if (res.ok) {
      showToast('success', 'Node deleted');
      setNodes(nodes.filter((n) => n.id !== id));
    } else {
      showToast('error', 'Failed to delete node');
    }
  };

  const testConnection = async (id: string) => {
    setTesting(id);
    const res = await adminFetch('test-node-connection', { id });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) {
      showToast('success', data.message || 'Connection successful!');
    } else {
      showToast('error', data.message || data.error || 'Connection failed. Check IP/hostname/API.');
    }
    fetchNodes();
    setTesting(null);
  };

  const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div>
      <label className="text-[13px] font-medium mb-1 block text-muted-foreground">{label}</label>
      {children}
    </div>
  );

  const deskNodes = useAutoDesk(nodes, 'nodes', { source: nodes });
  return (
    <div className="animate-fade-in space-y-4">
      <div
        className={`rounded-lg border px-3 py-2 text-[12px] font-medium ${
          effectiveMode === 'auto'
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
        }`}
      >
        Fulfillment plane: {planeBanner}
      </div>
      <div className="flex items-center justify-between pb-4 border-b border-border/50">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Infrastructure Nodes &amp; Bare-Metal Servers</h1>
          <p className="text-[13px] text-muted-foreground mt-1">Manage Proxmox, local Docker compute, panel hosts, and manual bare-metal servers</p>
        </div>
        {!editing && canWrite ? (
          <button
            onClick={() =>
              setEditing({
                name: '',
                provider_type: 'proxmox',
                hostname: '',
                ip_address: '',
                ssh_port: 22,
                region: 'Mumbai (ap-west-in)',
                cpu_cores: 32,
                ram_gb: 128,
                api_key: '',
                api_key_configured: false,
                api_key_label: 'Not configured',
                status: 'online',
              })
            }
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-md bg-primary text-primary-foreground text-[12px] font-medium hover:bg-primary/90"
          >
            <Plus className="h-3.5 w-3.5" /> Add Node
          </button>
        ) : null}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : loadError ? (
        <div className="py-16 text-center space-y-3">
          <p className="text-[13px] text-red-400">{loadError}</p>
          <button type="button" className="underline text-[13px]" onClick={() => void fetchNodes()}>Retry</button>
        </div>
      ) : editing ? (
        <div className="rounded-lg bg-background border border-border shadow-sm p-5 animate-fade-in">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-border/50">
            <h3 className="text-sm font-semibold text-foreground">{editing.id ? 'Edit Node' : 'New Node'}</h3>
            <button onClick={() => setEditing(null)} className="px-3 py-1.5 rounded-md bg-muted text-foreground text-[13px] font-medium hover:bg-muted/80 transition-colors">
              &larr; Back
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Field label="Node Name">
              <input type="text" value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="e.g. Mumbai Proxmox Cluster 1" className="input-base text-[13px] py-1.5" />
            </Field>
            <Field label="Provider Type">
              <select
                value={editing.provider_type || 'proxmox'}
                onChange={(e) => {
                  const provider_type = e.target.value;
                  setEditing({
                    ...editing,
                    provider_type,
                    hostname: editing.hostname || (isLocalComputeType(provider_type) ? 'local' : editing.hostname),
                    status: isLocalComputeType(provider_type) && !editing.id ? 'active' : editing.status,
                  });
                }}
                className="input-base text-[13px] py-1.5"
              >
                <option value="proxmox">Proxmox VE</option>
                <option value="local-compute">Local Docker compute</option>
                <option value="docker">Docker (local compute)</option>
                <option value="local">Local compute</option>
                <option value="baremetal">Bare-Metal / Manual</option>
                <option value="hestiacp">HestiaCP</option>
                <option value="cyberpanel">CyberPanel</option>
                <option value="pterodactyl">Pterodactyl</option>
                <option value="k3s">K3s Kubernetes</option>
                <option value="powerdns">PowerDNS</option>
                <option value="minio">MinIO Storage</option>
                <option value="litellm">LiteLLM AI</option>
                <option value="frp">FRP Tunnel Relay</option>
                <option value="rabbitmq">RabbitMQ</option>
                <option value="coolify">Coolify Pages</option>
                <option value="workerd">Workerd Edge</option>
              </select>
            </Field>
            <Field label="Region / Location">
              <input type="text" value={editing.region || ''} onChange={(e) => setEditing({ ...editing, region: e.target.value })} placeholder="Mumbai (ap-west-in)" className="input-base text-[13px] py-1.5" />
            </Field>
            <Field label="Hostname / API URL">
              <input type="text" value={editing.hostname || ''} onChange={(e) => setEditing({ ...editing, hostname: e.target.value })} placeholder={isLocalComputeType(editing.provider_type) ? 'local' : 'https://192.168.1.100:8006'} className="input-base text-[13px] py-1.5 font-mono" />
            </Field>
            <Field label="Public IPv4">
              <input type="text" value={editing.ip_address || ''} onChange={(e) => setEditing({ ...editing, ip_address: e.target.value })} placeholder="203.0.113.10" className="input-base text-[13px] py-1.5 font-mono" />
            </Field>
            <Field label="SSH Port">
              <input type="number" value={editing.ssh_port || 22} onChange={(e) => setEditing({ ...editing, ssh_port: Number(e.target.value) })} className="input-base text-[13px] py-1.5 font-mono" />
            </Field>
            <Field label="CPU Cores Capacity">
              <input type="number" value={editing.cpu_cores || 32} onChange={(e) => setEditing({ ...editing, cpu_cores: Number(e.target.value) })} className="input-base text-[13px] py-1.5 font-mono" />
            </Field>
            <Field label="RAM Capacity (GB)">
              <input type="number" value={editing.ram_gb || 128} onChange={(e) => setEditing({ ...editing, ram_gb: Number(e.target.value) })} className="input-base text-[13px] py-1.5 font-mono" />
            </Field>
            <Field label="Status">
              <select value={editing.status || 'online'} onChange={(e) => setEditing({ ...editing, status: e.target.value })} className="input-base text-[13px] py-1.5">
                <option value="online">Online</option>
                <option value="active">Active</option>
                <option value="maintenance">Maintenance</option>
                <option value="offline">Offline</option>
              </select>
            </Field>
            <div className="sm:col-span-2 lg:col-span-3">
              <Field label="API Key / Token (Optional for Manual Nodes)">
                <p className="text-[12px] text-muted-foreground mb-2">
                  Stored key: {editing.api_key_configured ? 'Configured' : 'Not configured'}
                  {editing.api_key_masked ? ` (${editing.api_key_masked})` : ''}
                </p>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <input type="password" value={editing.api_key || ''} onChange={(e) => setEditing({ ...editing, api_key: e.target.value })} placeholder={editing.id ? 'Leave blank to keep the stored key' : 'PVEAPIToken=root@pam!token=...'} className="input-base text-[13px] py-1.5 pl-9" autoComplete="new-password" />
                </div>
              </Field>
            </div>
          </div>

          {canWrite ? (
          <div className="mt-6 flex justify-end gap-3">
            <button onClick={handleSave} disabled={saving} className="inline-flex items-center justify-center gap-2 px-4 py-1.5 rounded-md bg-primary text-primary-foreground text-[12px] font-medium hover:bg-primary/90 disabled:opacity-50">
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save Node
            </button>
          </div>
          ) : null}
        </div>
      ) : (
        <div className="rounded-lg bg-background border border-border shadow-sm overflow-hidden animate-fade-in">
          {nodes.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border/50 p-12 text-center bg-muted/5 m-4">
              <Server className="h-8 w-8 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-[13px] text-muted-foreground">No infrastructure nodes configured.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <AutoToolbar desk={deskNodes} />
              <table className="w-full text-left">
                <thead className="bg-muted/20 border-b border-border/50">
                  <tr>
                    <th className="px-4 py-2 text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Name / Region</th>
                    <th className="px-4 py-2 text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Provider</th>
                    <th className="px-4 py-2 text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Endpoint / IP</th>
                    <th className="px-4 py-2 text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Capacity</th>
                    <th className="px-4 py-2 text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Status</th>
                    <th className="px-4 py-2 text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">API key</th>
                    <th className="px-4 py-2 text-[10px] uppercase tracking-wider font-semibold text-muted-foreground text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/30 text-[12px]">
                  {deskNodes.visible.map((node) => (
                    <tr key={node.id} className="hover:bg-muted/5 transition-colors group">
                      <td className="px-4 py-2 font-medium text-foreground whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Server className="h-3.5 w-3.5 text-muted-foreground" />
                          <div>
                            <div>{node.name}</div>
                            <div className="text-[10px] text-muted-foreground">{node.region || 'Global'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2 text-muted-foreground whitespace-nowrap">{providerLabel(node.provider_type)}</td>
                      <td className="px-4 py-2 text-muted-foreground font-mono text-[11px] whitespace-nowrap">{node.ip_address || node.hostname}</td>
                      <td className="px-4 py-2 text-muted-foreground font-mono text-[11px] whitespace-nowrap">{node.cpu_cores || '—'}c / {node.ram_gb || '—'}GB</td>
                      <td className="px-4 py-2 whitespace-nowrap">
                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${node.status === 'active' || node.status === 'online' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'}`}>
                          {node.status}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-muted-foreground whitespace-nowrap">
                        {node.api_key_configured ? 'Configured' : 'Not configured'}
                      </td>
                      <td className="px-4 py-2 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {canWrite ? (
                          <>
                          <button onClick={() => testConnection(node.id)} disabled={testing === node.id} className="px-2 py-1 rounded-md bg-muted/50 hover:bg-muted text-foreground text-[11px] inline-flex items-center gap-1" title="Live Health Probe">
                            {testing === node.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle className="h-3 w-3 text-signal" />} Probe
                          </button>
                          <button onClick={() => setEditing({ ...node, api_key: '' })} className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground" title="Edit">
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button onClick={() => handleDelete(node.id)} className="p-1 rounded-md text-destructive hover:bg-destructive/10" title="Delete">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                          </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <DeskPager desk={deskNodes} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
