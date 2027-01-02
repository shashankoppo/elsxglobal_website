'use client';

import { useState, useEffect, useCallback } from 'react';
import { adminFetch } from './admin-fetch';
import {
  Loader2, Server, RefreshCw, Edit3, Pause, Play, Save, LifeBuoy,
  Search, Check, X as XIcon, ChevronDown, ChevronRight, MessageSquare, Send,
  Users, Plus, RotateCw, Camera, Zap, KeyRound,
} from 'lucide-react';
import { computeSlaClock, formatSlaBadge } from '@/lib/support/sla';
import { ticketBody, ticketTitle, ticketMatchesQuery, normalizeTicket } from '@/lib/support/tickets';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import Link from 'next/link';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { deskQueryFromLocation } from '@/lib/admin/ops-search';
import { IssuedAtEditor } from '@/components/admin/IssuedAtEditor';
import { RenewalTermControls } from '@/components/admin/RenewalTermControls';
import { isLaunchableConsoleUrl } from '@/lib/console/guacamole';
import { serviceCapabilities } from '@/lib/portal/serviceDetail';
import { serviceDeskSituation } from '@/lib/admin/serviceDeskSituation';
import { BulkBar, DeskPager, DeskToolbar, RecordTags, SelectAll, btn, ctl, metaFacet, opsCall, runEach, useDesk, useRecordMeta, useSelection } from './desk-kit';
import { RecordOps } from './record-ops';
import { relativeTime, toTime, type Row } from '@/lib/admin/deskFilters';

const DAY_MS = 86_400_000;
const WAITING_SERVICE = ['pending', 'pending_provisioning', 'provisioning', 'awaiting_credentials', 'awaiting_setup', 'awaiting_ip'];
const renewsAt = (s: Row) => toTime(s.next_renewal_at || s.renewal_date);

// ─── SERVICES ────────────────────────────────────────────────
const DEFAULT_MANUAL_FORM = {
  user_email: '',
  order_id: '',
  plan_name: 'Dedicated Metal EPYC-1',
  tier: 'dedicated',
  domain: '',
  hostname: '',
  ip_address: '',
  ipv6_address: '',
  ssh_port: 22,
  username: 'root',
  password: '',
  ssh_public_key: '',
  web_console_url: '',
  console_username: '',
  console_password: '',
  control_panel_url: '',
  os_template: 'ubuntu-24.04',
  location: 'Mumbai (IN-West)',
  vcpu: 8,
  ram_gb: 32,
  disk_gb: 500,
  access_endpoints_json: '{}',
  manual_setup_notes: '',
  renewal_days: 30,
};

export function ServicesTab({
  showToast,
  onRefresh,
  canReveal = false,
}: {
  showToast: (t: 'success' | 'error', m: string) => void;
  onRefresh: () => void;
  canReveal?: boolean;
}) {
  const [services, setServices] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [editingService, setEditingService] = useState<Record<string, unknown> | null>(null);
  const [credentialsRevealed, setCredentialsRevealed] = useState(false);
  const [revealLoading, setRevealLoading] = useState(false);
  const [serviceQuery, setServiceQuery] = useState('');
  const [serviceStatus, setServiceStatus] = useState('all');
  const [saving, setSaving] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [creatingManual, setCreatingManual] = useState(false);
  const [manualForm, setManualForm] = useState(DEFAULT_MANUAL_FORM);
  const [loadError, setLoadError] = useState('');
  const [serviceActivity, setServiceActivity] = useState<Array<Record<string, unknown>>>([]);
  const [createdAtSaving, setCreatedAtSaving] = useState(false);
  const [createdAtMsg, setCreatedAtMsg] = useState('');
  const [customerEditOpen, setCustomerEditOpen] = useState(false);

  const fetchServices = useCallback(async (opts?: { quiet?: boolean }) => {
    if (!opts?.quiet) setLoading((prev) => prev);
    const res = await adminFetch('list-services');
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const rows = (data as { data?: Record<string, unknown>[] }).data || [];
      setServices(rows);
      setLoadError('');
      const missingEmail = rows.some((row) => String(row.user_id || row.customer_user_id || '') && !String(row.customer_email || '').includes('@'));
      if (missingEmail && !opts?.quiet) {
        window.setTimeout(() => { void fetchServices({ quiet: true }); }, 600);
      }
    } else {
      setLoadError((data as { error?: string }).error || 'Could not load services');
      if (!opts?.quiet) setServices((prev) => prev);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void fetchServices(); }, [fetchServices]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void fetchServices({ quiet: true });
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [fetchServices]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q');
    const status = params.get('status');
    if (q) setServiceQuery(q);
    if (status) setServiceStatus(status);
  }, []);

  const generateStrongPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*';
    let out = '';
    for (let i = 0; i < 18; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  };

  const closeEditor = () => {
    setEditingService(null);
    setCredentialsRevealed(false);
    setServiceActivity([]);
    setCreatedAtMsg('');
    setCustomerEditOpen(false);
  };

  const loadServiceActivity = async (serviceId: string) => {
    const res = await adminFetch('get-activity-log', { serviceId, limit: 40 });
    const body = await res.json().catch(() => ({} as { data?: Array<Record<string, unknown>> }));
    setServiceActivity(res.ok ? body.data || [] : []);
  };

  const openService = async (service: Record<string, unknown>) => {
    setEditingService({
      ...service,
      username: '',
      password: '',
      console_username: '',
      console_password: '',
      ssh_public_key: '',
      manual_setup_notes: '',
    });
    setCredentialsRevealed(false);
    setRevealLoading(false);
    setCreatedAtMsg('');
    setCustomerEditOpen(!String(service.customer_email || '').includes('@'));
    void loadServiceActivity(String(service.id || ''));
  };

  const revealCredentials = async () => {
    if (!editingService || !canReveal) return;
    if (!window.confirm('Reveal stored credentials for this service? This action is audited.')) return;
    setRevealLoading(true);
    const res = await adminFetch('reveal-service-credentials', { serviceId: editingService.id });
    const body = await res.json().catch(() => ({} as { data?: Record<string, unknown>; error?: string }));
    if (res.ok && body.data) {
      setEditingService((prev) => (prev ? { ...prev, ...body.data } : prev));
      setCredentialsRevealed(true);
    } else {
      showToast('error', body.error || 'Credentials stay hidden until a provision-capable staff reveal');
    }
    setRevealLoading(false);
  };

  const updateService = async (serviceId: string, updates: Record<string, unknown>) => {
    setActionLoading(serviceId);
    const res = await adminFetch('update-service', { serviceId, ...updates });
    if (res.ok) { showToast('success', 'Service updated'); fetchServices(); onRefresh(); }
    else {
      const err = await res.json().catch(() => ({}));
      showToast('error', (err as { error?: string }).error || 'Update failed');
    }
    setActionLoading(null);
  };

  const handleServicePower = async (serviceId: string, command: 'start' | 'stop' | 'restart' | 'snapshot' | 'suspend') => {
    const service = services.find((row) => String(row.id) === serviceId) || editingService;
    const live = service ? serviceCapabilities(service).powerLive : false;
    const confirmText = live
      ? `Run ${command} on the hypervisor for this service?`
      : `${command} will update the stored record only. This instance is staff-managed, so the machine is not contacted. Continue?`;
    if (!window.confirm(confirmText)) return;
    setActionLoading(`${command}-${serviceId}`);
    const res = await adminFetch('admin-service-power', { serviceId, command });
    const body = await res.json().catch(() => ({} as { error?: string; message?: string }));
    if (res.ok) { showToast('success', body.message || `Command "${command}" executed`); fetchServices(); onRefresh(); if (editingService?.id === serviceId) void loadServiceActivity(serviceId); }
    else {
      showToast('error', body.error || body.message || `Failed to run ${command}`);
    }
    setActionLoading(null);
  };

  const handleTriggerProvision = async (serviceId: string) => {
    const service = services.find((row) => String(row.id) === serviceId);
    if (service && serviceCapabilities(service).staffManaged) {
      showToast('error', 'This server is on manual fulfillment. Deliver credentials instead of auto-provisioning.');
      return;
    }
    if (!window.confirm('Trigger provisioning for this service?')) return;
    setActionLoading(`prov-${serviceId}`);
    const res = await adminFetch('trigger-provision', { serviceId });
    const body = await res.json().catch(() => ({} as { error?: string; message?: string }));
    if (res.ok) { showToast('success', body.message || 'Provisioning completed'); fetchServices(); onRefresh(); }
    else {
      showToast('error', body.error || 'Auto-provisioning failed');
    }
    setActionLoading(null);
  };

  const handleCreateManualService = async () => {
    if (!manualForm.plan_name.trim()) {
      showToast('error', 'Plan name is required');
      return;
    }
    let parsedEndpoints: Record<string, string> = {};
    try {
      if (manualForm.access_endpoints_json.trim()) {
        parsedEndpoints = JSON.parse(manualForm.access_endpoints_json);
      }
    } catch {
      showToast('error', 'Access Endpoints must be valid JSON (e.g. {"IPMI":"https://..."})');
      return;
    }

    if (!String(manualForm.user_email || '').includes('@')) {
      showToast('error', 'Customer email is required so the server stays attached to the account');
      return;
    }
    setCreatingManual(true);
    const res = await adminFetch('create-manual-service', {
      ...manualForm,
      ssh_port: Number(manualForm.ssh_port) || 22,
      vcpu: Number(manualForm.vcpu) || 4,
      ram_gb: Number(manualForm.ram_gb) || 8,
      disk_gb: Number(manualForm.disk_gb) || 160,
      renewal_days: Number(manualForm.renewal_days) || 30,
      access_endpoints: parsedEndpoints,
    });
    if (res.ok) {
      showToast('success', 'Manual service provisioned & assigned');
      setShowManualModal(false);
      setManualForm(DEFAULT_MANUAL_FORM);
      fetchServices();
      onRefresh();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast('error', err.error || 'Failed to create manual service');
    }
    setCreatingManual(false);
  };

  const saveServiceEdit = async () => {
    if (!editingService) return;
    setSaving(true);
    const updates: Record<string, unknown> = {
      status: editingService.status,
      renewal_date: editingService.renewal_date,
      next_renewal_at: editingService.renewal_date,
      hostname: editingService.hostname,
      ip_address: editingService.ip_address,
      ipv6_address: editingService.ipv6_address,
      os_template: editingService.os_template,
      provisioning_mode: editingService.provisioning_mode,
      setup_status: editingService.setup_status,
      control_panel_url: editingService.control_panel_url,
      ssh_port: editingService.ssh_port,
      web_console_url: editingService.web_console_url,
    };
    if (credentialsRevealed || String(editingService.username || '').trim()) {
      updates.username = editingService.username;
    }
    if (credentialsRevealed || String(editingService.password || '').trim()) {
      updates.password = editingService.password;
    }
    for (const key of ['console_username', 'console_password']) {
      if (credentialsRevealed || String(editingService[key] || '').trim()) {
        updates[key] = editingService[key] || '';
      }
    }
    if (credentialsRevealed || String(editingService.manual_setup_notes || '').trim()) {
      updates.manual_setup_notes = editingService.manual_setup_notes;
    }
    await updateService(editingService.id as string, updates);
    closeEditor();
    setSaving(false);
  };

  const deliverCredentials = async () => {
    if (!editingService) return;
    setSaving(true);
    const res = await adminFetch('deliver-credentials', {
      serviceId: editingService.id,
      hostname: editingService.hostname,
      ip_address: editingService.ip_address,
      ipv6_address: editingService.ipv6_address,
      username: editingService.username,
      password: editingService.password,
      ssh_port: editingService.ssh_port,
      web_console_url: editingService.web_console_url,
      console_username: credentialsRevealed || editingService.console_username ? editingService.console_username || '' : undefined,
      console_password: credentialsRevealed || editingService.console_password ? editingService.console_password || '' : undefined,
      control_panel_url: editingService.control_panel_url,
      os_template: editingService.os_template,
      manual_setup_notes: editingService.manual_setup_notes,
      order_id: editingService.order_id,
      provisioning_mode: editingService.provisioning_mode || 'manual',
    });
    if (res.ok) {
      showToast('success', 'Credentials delivered — customer emailed + notified');
      closeEditor();
      fetchServices();
      onRefresh();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast('error', err.error || 'Credential delivery failed');
    }
    setSaving(false);
  };

  const meta = useRecordMeta('service');
  const selection = useSelection();
  const [bulkBusy, setBulkBusy] = useState(false);
  const needle = serviceQuery.trim().toLowerCase();
  const visibleServices = services.filter((service) => {
    if (serviceStatus === 'needs_customer') {
      if (String(service.customer_email || '').includes('@') && (service.customer_user_id || service.user_id)) return false;
    } else if (serviceStatus !== 'all' && String(service.status || '') !== serviceStatus) return false;
    if (!needle) return true;
    const hay = [
      service.plan_name, service.hostname, service.domain, service.ip_address, service.customer_email,
      service.customer_user_id, service.user_id, service.order_id, service.id, service.status,
      service.os_template, service.order_os, service.location, service.order_region, service.credential_label,
    ].map((part) => String(part || '').toLowerCase()).join(' ');
    return hay.includes(needle);
  });
  const desk = useDesk(visibleServices, {
    desk: 'services',
    source: services,
    date: (s) => s.created_at,
    dateLabel: 'Created',
    facets: [
      {
        key: 'stage', label: 'Stage', value: (s) => s.status,
        options: [{ value: 'waiting', label: 'Waiting for setup' }, { value: 'creds', label: 'Credentials pending' }],
        match: (s, v) => (v === 'waiting' ? WAITING_SERVICE.includes(String(s.status)) : Boolean(s.credential_pending)),
      },
      {
        key: 'renewal', label: 'Renewal', value: renewsAt,
        options: [
          { value: 'overdue', label: 'Past renewal' }, { value: '7', label: 'Next 7 days' },
          { value: '30', label: 'Next 30 days' }, { value: 'none', label: 'No renewal date' },
        ],
        match: (s, v) => {
          const t = renewsAt(s);
          if (v === 'none') return Number.isNaN(t);
          if (Number.isNaN(t) || ['cancelled', 'terminated'].includes(String(s.status))) return false;
          const left = t - Date.now();
          return v === 'overdue' ? left < 0 : left >= 0 && left <= Number(v) * DAY_MS;
        },
      },
      { key: 'plan', label: 'Plan', value: (s) => s.plan_name },
      { key: 'kind', label: 'Service type', value: (s) => serviceDeskSituation(s).kind },
      { key: 'mode', label: 'Provisioning', value: (s) => s.provisioning_mode || 'automated' },
      { key: 'region', label: 'Region', value: (s) => s.location || s.order_region },
      { key: 'os', label: 'Operating system', value: (s) => s.os_template || s.order_os },
      { key: 'cycle', label: 'Billing cycle', value: (s) => s.billing_cycle },
      metaFacet<Row>(meta, (s) => s.id),
    ],
    sorts: [
      { key: 'created', label: 'Created', value: (s) => toTime(s.created_at) },
      { key: 'renewal', label: 'Renewal date', value: renewsAt, dir: 'asc' },
      { key: 'plan', label: 'Plan', value: (s) => s.plan_name, dir: 'asc' },
      { key: 'customer', label: 'Customer', value: (s) => s.customer_email, dir: 'asc' },
      { key: 'status', label: 'Status', value: (s) => s.status, dir: 'asc' },
    ],
    columns: [
      { label: 'Service ID', value: (s) => s.id },
      { label: 'Plan', value: (s) => s.plan_name },
      { label: 'Customer', value: (s) => s.customer_email },
      { label: 'Hostname', value: (s) => s.hostname || s.domain },
      { label: 'IP', value: (s) => s.ip_address },
      { label: 'Region', value: (s) => s.location || s.order_region },
      { label: 'Status', value: (s) => s.status },
      { label: 'Mode', value: (s) => s.provisioning_mode },
      { label: 'Renews', value: (s) => s.next_renewal_at || s.renewal_date },
      { label: 'Created', value: (s) => s.created_at },
    ],
  });

  const bulkService = async (label: string, action: string, payload: (id: string) => Record<string, unknown>) => {
    if (!window.confirm(`${label} for ${selection.ids.length} service(s)?`)) return;
    setBulkBusy(true);
    const r = await runEach(selection.ids, async (id) => (await opsCall(action, payload(id))).ok);
    setBulkBusy(false);
    showToast(r.failed ? 'error' : 'success', `${label}: ${r.done} done${r.failed ? `, ${r.failed} failed` : ''}`);
    selection.clear();
    void fetchServices();
    onRefresh();
  };

  if (loading) return <div className="flex items-center justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;

  const svcStatusColors: Record<string, string> = {
    active: 'text-green-600 bg-green-500/10', suspended: 'text-red-600 bg-red-500/10',
    provisioning: 'text-blue-600 bg-blue-500/10', pending_provisioning: 'text-blue-600 bg-blue-500/10',
    cancelled: 'text-muted-foreground bg-muted/20',
    stopped: 'text-amber-600 bg-amber-500/10', terminated: 'text-muted-foreground bg-muted/20',
  };

  return (
    <div className="animate-fade-in space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border/50">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Compute &amp; Dedicated Instances</h1>
          <p className="text-[13px] text-muted-foreground mt-1">Live power and auto-provision run only when a hypervisor adapter is bound. Manual and hybrid-without-adapter rows update the record and say so. A browser console appears only after a session URL or connection id is saved.</p>
        </div>
        {!editingService && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setShowManualModal(!showManualModal);
                if (!showManualModal && !manualForm.password) {
                  setManualForm((prev) => ({ ...prev, password: generateStrongPassword() }));
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 text-[12px] font-medium transition-colors"
            >
              <Plus className="h-3.5 w-3.5" /> Provision Manual Server / Service
            </button>
            <button onClick={() => { void fetchServices(); }} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-muted hover:bg-muted/80 text-[13px] font-medium transition-colors">
              <RefreshCw className="h-3.5 w-3.5" />Refresh
            </button>
          </div>
        )}
      </div>

      {showManualModal && !editingService && (
        <div className="rounded-lg bg-background border border-primary/40 shadow-sm animate-fade-in">
          <div className="flex items-center justify-between p-4 border-b border-border/50 bg-primary/5">
            <div>
              <h3 className="text-[14px] font-semibold text-foreground">Provision Manual Dedicated Server / Service</h3>
              <p className="text-[12px] text-muted-foreground">Directly assign hardware, IPv4/IPv6, SSH credentials, IPMI/Web Console URLs, and Cloud-Init metadata to a customer</p>
            </div>
            <button onClick={() => setShowManualModal(false)} className="px-3 py-1 rounded-md bg-muted text-muted-foreground hover:text-foreground text-[12px] font-medium">
              Cancel
            </button>
          </div>
          <div className="p-4 space-y-4">
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Customer Email</label>
                <input type="email" value={manualForm.user_email} onChange={(e) => setManualForm({ ...manualForm, user_email: e.target.value })} placeholder="customer@company.com" className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px]" />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Order ID (Optional)</label>
                <input type="text" value={manualForm.order_id} onChange={(e) => setManualForm({ ...manualForm, order_id: e.target.value })} placeholder="Blank creates a linked customer order" className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono" />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Service Tier</label>
                <select value={manualForm.tier} onChange={(e) => setManualForm({ ...manualForm, tier: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px]">
                  <option value="dedicated">Dedicated Bare Metal</option>
                  <option value="vps">Cloud VPS (KVM)</option>
                  <option value="shared">Managed Hosting / HestiaCP</option>
                  <option value="wordpress">Managed WordPress</option>
                  <option value="gaming">Gaming / Pterodactyl</option>
                  <option value="custom">Custom Infrastructure</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Plan Name *</label>
                <input type="text" value={manualForm.plan_name} onChange={(e) => setManualForm({ ...manualForm, plan_name: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px]" />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Hostname (FQDN)</label>
                <input type="text" value={manualForm.hostname} onChange={(e) => setManualForm({ ...manualForm, hostname: e.target.value })} placeholder="node-in-01.elsxglobal.com" className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono" />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Primary Domain</label>
                <input type="text" value={manualForm.domain} onChange={(e) => setManualForm({ ...manualForm, domain: e.target.value })} placeholder="app.clientdomain.com" className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono" />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">IPv4 Address</label>
                <input type="text" value={manualForm.ip_address} onChange={(e) => setManualForm({ ...manualForm, ip_address: e.target.value })} placeholder="103.x.x.x" className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono" />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">IPv6 Address</label>
                <input type="text" value={manualForm.ipv6_address} onChange={(e) => setManualForm({ ...manualForm, ipv6_address: e.target.value })} placeholder="2401:4900::/64" className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono" />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">OS Template</label>
                <select value={manualForm.os_template} onChange={(e) => setManualForm({ ...manualForm, os_template: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px]">
                  <option value="ubuntu-24.04">Ubuntu 24.04 LTS</option>
                  <option value="ubuntu-22.04">Ubuntu 22.04 LTS</option>
                  <option value="debian-12">Debian 12 Bookworm</option>
                  <option value="rocky-linux-9">Rocky Linux 9</option>
                  <option value="almalinux-9">AlmaLinux 9</option>
                  <option value="windows-server-2022">Windows Server 2022</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">SSH/RDP Username</label>
                <input type="text" value={manualForm.username} onChange={(e) => setManualForm({ ...manualForm, username: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono" />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Root / Admin Password</label>
                <div className="flex gap-1.5">
                  <input type="text" value={manualForm.password} onChange={(e) => setManualForm({ ...manualForm, password: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono" />
                  <button type="button" onClick={() => setManualForm({ ...manualForm, password: generateStrongPassword() })} className="px-2.5 py-1.5 rounded-md bg-muted hover:bg-muted/80 text-[11px] font-medium shrink-0" title="Generate Password">
                    <KeyRound className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="text-[10px] font-semibold text-muted-foreground uppercase mb-1 block">SSH</label>
                  <input type="number" value={manualForm.ssh_port} onChange={(e) => setManualForm({ ...manualForm, ssh_port: parseInt(e.target.value) || 22 })} className="w-full bg-background border border-border rounded-md px-2 py-1.5 text-[12px] font-mono" />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-muted-foreground uppercase mb-1 block">vCPU</label>
                  <input type="number" value={manualForm.vcpu} onChange={(e) => setManualForm({ ...manualForm, vcpu: parseInt(e.target.value) || 1 })} className="w-full bg-background border border-border rounded-md px-2 py-1.5 text-[12px] font-mono" />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-muted-foreground uppercase mb-1 block">RAM GB</label>
                  <input type="number" value={manualForm.ram_gb} onChange={(e) => setManualForm({ ...manualForm, ram_gb: parseInt(e.target.value) || 1 })} className="w-full bg-background border border-border rounded-md px-2 py-1.5 text-[12px] font-mono" />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-muted-foreground uppercase mb-1 block">Disk GB</label>
                  <input type="number" value={manualForm.disk_gb} onChange={(e) => setManualForm({ ...manualForm, disk_gb: parseInt(e.target.value) || 20 })} className="w-full bg-background border border-border rounded-md px-2 py-1.5 text-[12px] font-mono" />
                </div>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Guacamole / Web Console URL</label>
                <input type="text" value={manualForm.web_console_url} onChange={(e) => setManualForm({ ...manualForm, web_console_url: e.target.value })} placeholder="https://lab.elsxglobal.com/guacamole/#/client/..." className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px]" />
                <p className="text-[10px] text-muted-foreground mt-1">Or set GUACAMOLE_PUBLIC_URL + connection id when delivering credentials. Link-out is preferred over iframe.</p>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Guacamole / Console Username</label>
                <input type="text" autoComplete="off" value={manualForm.console_username} onChange={(e) => setManualForm({ ...manualForm, console_username: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono" />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Guacamole / Console Password</label>
                <input type="text" autoComplete="off" value={manualForm.console_password} onChange={(e) => setManualForm({ ...manualForm, console_password: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono" />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Control Panel URL</label>
                <input type="text" value={manualForm.control_panel_url} onChange={(e) => setManualForm({ ...manualForm, control_panel_url: e.target.value })} placeholder="https://panel.elsxglobal.com:8083" className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px]" />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Datacenter Location</label>
                <input type="text" value={manualForm.location} onChange={(e) => setManualForm({ ...manualForm, location: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px]" />
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">SSH Public Key (Optional)</label>
                <textarea rows={2} value={manualForm.ssh_public_key} onChange={(e) => setManualForm({ ...manualForm, ssh_public_key: e.target.value })} placeholder="ssh-ed25519 AAAA..." className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[12px] font-mono" />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Custom Access Endpoints JSON (IPMI, Grafana, SFTP)</label>
                <textarea rows={2} value={manualForm.access_endpoints_json} onChange={(e) => setManualForm({ ...manualForm, access_endpoints_json: e.target.value })} placeholder='{"IPMI":"https://10.0.0.10","SFTP":"sftp://root@103.x.x.x"}' className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[12px] font-mono" />
              </div>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Manual Provisioning &amp; Handover Notes</label>
              <textarea rows={2} value={manualForm.manual_setup_notes} onChange={(e) => setManualForm({ ...manualForm, manual_setup_notes: e.target.value })} placeholder="Rack U14, VLAN 40, IPMI isolated on management subnet..." className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[12px]" />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-border/50">
              <button onClick={() => setShowManualModal(false)} className="px-4 py-1.5 rounded-md bg-muted text-muted-foreground text-[12px] font-medium">Cancel</button>
              <button onClick={handleCreateManualService} disabled={creatingManual} className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-primary text-primary-foreground text-[12px] font-medium hover:bg-primary/90 disabled:opacity-50">
                {creatingManual ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Create &amp; Assign Instance
              </button>
            </div>
          </div>
        </div>
      )}

      {editingService ? (() => {
        const situation = serviceDeskSituation(editingService);
        const hostLabel = String(editingService.hostname || editingService.domain || editingService.order_domain || 'Hostname not saved');
        const customerLabel = String(editingService.customer_email || '').includes('@')
          ? String(editingService.customer_email)
          : 'No customer attached';
        return (
        <div className="rounded-lg bg-background border border-border shadow-sm animate-fade-in">
          <div className="flex items-center justify-between p-4 border-b border-border/50 bg-muted/10">
            <div>
              <h3 className="text-[14px] font-semibold text-foreground">
                {`Maintain this ${situation.desk.label.toLowerCase()}`}
              </h3>
              <p className="text-[12px] text-muted-foreground mt-0.5">{String(editingService.plan_name || '')} · {hostLabel}</p>
            </div>
            <button onClick={closeEditor} className="px-3 py-1.5 rounded-md bg-muted text-muted-foreground hover:text-foreground text-[12px] font-medium transition-colors">
              &larr; Back
            </button>
          </div>
          <div className="p-4 space-y-4">
            <div className="rounded-md border border-border bg-muted/10 p-3">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${svcStatusColors[editingService.status as string] || svcStatusColors.active}`}>
                  {String(editingService.status || 'unknown')}
                </span>
                <span className="rounded border border-border px-2 py-0.5">{customerLabel}</span>
                <span className="rounded border border-border px-2 py-0.5">
                  Renews {editingService.renewal_date ? new Date(String(editingService.renewal_date)).toLocaleDateString('en-IN') : 'not set'}
                </span>
                {situation.showHostLogin ? (
                  <span className="rounded border border-border px-2 py-0.5">
                    {String(editingService.credential_label || (editingService.credential_pending ? 'Credentials pending' : 'Credentials recorded'))}
                  </span>
                ) : null}
                {situation.kind === 'domain' ? (
                  <span className="rounded border border-border px-2 py-0.5">
                    Registrar {[editingService.registrar_provider, editingService.registrar_status].filter(Boolean).join(' · ') || 'not registered yet'}
                  </span>
                ) : situation.showPower ? (
                  <>
                    <span className="rounded border border-border px-2 py-0.5">
                      Power: {serviceCapabilities(editingService).powerLive ? 'hypervisor' : 'record only'}
                    </span>
                    <span className="rounded border border-border px-2 py-0.5">
                      Console: {serviceCapabilities(editingService).consoleBound || isLaunchableConsoleUrl(editingService.web_console_url) ? 'saved' : 'Not saved'}
                    </span>
                  </>
                ) : (
                  <span className="rounded border border-border px-2 py-0.5">{situation.desk.label}</span>
                )}
              </div>
              <p className="mt-2 text-[13px] text-foreground">{situation.nextAction}</p>
              <details className="mt-2 text-[12px] text-muted-foreground">
                <summary className="cursor-pointer">Record identifiers</summary>
                <div className="mt-2 grid sm:grid-cols-2 gap-2 font-mono">
                  <p>Service {String(editingService.id || '')}</p>
                  <p>User {String(editingService.customer_user_id || editingService.user_id || 'none')}</p>
                  <p>Order {String(editingService.order_id || 'none')}</p>
                  <p>Created {editingService.created_at ? new Date(String(editingService.created_at)).toLocaleString('en-IN') : '—'}</p>
                  {editingService.location || editingService.order_region ? <p>Region {String(editingService.location || editingService.order_region)}</p> : null}
                  {situation.kind === 'domain' && editingService.registrar_message ? <p>Registrar note {String(editingService.registrar_message)}</p> : null}
                </div>
              </details>
            </div>

            <RecordOps
              entity="service"
              id={String(editingService.id)}
              label={`${String(editingService.plan_name || 'Service')} · ${hostLabel}`}
              customerEmail={String(editingService.customer_email || '')}
              userId={String(editingService.customer_user_id || editingService.user_id || '')}
              links={editingService.order_id ? [{ href: `/admin/orders/?q=${encodeURIComponent(String(editingService.order_id))}`, label: 'Order' }] : []}
            />

            {customerEditOpen || situation.needsCustomer ? (
            <div className="grid sm:grid-cols-[1fr_auto] gap-2 items-end">
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Customer email</label>
                <input
                  type="email"
                  value={String(editingService.customer_email || '')}
                  onChange={(e) => setEditingService({ ...editingService, customer_email: e.target.value })}
                  placeholder="customer@company.com"
                  className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px]"
                />
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  void (async () => {
                    setSaving(true);
                    const res = await adminFetch('attach-service-customer', {
                      serviceId: editingService.id,
                      email: editingService.customer_email,
                    });
                    const body = await res.json().catch(() => ({}));
                    setSaving(false);
                    if (!res.ok) {
                      showToast('error', (body as { error?: string }).error || 'Customer could not be attached');
                      return;
                    }
                    showToast('success', 'Customer attached to this server');
                    setCustomerEditOpen(false);
                    setEditingService({
                      ...editingService,
                      customer_email: (body as { customer_email?: string }).customer_email || editingService.customer_email,
                      user_id: (body as { user_id?: string }).user_id || editingService.user_id,
                      order_id: (body as { order_id?: string }).order_id || editingService.order_id,
                    });
                    void fetchServices({ quiet: true });
                  })();
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-md bg-primary text-primary-foreground text-[12px] font-medium disabled:opacity-50"
              >
                Attach customer
              </button>
            </div>
            ) : (
              <button type="button" onClick={() => setCustomerEditOpen(true)} className="text-[12px] text-muted-foreground underline">
                Change customer
              </button>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Status</label>
                <select value={(editingService.status as string) || 'active'} onChange={(e) => setEditingService({ ...editingService, status: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all">
                  <option value="active">Active</option><option value="suspended">Suspended</option><option value="provisioning">Provisioning</option><option value="stopped">Stopped</option><option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">{situation.kind === 'domain' ? 'Domain name' : 'Hostname (FQDN)'}</label>
                <input type="text" value={(editingService.hostname as string) || (editingService.domain as string) || ''} onChange={(e) => setEditingService({ ...editingService, hostname: e.target.value, domain: situation.kind === 'domain' ? e.target.value : editingService.domain })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all" />
              </div>
            </div>

            <details className="rounded-md border border-border p-3" open={Boolean(editingService.credential_pending) && situation.showHostLogin}>
              <summary className="cursor-pointer text-[12px] font-semibold uppercase tracking-wider">Lifecycle and dates</summary>
              <div className="mt-3 grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Provisioning Mode</label>
                  <select value={(editingService.provisioning_mode as string) || 'automated'} onChange={(e) => setEditingService({ ...editingService, provisioning_mode: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px]">
                    <option value="automated">Automated</option><option value="manual">Manual</option><option value="byo">BYO / External</option><option value="hybrid">Hybrid</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Setup Status</label>
                  <select value={(editingService.setup_status as string) || 'ready'} onChange={(e) => setEditingService({ ...editingService, setup_status: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px]">
                    <option value="ready">Ready</option>
                    <option value="awaiting_credentials">Awaiting Credentials</option>
                    <option value="awaiting_setup">Awaiting Setup</option>
                    <option value="pending_manual">Pending Manual Setup</option>
                    <option value="configuring">Configuring</option>
                    <option value="awaiting_ip">Awaiting IP Allocation</option>
                  </select>
                </div>
                <RenewalTermControls
                  renewalDate={editingService.renewal_date}
                  issuedAt={editingService.issued_at || editingService.created_at}
                  onChange={(iso) => setEditingService({ ...editingService, renewal_date: iso, next_renewal_at: iso })}
                />
                <div className="sm:col-span-2">
                  <IssuedAtEditor
                    createdAt={editingService.created_at}
                    issuedAt={editingService.issued_at || editingService.created_at}
                    onChange={(iso) => setEditingService({ ...editingService, issued_at: iso })}
                    saving={createdAtSaving}
                    onSave={() => {
                      void (async () => {
                        setCreatedAtSaving(true);
                        setCreatedAtMsg('');
                        const res = await adminFetch('update-record-issued-at', {
                          entity: 'service',
                          id: editingService.id,
                          issuedAt: editingService.issued_at || editingService.created_at,
                        });
                        const json = await res.json().catch(() => ({} as { error?: string; issued_at?: string; created_at?: string }));
                        setCreatedAtSaving(false);
                        if (!res.ok) {
                          setCreatedAtMsg(json.error || 'Issued date could not be saved');
                          return;
                        }
                        setCreatedAtMsg('Issued date saved. Created and activity log times stay unchanged.');
                        setEditingService({
                          ...editingService,
                          issued_at: json.issued_at || editingService.issued_at,
                          created_at: json.created_at || editingService.created_at,
                        });
                        void fetchServices({ quiet: true });
                        void loadServiceActivity(String(editingService.id || ''));
                      })();
                    }}
                  />
                  {createdAtMsg ? <p className="text-[12px] text-muted-foreground mt-1">{createdAtMsg}</p> : null}
                </div>
              </div>
            </details>

            {situation.kind === 'domain' ? (
              <p className="text-[12px]">
                <a href={`/admin/domains/?q=${encodeURIComponent(String(editingService.domain || editingService.hostname || ''))}`} className="underline">
                  Open domain operations for this name
                </a>
              </p>
            ) : !situation.showPower && situation.desk.adminHref !== '/admin/services/' ? (
              <p className="text-[12px]">
                <a href={situation.desk.adminHref} className="underline">
                  Open {situation.desk.label} operations
                </a>
              </p>
            ) : (
              <details className="rounded-md border border-border p-3" open={situation.hasIpv4 || situation.showOs}>
                <summary className="cursor-pointer text-[12px] font-semibold uppercase tracking-wider">Host record</summary>
                <div className="mt-3 grid sm:grid-cols-2 gap-4">
                  {situation.showOs ? (
                    <div>
                      <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">OS Template</label>
                      <input type="text" value={(editingService.os_template as string) || ''} onChange={(e) => setEditingService({ ...editingService, os_template: e.target.value })} placeholder="ubuntu-24.04" className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono" />
                    </div>
                  ) : null}
                  <div>
                    <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Static IPv4 (optional add-on)</label>
                    <input type="text" value={(editingService.ip_address as string) || ''} onChange={(e) => setEditingService({ ...editingService, ip_address: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all" />
                  </div>
                  <details className="sm:col-span-2" open={situation.hasIpv6 || situation.hasPanel}>
                    <summary className="cursor-pointer text-[12px] text-muted-foreground">Optional IPv6 and panel URL</summary>
                    <div className="mt-3 grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">IPv6 Address</label>
                        <input type="text" value={(editingService.ipv6_address as string) || ''} onChange={(e) => setEditingService({ ...editingService, ipv6_address: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono" />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Control Panel URL</label>
                        <input type="text" value={(editingService.control_panel_url as string) || ''} onChange={(e) => setEditingService({ ...editingService, control_panel_url: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all" />
                      </div>
                    </div>
                  </details>
                </div>
              </details>
            )}

            {situation.showHostLogin ? (
            <details className="rounded-md border border-border p-3" open={Boolean(editingService.credential_pending) || credentialsRevealed}>
              <summary className="cursor-pointer text-[12px] font-semibold uppercase tracking-wider">Connection credentials and notes</summary>
              <p className="text-[12px] text-muted-foreground mt-3 mb-3">
                {revealLoading
                  ? 'Loading stored credentials for this service…'
                  : credentialsRevealed
                    ? 'Stored credentials loaded for this service only. List and search never include passwords.'
                    : 'Passwords are not in the list payload. Reveal is staff-only and audited. You can still type new credentials to deliver.'}
              {canReveal && !credentialsRevealed ? (
                <button
                  type="button"
                  disabled={revealLoading}
                  onClick={() => void revealCredentials()}
                  className="mb-3 rounded-md border border-border px-2.5 py-1 text-[12px] hover:bg-muted/40"
                >
                  {revealLoading ? 'Revealing…' : 'Reveal stored credentials'}
                </button>
              ) : null}
              </p>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">{situation.showPower ? 'SSH/RDP Username' : 'Panel or service username'}</label>
                  <input type="text" value={(editingService.username as string) || ''} onChange={(e) => setEditingService({ ...editingService, username: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all" placeholder="root" />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">{situation.showPower ? 'SSH/RDP Password' : 'Panel or service password'}</label>
                  <input type="text" value={(editingService.password as string) || ''} onChange={(e) => setEditingService({ ...editingService, password: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all" />
                </div>
                {situation.showPower ? (
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">SSH/RDP Port</label>
                  <input type="number" value={(editingService.ssh_port as number) || ''} onChange={(e) => setEditingService({ ...editingService, ssh_port: parseInt(e.target.value) || 22 })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all" placeholder="22" />
                </div>
                ) : null}
                {situation.showPower ? (
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Web Console URL</label>
                  <input type="text" value={(editingService.web_console_url as string) || ''} onChange={(e) => setEditingService({ ...editingService, web_console_url: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all" placeholder="https://lab.elsxglobal.com/guacamole/#/client/..." />
                </div>
                ) : null}
                {situation.showPower ? (
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Guacamole / Console Username</label>
                  <input type="text" autoComplete="off" value={(editingService.console_username as string) || ''} onChange={(e) => setEditingService({ ...editingService, console_username: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all" />
                </div>
                ) : null}
                {situation.showPower ? (
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Guacamole / Console Password</label>
                  <input type="text" autoComplete="off" value={(editingService.console_password as string) || ''} onChange={(e) => setEditingService({ ...editingService, console_password: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all" />
                </div>
                ) : null}
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">Manual Setup / Operations Notes</label>
                  <textarea rows={2} value={(editingService.manual_setup_notes as string) || ''} onChange={(e) => setEditingService({ ...editingService, manual_setup_notes: e.target.value })} className="w-full bg-background border border-border rounded-md px-3 py-1.5 text-[12px]" />
                </div>
              </div>
            </details>
            ) : null}

            <details className="rounded-md border border-border p-3">
              <summary className="cursor-pointer text-[12px] font-semibold uppercase tracking-wider">Service activity</summary>
              <p className="text-[11px] text-muted-foreground mt-2 mb-2">These timestamps are when staff saved the action. Correcting the commercial created date does not rewrite this log.</p>
              {serviceActivity.length === 0 ? (
                <p className="text-[12px] text-muted-foreground">No staff activity recorded for this server yet.</p>
              ) : (
                <ul className="space-y-1.5 max-h-40 overflow-y-auto">
                  {serviceActivity.map((row) => (
                    <li key={String(row.id)} className="text-[12px] text-muted-foreground">
                      <span className="font-mono">{row.created_at ? new Date(String(row.created_at)).toLocaleString('en-IN') : '—'}</span>
                      {' · '}
                      <span className="text-foreground">{String(row.type || 'event')}</span>
                      {' · '}
                      {String(row.description || '')}
                    </li>
                  ))}
                </ul>
              )}
            </details>

            {(/domain registration$/i.test(String(editingService.plan_name || '')) || String(editingService.tier || '') === 'domain') && (
              <div className="mt-4 pt-4 border-t border-border/50 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    void (async () => {
                      setSaving(true);
                      const res = await adminFetch('register-domain', { serviceId: editingService.id });
                      const body = await res.json().catch(() => ({}));
                      setSaving(false);
                      if (!res.ok) {
                        showToast('error', (body as { error?: string }).error || 'Domain registration did not complete');
                        return;
                      }
                      showToast('success', (body as { message?: string }).message || 'Domain registered');
                      void fetchServices();
                    })();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-muted text-[12px] font-medium"
                >
                  Register domain
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    void (async () => {
                      setSaving(true);
                      const res = await adminFetch('sync-domain', { serviceId: editingService.id });
                      const body = await res.json().catch(() => ({}));
                      setSaving(false);
                      if (!res.ok) {
                        showToast('error', (body as { error?: string }).error || 'Registrar sync did not complete');
                        return;
                      }
                      showToast('success', (body as { message?: string }).message || 'Synced from registrar');
                      void fetchServices();
                    })();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-muted text-[12px] font-medium"
                >
                  Sync from registrar
                </button>
              </div>
            )}

            <div className="mt-4 pt-4 border-t border-border/50 flex flex-wrap justify-end gap-2">
              {situation.showHostLogin ? (
              <button
                onClick={deliverCredentials}
                disabled={saving}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-md bg-emerald-600 text-white text-[12px] font-medium hover:bg-emerald-600/90 disabled:opacity-50 transition-colors"
                title="Marks ready, emails + notifies customer. A console URL is stored only when a session is bound."
              >
                {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <KeyRound className="h-3 w-3" />} Deliver credentials
              </button>
              ) : null}
              <button onClick={saveServiceEdit} disabled={saving} className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-md bg-primary text-primary-foreground text-[12px] font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors min-w-[120px]">
                {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />} Save Changes
              </button>
            </div>
          </div>
        </div>
        );
      })() : loadError && services.length === 0 ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-[13px] text-red-400 flex items-center justify-between gap-2">
          <span>{loadError}</span>
          <button type="button" className="underline" onClick={() => void fetchServices()}>Retry</button>
        </div>
      ) : (
        <>
        {loadError ? (
          <div className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-[13px] text-red-400 flex items-center justify-between gap-2">
            <span>{loadError}</span>
            <button type="button" className="underline" onClick={() => void fetchServices()}>Retry</button>
          </div>
        ) : null}
        {services.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/50 p-12 text-center bg-muted/5"><Server className="h-8 w-8 text-muted-foreground/30 mx-auto mb-3" /><p className="text-[13px] text-muted-foreground">No instances provisioned yet. Click &quot;Provision Manual Server / Service&quot; above or approve an order.</p></div>
      ) : (
        <>
        <DeskToolbar
          desk={desk}
          query={serviceQuery}
          onQuery={setServiceQuery}
          placeholder="Search email, hostname, IP, order, user, OS, region"
          status={serviceStatus}
          onStatus={setServiceStatus}
          statuses={[
            { value: 'needs_customer', label: 'Needs customer' }, 'active', 'pending_provisioning', 'provisioning',
            'awaiting_credentials', 'awaiting_setup', 'awaiting_ip', 'stopped', 'suspended', 'cancelled',
          ]}
          presets={[
            { label: 'All' },
            { label: 'Active', status: 'active' },
            { label: 'Waiting for setup', filters: { facets: { stage: 'waiting' } } },
            { label: 'Renewing in 7 days', filters: { facets: { renewal: '7' }, sort: 'renewal', dir: 'asc' } },
            { label: 'Past renewal', filters: { facets: { renewal: 'overdue' }, sort: 'renewal', dir: 'asc' } },
            { label: 'Suspended', status: 'suspended' },
            { label: 'Flagged', filters: { facets: { tag: '__flagged' } } },
          ]}
        />
        <BulkBar count={selection.ids.length} onClear={selection.clear} busy={bulkBusy}>
          <button type="button" className={btn} onClick={() => void bulkService('Mark active', 'update-service', (id) => ({ serviceId: id, status: 'active' }))}>Mark active</button>
          <button type="button" className={btn} onClick={() => void bulkService('Suspend', 'admin-service-power', (id) => ({ serviceId: id, command: 'suspend' }))}>Suspend</button>
          <button type="button" className={btn} onClick={() => void bulkService('Extend renewal 7 days', 'update-service', (id) => {
            const s = services.find((x) => String(x.id) === id) || {};
            const base = Math.max(Date.now(), renewsAt(s) || 0);
            const next = new Date(base + 7 * DAY_MS).toISOString();
            return { serviceId: id, renewal_date: next, next_renewal_at: next };
          })}>Extend 7 days</button>
          <button type="button" className={btn} onClick={() => desk.exportCsv(services.filter((s) => selection.has(String(s.id))))}>Export selected</button>
        </BulkBar>
        <div className="rounded-lg bg-background border border-border shadow-sm overflow-hidden animate-fade-in">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border/50 bg-muted/20 text-[10px] text-muted-foreground uppercase tracking-wider">
                  <th className="px-3 py-2 w-8"><SelectAll all={desk.visible.map((s) => String(s.id))} ids={selection.ids} onChange={selection.set} /></th>
                  <th className="px-4 py-2 font-medium">Instance</th>
                  <th className="px-4 py-2 font-medium">Customer</th>
                  <th className="px-4 py-2 font-medium">Network &amp; Mode</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium">Renewal</th>
                  <th className="px-4 py-2 font-medium text-right">Created</th>
                  <th className="px-4 py-2 font-medium text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="text-[12px]">
                {desk.filtered.length === 0 && (
                  <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">No service matches these filters.</td></tr>
                )}
                {desk.visible.map((service) => {
                  const id = service.id as string;
                  const mode = (service.provisioning_mode as string) || 'automated';
                  const caps = serviceCapabilities(service);
                  const situation = serviceDeskSituation(service);
                  const pending = ['pending_provisioning', 'provisioning', 'pending'].includes(String(service.status || ''));
                  return (
                    <tr key={id} className="border-b border-border/30 hover:bg-muted/10 transition-colors last:border-0">
                      <td className="px-3 py-2.5">
                        <input type="checkbox" aria-label={`Select ${String(service.plan_name || id)}`} checked={selection.has(id)} onChange={() => selection.toggle(id)} />
                      </td>
                      <td className="px-4 py-2.5">
                        <button type="button" onClick={() => { void openService(service); }} className="text-left">
                          <p className="font-medium text-foreground hover:underline">{service.plan_name as string}</p>
                          <p className="text-[11px] text-muted-foreground font-mono">
                            {situation.desk.label} · {(service.hostname as string) || (service.domain as string) || 'Name not saved'}
                          </p>
                          {situation.showOs && (service.os_template || service.order_os) ? (
                            <p className="text-[10px] text-muted-foreground">{String(service.os_template || service.order_os || '')}</p>
                          ) : null}
                        </button>
                        <RecordTags meta={meta.get(id)} />
                      </td>
                      <td className="px-4 py-2.5">
                        {String(service.customer_email || '').includes('@') ? (
                          <Link
                            href={`/admin/users/?q=${encodeURIComponent(String(service.customer_email))}`}
                            className="text-foreground hover:underline"
                          >
                            {String(service.customer_email)}
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => { void openService(service); }}
                            className="text-left text-amber-400 hover:underline"
                          >
                            {service.customer_user_id || service.user_id ? 'Account email unresolved — attach' : 'No customer attached — attach'}
                          </button>
                        )}
                        <p className="text-[10px] font-mono text-muted-foreground truncate max-w-[180px]" title={String(service.customer_user_id || service.user_id || '')}>
                          {String(service.customer_user_id || service.user_id || 'no user id')}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-muted-foreground">
                        <div>{situation.showPower ? ((service.ip_address as string) || '—') : situation.desk.label}</div>
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-muted text-[9px] uppercase tracking-wider font-sans">
                          {mode}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${svcStatusColors[service.status as string] || svcStatusColors.active}`}>
                          {service.status as string}
                        </span>
                        <p className="text-[10px] text-muted-foreground mt-1">
                          {service.credential_pending
                            ? 'Credentials pending'
                            : service.credential_delivered
                              ? 'Credentials delivered'
                              : String(service.credential_label || '')}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        {Number.isNaN(renewsAt(service)) ? '—' : (
                          <>
                            {new Date(renewsAt(service)).toLocaleDateString()}
                            <span className={`block text-[10px] ${renewsAt(service) < Date.now() ? 'text-red-500' : renewsAt(service) - Date.now() < 7 * DAY_MS ? 'text-amber-500' : ''}`}>{relativeTime(new Date(renewsAt(service)).toISOString())}</span>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right text-muted-foreground whitespace-nowrap">
                        {new Date(service.created_at as string).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-center gap-1">
                          <button onClick={() => { void openService(service); }} className="p-1 rounded bg-muted/50 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors" title="Configure &amp; Edit Credentials">
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          {situation.showPower ? (
                            <>
                          <button onClick={() => handleServicePower(id, 'start')} disabled={pending || actionLoading === `start-${id}`} className="p-1 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 transition-colors disabled:opacity-40" title={caps.powerLive ? 'Start on hypervisor' : 'Record start — machine is not contacted'}>
                            {actionLoading === `start-${id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                          </button>
                          <button onClick={() => handleServicePower(id, 'restart')} disabled={pending || actionLoading === `restart-${id}`} className="p-1 rounded bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 transition-colors disabled:opacity-40" title={caps.powerLive ? 'Reboot on hypervisor' : 'Record reboot — machine is not contacted'}>
                            {actionLoading === `restart-${id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCw className="h-3.5 w-3.5" />}
                          </button>
                          <button onClick={() => handleServicePower(id, 'snapshot')} disabled={pending || actionLoading === `snapshot-${id}`} className="p-1 rounded bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 transition-colors disabled:opacity-40" title={caps.powerLive ? 'Snapshot on hypervisor' : 'Record snapshot request — no hypervisor snapshot'}>
                            {actionLoading === `snapshot-${id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                          </button>
                          <button onClick={() => handleTriggerProvision(id)} disabled={caps.staffManaged || actionLoading === `prov-${id}`} className="p-1 rounded bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 transition-colors disabled:opacity-40" title={caps.staffManaged ? 'Manual fulfillment — deliver credentials instead' : 'Trigger Auto-Provisioning'}>
                            {actionLoading === `prov-${id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
                          </button>
                            </>
                          ) : null}
                          <div className="inline-flex items-center border-l border-border/50 pl-1 ml-1">
                            {service.status === 'active' ? (
                              <button onClick={() => handleServicePower(id, 'suspend')} disabled={actionLoading === `suspend-${id}`} className="p-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-600 transition-colors" title="Suspend">
                                {actionLoading === `suspend-${id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Pause className="h-3.5 w-3.5" />}
                              </button>
                            ) : (
                              <button onClick={() => updateService(id, { status: 'active' })} disabled={actionLoading === id} className="p-1 rounded bg-green-500/10 hover:bg-green-500/20 text-green-600 transition-colors" title="Mark Active">
                                {actionLoading === id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <DeskPager desk={desk} />
        </div>
        </>
      )}
        </>
      )}
    </div>
  );
}

// ─── USERS ───────────────────────────────────────────────────
export function UsersTab({
  users: initialUsers,
  showToast,
  onRefresh,
  canSuspend = true,
  canCreate = false,
  canWrite = false,
  canReset = false,
}: {
  users: Record<string, unknown>[];
  showToast?: (t: 'success' | 'error', m: string) => void;
  onRefresh?: () => void;
  canSuspend?: boolean;
  canCreate?: boolean;
  canWrite?: boolean;
  canReset?: boolean;
}) {
  const [usersList, setUsersList] = useState(initialUsers);
  const [listLoading, setListLoading] = useState(initialUsers.length === 0);
  const [listError, setListError] = useState<string | null>(null);
  const [listMeta, setListMeta] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const debouncedSearch = useDebouncedValue(searchQuery, 280);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [detailUserId, setDetailUserId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    user: Record<string, unknown>;
    orders: Record<string, unknown>[];
    services: Record<string, unknown>[];
    invoices: Record<string, unknown>[];
    tickets: Record<string, unknown>[];
    credit_notes?: Record<string, unknown>[];
    organizations?: Record<string, unknown>[];
    iam_bindings?: Record<string, unknown>[];
    reseller_links?: Record<string, unknown>[];
    order_tree?: Record<string, unknown>[];
    licenses?: Record<string, unknown>[];
    retainers?: Record<string, unknown>[];
    wallet?: Record<string, unknown> | null;
    seats_held?: Record<string, unknown>[];
    seats_granted?: Record<string, unknown>[];
    activity?: Record<string, unknown>[];
  } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editCompany, setEditCompany] = useState('');
  const [editCountry, setEditCountry] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [seatUserId, setSeatUserId] = useState('');
  const [seatRole, setSeatRole] = useState('viewer');

  const loadUsers = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    const res = await adminFetch('list-users', { q: debouncedSearch, status: statusFilter });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setListError((body as { error?: string }).error || `Failed to load users (${res.status})`);
      setListLoading(false);
      return;
    }
    const rows = (body as { users?: Record<string, unknown>[] }).users || [];
    setUsersList(rows);
    const meta = (body as { meta?: { source?: string; warning?: string | null; count?: number } }).meta;
    if (meta?.warning) setListMeta(meta.warning);
    else if (meta?.source) setListMeta(`${meta.count ?? rows.length} accounts · source ${meta.source}`);
    else setListMeta(`${rows.length} accounts`);
    setListLoading(false);
  }, [debouncedSearch, statusFilter]);

  useEffect(() => {
    const { q, user } = deskQueryFromLocation();
    if (q) setSearchQuery(q);
    if (user) setDetailUserId(user);
    const status = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('status') : '';
    if (status) setStatusFilter(status);
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (initialUsers.length > 0 && !debouncedSearch && statusFilter === 'all') {
      setUsersList(initialUsers);
      setListLoading(false);
    }
  }, [initialUsers, debouncedSearch, statusFilter]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q');
    const user = params.get('user');
    if (q) setSearchQuery(q);
    if (user) void openDetail(user);
    // Open the deep-linked customer once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toast = (type: 'success' | 'error', message: string) => {
    if (showToast) showToast(type, message);
    else if (type === 'error') alert(message);
  };

  const openDetail = async (userId: string) => {
    setDetailUserId(userId);
    setDetailLoading(true);
    setDetail(null);
    const res = await adminFetch('get-user-detail', { userId });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast('error', body.error || 'Failed to load user');
      setDetailUserId(null);
    } else {
      setDetail(body);
      const meta = (body.user?.user_metadata || {}) as Record<string, unknown>;
      const profile = (body.profile || {}) as Record<string, unknown>;
      setEditName(String(profile.display_name || meta.display_name || meta.full_name || body.user?.full_name || ''));
      setEditPhone(String(profile.phone || meta.phone || ''));
      setEditCompany(String(profile.company || meta.company || ''));
      setEditCountry(String(profile.country || meta.country || ''));
      setDeleteConfirm('');
      setSeatUserId('');
    }
    setDetailLoading(false);
  };

  const handleToggleSuspend = async (row: Record<string, unknown>) => {
    const userId = String(row.user_id || '');
    const nextLabel = row.is_suspended ? 'reactivate' : 'suspend';
    if (!window.confirm(`Confirm ${nextLabel} for ${String(row.email || userId)}?`)) return;
    setActionLoading(userId);
    const action = row.is_suspended ? 'unsuspend-user' : 'suspend-user';
    const res = await adminFetch(action, { userId });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast('error', body.error || 'Suspend update failed');
    } else {
      const next = !row.is_suspended;
      setUsersList((prev) =>
        prev.map((u) => (u.user_id === userId ? { ...u, is_suspended: next } : u))
      );
      if (detail?.user?.user_id === userId) {
        setDetail({ ...detail, user: { ...detail.user, is_suspended: next } });
      }
      toast('success', next ? 'User suspended' : 'User reactivated');
      onRefresh?.();
    }
    setActionLoading(null);
  };

  const handlePasswordReset = async (email: string, userId: string) => {
    if (!window.confirm(`Send a password reset for ${email || userId}?`)) return;
    setActionLoading(`reset-${userId}`);
    const res = await adminFetch('send-password-reset', { userId, email });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) toast('error', body.error || 'Reset failed');
    else toast('success', body.message || `Password reset initiated for ${email}`);
    setActionLoading(null);
  };

  const handleForceLogout = async (userId: string) => {
    if (!window.confirm('Revoke every session for this account?')) return;
    setActionLoading(`logout-${userId}`);
    const res = await adminFetch('force-logout-user', { userId });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) toast('error', body.error || 'Force logout failed');
    else toast('success', 'All sessions revoked');
    setActionLoading(null);
  };

  const handleInvite = async (event: { preventDefault(): void }) => {
    event.preventDefault();
    const email = inviteEmail.trim().toLowerCase();
    if (!email) return;
    setInviteBusy(true);
    const res = await adminFetch('create-customer-user', { email });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast('error', body.error || 'Customer invite failed');
    } else {
      toast('success', body.message || 'Customer invite created');
      setInviteEmail('');
      void loadUsers();
      onRefresh?.();
    }
    setInviteBusy(false);
  };

  const handleSaveProfile = async () => {
    if (!detail?.user?.user_id) return;
    setActionLoading(`edit-${detail.user.user_id}`);
    const res = await adminFetch('update-customer-user', {
      userId: detail.user.user_id,
      fullName: editName,
      phone: editPhone,
      company: editCompany,
      country: editCountry,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) toast('error', body.error || 'Profile update failed');
    else {
      toast('success', 'Customer profile saved');
      void openDetail(String(detail.user.user_id));
    }
    setActionLoading(null);
  };

  const handleConfirmEmail = async () => {
    if (!detail?.user?.user_id) return;
    const res = await adminFetch('update-customer-user', { userId: detail.user.user_id, confirmEmail: true });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) toast('error', body.error || 'Could not confirm email');
    else {
      toast('success', 'Email marked confirmed');
      void openDetail(String(detail.user.user_id));
      void loadUsers();
    }
  };

  const handleDelete = async () => {
    if (!detail?.user?.user_id) return;
    const res = await adminFetch('delete-customer-user', {
      userId: detail.user.user_id,
      confirmEmail: deleteConfirm,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) toast('error', body.error || 'Delete failed');
    else {
      toast('success', 'Customer account deleted');
      setDetailUserId(null);
      void loadUsers();
      onRefresh?.();
    }
  };

  const handleAssignSeat = async () => {
    if (!detail?.user?.user_id || !seatUserId.trim()) return;
    const seatKey = seatUserId.trim();
    const res = await adminFetch('assign-user-seat', {
      ownerId: detail.user.user_id,
      ...(seatKey.includes('@') ? { seatEmail: seatKey } : { seatUserId: seatKey }),
      role: seatRole,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) toast('error', body.error || 'Seat assign failed');
    else {
      toast('success', 'Seat assigned');
      setSeatUserId('');
      void openDetail(String(detail.user.user_id));
    }
  };

  const handleRevokeSeat = async (bindingId: string) => {
    if (!window.confirm('Revoke this company seat?')) return;
    const res = await adminFetch('revoke-user-seat', { bindingId });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) toast('error', body.error || 'Seat revoke failed');
    else {
      toast('success', 'Seat revoked');
      if (detail?.user?.user_id) void openDetail(String(detail.user.user_id));
    }
  };

  const handleBulkSuspend = async () => {
    if (!selectedIds.length) return;
    if (!window.confirm(`Suspend ${selectedIds.length} selected account(s)?`)) return;
    const res = await adminFetch('bulk-suspend-users', { userIds: selectedIds });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast('error', (body as { error?: string }).error || 'Bulk suspend failed');
      return;
    }
    toast('success', `Suspended ${(body as { updated?: number }).updated ?? selectedIds.length} account(s)`);
    setSelectedIds([]);
    void loadUsers();
    onRefresh?.();
  };

  const meta = useRecordMeta('user');
  const [bulkBusy, setBulkBusy] = useState(false);
  const bulkUsers = async (label: string, action: string) => {
    if (!window.confirm(`${label} for ${selectedIds.length} account(s)?`)) return;
    setBulkBusy(true);
    const r = await runEach(selectedIds, async (id) => (await opsCall(action, { userId: id })).ok);
    setBulkBusy(false);
    toast(r.failed ? 'error' : 'success', `${label}: ${r.done} done${r.failed ? `, ${r.failed} failed` : ''}`);
    setSelectedIds([]);
    void loadUsers();
  };

  const filteredUsers = usersList
    .filter((u) => {
      const hay = `${u.email || ''} ${u.user_id || ''} ${u.full_name || ''} ${u.phone || ''}`.toLowerCase();
      if (searchQuery && !hay.includes(searchQuery.toLowerCase())) return false;
      if (statusFilter === 'suspended' && !u.is_suspended) return false;
      if (statusFilter === 'unverified' && u.email_confirmed_at) return false;
      if (statusFilter === 'active' && u.is_suspended) return false;
      return true;
    })
    .slice()
    .sort((a, b) => {
      return new Date(String(b.created_at || 0)).getTime() - new Date(String(a.created_at || 0)).getTime();
    });
  const instances = (u: Row) => Number(u.active_services || u.services || 0);
  const desk = useDesk(filteredUsers, {
    desk: 'users',
    date: (u) => u.created_at,
    dateLabel: 'Joined',
    amount: (u) => u.total_spent,
    amountLabel: 'Spend',
    facets: [
      {
        key: 'segment', label: 'Segment', value: (u) => u.total_spent,
        options: [
          { value: 'paying', label: 'Paying customers' }, { value: 'none', label: 'No purchases' },
          { value: 'services', label: 'Has active services' }, { value: 'tickets', label: 'Has open tickets' },
        ],
        match: (u, v) => v === 'paying' ? Number(u.total_spent) > 0 : v === 'none' ? !(Number(u.orders) > 0) : v === 'services' ? instances(u) > 0 : Number(u.open_tickets) > 0,
      },
      {
        key: 'login', label: 'Last login', value: (u) => u.last_sign_in_at,
        options: [
          { value: '7', label: 'Within 7 days' }, { value: '30', label: 'Within 30 days' },
          { value: 'dormant', label: 'Inactive 90+ days' }, { value: 'never', label: 'Never signed in' },
        ],
        match: (u, v) => {
          const t = toTime(u.last_sign_in_at);
          if (v === 'never') return Number.isNaN(t);
          if (Number.isNaN(t)) return false;
          const age = Date.now() - t;
          return v === 'dormant' ? age > 90 * DAY_MS : age <= Number(v) * DAY_MS;
        },
      },
      metaFacet<Row>(meta, (u) => u.user_id),
    ],
    sorts: [
      { key: 'joined', label: 'Joined', value: (u) => toTime(u.created_at) },
      { key: 'login', label: 'Last login', value: (u) => toTime(u.last_sign_in_at) },
      { key: 'spent', label: 'Spend', value: (u) => Number(u.total_spent) || 0 },
      { key: 'orders', label: 'Orders', value: (u) => Number(u.orders) || 0 },
      { key: 'services', label: 'Services', value: instances },
      { key: 'email', label: 'Email', value: (u) => u.email, dir: 'asc' },
    ],
    columns: [
      { label: 'User ID', value: (u) => u.user_id },
      { label: 'Email', value: (u) => u.email },
      { label: 'Name', value: (u) => u.full_name },
      { label: 'Phone', value: (u) => u.phone },
      { label: 'Verified', value: (u) => (u.email_confirmed_at ? 'yes' : 'no') },
      { label: 'Suspended', value: (u) => (u.is_suspended ? 'yes' : 'no') },
      { label: 'Joined', value: (u) => u.created_at },
      { label: 'Last login', value: (u) => u.last_sign_in_at },
      { label: 'Orders', value: (u) => u.orders },
      { label: 'Spend', value: (u) => u.total_spent },
      { label: 'Services', value: instances },
      { label: 'Open tickets', value: (u) => u.open_tickets },
    ],
  });

  return (
    <div className="space-y-4 relative">
      <ConsolePageHeader
        title="Users"
        description="Invite a customer, inspect the account tree, suspend access, and send a password reset. Invite delivery depends on Auth SMTP."
        breadcrumbs={[{ href: '/admin/overview/', label: 'Admin' }, { label: 'Users' }]}
        metrics={[
          { label: 'Accounts', value: usersList.length },
          { label: 'Suspended', value: usersList.filter((u) => u.is_suspended).length, tone: 'warn' },
          { label: 'Unverified', value: usersList.filter((u) => !u.email_confirmed_at).length },
        ]}
        actions={
          <button
            type="button"
            onClick={() => { void loadUsers(); onRefresh?.(); }}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-[12px] hover:bg-muted/40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${listLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      />
      {listMeta && <p className="text-[11px] text-muted-foreground font-mono">{listMeta}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        {canCreate ? (
          <form onSubmit={(e) => void handleInvite(e)} className="flex flex-wrap items-center gap-2">
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Invite customer email"
              className="w-64 rounded-md border border-border bg-background px-3 py-1.5 text-[13px]"
              required
            />
            <button
              type="submit"
              disabled={inviteBusy}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-[12px] font-medium text-primary-foreground disabled:opacity-50"
            >
              {inviteBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Invite customer
            </button>
          </form>
        ) : (
          <p className="text-[12px] text-muted-foreground">Customer invites need a master or IAM write role.</p>
        )}
        {canWrite ? (
          <Link href={detailUserId ? `/admin/onboarding/?user=${encodeURIComponent(detailUserId)}` : '/admin/onboarding/'} className="text-[12px] underline text-muted-foreground">
            Correct identity
          </Link>
        ) : null}
      </div>

      <DeskToolbar
        desk={desk}
        query={searchQuery}
        onQuery={setSearchQuery}
        placeholder="Search email, name, phone, or user id"
        status={statusFilter}
        onStatus={setStatusFilter}
        statusLabel="All accounts"
        statuses={[{ value: 'active', label: 'Active' }, { value: 'suspended', label: 'Suspended' }, { value: 'unverified', label: 'Unverified' }]}
        presets={[
          { label: 'All' },
          { label: 'Paying', filters: { facets: { segment: 'paying' }, sort: 'spent' } },
          { label: 'New this week', filters: { range: '7d' } },
          { label: 'No purchases', filters: { facets: { segment: 'none' } } },
          { label: 'Dormant', filters: { facets: { login: 'dormant' } } },
          { label: 'Suspended', status: 'suspended' },
          { label: 'Flagged', filters: { facets: { tag: '__flagged' } } },
        ]}
      />
      <BulkBar count={selectedIds.length} onClear={() => setSelectedIds([])} busy={bulkBusy}>
        {canSuspend ? (
          <>
            <button type="button" className={btn} onClick={() => void handleBulkSuspend()}>Suspend</button>
            <button type="button" className={btn} onClick={() => void bulkUsers('Reactivate', 'unsuspend-user')}>Reactivate</button>
            <button type="button" className={btn} onClick={() => void bulkUsers('Sign out everywhere', 'force-logout-user')}>Sign out everywhere</button>
          </>
        ) : null}
        <button type="button" className={btn} onClick={() => desk.exportCsv(usersList.filter((u) => selectedIds.includes(String(u.user_id))))}>Export selected</button>
      </BulkBar>

      {listError && (
        <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-400 flex items-center justify-between gap-2">
          <span>{listError}</span>
          <button type="button" className="underline" onClick={() => void loadUsers()}>
            Retry
          </button>
        </div>
      )}

      {listLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : desk.filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/50 p-12 text-center bg-muted/5">
          <Users className="h-8 w-8 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-[13px] text-muted-foreground">
            {usersList.length === 0 ? 'No registered users found.' : 'No accounts match this filter.'}
          </p>
          <p className="text-[11px] text-muted-foreground mt-2">
            {usersList.length === 0
              ? 'Invite a customer, or check Auth if accounts should already exist.'
              : 'Clear search or status to see the full directory.'}
          </p>
        </div>
      ) : (
        <div className="rounded-lg bg-background border border-border shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border/50 bg-muted/20 text-[10px] text-muted-foreground uppercase tracking-wider">
                  <th className="px-4 py-2 font-medium">
                    <SelectAll all={desk.visible.map((u) => String(u.user_id))} ids={selectedIds} onChange={setSelectedIds} />
                  </th>
                  <th className="px-4 py-2 font-medium">User</th>
                  <th className="px-4 py-2 font-medium">Activity</th>
                  <th className="px-4 py-2 font-medium text-right">Usage</th>
                  <th className="px-4 py-2 font-medium text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="text-[12px]">
                {desk.visible.map((userRow, i) => (
                  <tr
                    key={(userRow.user_id as string) || i}
                    className="border-b border-border/30 hover:bg-muted/10 transition-colors last:border-0"
                  >
                    <td className="px-4 py-2.5">
                      <input
                        type="checkbox"
                        aria-label={`Select ${String(userRow.email || userRow.user_id)}`}
                        checked={selectedIds.includes(String(userRow.user_id))}
                        onChange={(e) => {
                          const id = String(userRow.user_id);
                          setSelectedIds((prev) => (e.target.checked ? [...prev, id] : prev.filter((x) => x !== id)));
                        }}
                      />
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => openDetail(String(userRow.user_id))}
                        className="text-left hover:underline"
                      >
                        <p className="font-medium text-foreground">{(userRow.email as string) || '—'}</p>
                      </button>
                      <p className="text-[11px] text-muted-foreground">
                        {userRow.email_confirmed_at ? 'Verified' : 'Unverified'}
                        {userRow.is_suspended ? ' · Suspended' : ''}
                      </p>
                      <RecordTags meta={meta.get(String(userRow.user_id))} />
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      <p>
                        Joined:{' '}
                        {userRow.created_at
                          ? new Date(userRow.created_at as string).toLocaleDateString()
                          : '—'}
                      </p>
                      <p className="text-[11px]">
                        Last login:{' '}
                        {userRow.last_sign_in_at
                          ? new Date(userRow.last_sign_in_at as string).toLocaleDateString()
                          : '—'}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <p className="font-medium text-foreground">
                        {(userRow.orders as number) || 0} orders · Rs{' '}
                        {Number(userRow.total_spent || 0).toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {(userRow.active_services as number) || (userRow.services as number) || 0}{' '}
                        instances · {(userRow.open_tickets as number) || 0} tickets
                      </p>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-center gap-1 flex-wrap">
                        <button
                          type="button"
                          onClick={() => openDetail(String(userRow.user_id))}
                          className="px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wider bg-muted text-foreground hover:bg-muted/80"
                        >
                          Detail
                        </button>
                        {canSuspend ? (
                        <button
                          type="button"
                          onClick={() => handleToggleSuspend(userRow)}
                          disabled={actionLoading === userRow.user_id}
                          className={`px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wider transition-colors ${
                            userRow.is_suspended
                              ? 'bg-green-500/10 text-green-600 hover:bg-green-500/20'
                              : 'bg-amber-500/10 text-amber-600 hover:bg-amber-500/20'
                          }`}
                        >
                          {actionLoading === userRow.user_id ? (
                            <Loader2 className="h-3 w-3 animate-spin mx-auto" />
                          ) : userRow.is_suspended ? (
                            'Activate'
                          ) : (
                            'Suspend'
                          )}
                        </button>
                        ) : null}
                        {canReset ? (
                        <button
                          type="button"
                          onClick={() =>
                            handlePasswordReset(String(userRow.email || ''), String(userRow.user_id))
                          }
                          disabled={actionLoading === `reset-${userRow.user_id}`}
                          className="px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wider bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 transition-colors"
                        >
                          {actionLoading === `reset-${userRow.user_id}` ? (
                            <Loader2 className="h-3 w-3 animate-spin mx-auto" />
                          ) : (
                            'Reset'
                          )}
                        </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DeskPager desk={desk} />
        </div>
      )}

      {detailUserId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={() => setDetailUserId(null)}>
          <div
            className="w-full max-w-2xl h-full bg-background border-l border-border shadow-2xl overflow-y-auto p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Customer detail</h2>
                <p className="text-xs text-muted-foreground font-mono">{detailUserId}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailUserId(null)}
                className="p-1.5 rounded-md hover:bg-muted"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            {detailLoading || !detail ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : (
              <>
                <RecordOps
                  entity="user"
                  id={detailUserId}
                  label={String(detail.user.email || detailUserId)}
                  customerEmail={String(detail.user.email || '')}
                  userId={detailUserId}
                  links={[
                    { href: `/admin/orders/?q=${encodeURIComponent(detailUserId)}`, label: 'Orders' },
                    { href: `/admin/services/?q=${encodeURIComponent(detailUserId)}`, label: 'Services' },
                    { href: `/admin/invoices/?q=${encodeURIComponent(String(detail.user.email || detailUserId))}`, label: 'Invoices' },
                    { href: `/admin/tickets/?q=${encodeURIComponent(String(detail.user.email || detailUserId))}`, label: 'Tickets' },
                  ]}
                />
                <div className="rounded-lg border border-border p-3 space-y-1">
                  <p className="font-medium">{String(detail.user.email || '—')}</p>
                  <p className="text-[11px]">
                    <a href="/admin/staff/" className="underline">Staff role changes live on the staff roster</a>
                    {' · '}
                    <a href="/admin/iam/" className="underline">Org and PAM live on Identity</a>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {detail.user.is_suspended ? 'Suspended' : 'Active'} · Joined{' '}
                    {detail.user.created_at
                      ? new Date(String(detail.user.created_at)).toLocaleString()
                      : '—'}
                    {' · '}
                    Last login{' '}
                    {detail.user.last_sign_in_at
                      ? new Date(String(detail.user.last_sign_in_at)).toLocaleString()
                      : 'never'}
                    {detail.user.email_confirmed_at ? ' · verified' : ' · unverified'}
                  </p>
                  {canWrite ? (
                    <div className="grid gap-2 pt-2">
                      <input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Full name"
                        className="rounded border border-border bg-background px-2 py-1.5 text-xs"
                      />
                      <input
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        placeholder="Phone"
                        className="rounded border border-border bg-background px-2 py-1.5 text-xs"
                      />
                      <input
                        value={editCompany}
                        onChange={(e) => setEditCompany(e.target.value)}
                        placeholder="Company"
                        className="rounded border border-border bg-background px-2 py-1.5 text-xs"
                      />
                      <input
                        value={editCountry}
                        onChange={(e) => setEditCountry(e.target.value)}
                        placeholder="Country"
                        className="rounded border border-border bg-background px-2 py-1.5 text-xs"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => void handleSaveProfile()} className="px-2.5 py-1 rounded text-[11px] font-semibold bg-primary/10 text-primary">
                          Save profile
                        </button>
                        {!detail.user.email_confirmed_at ? (
                          <button type="button" onClick={() => void handleConfirmEmail()} className="px-2.5 py-1 rounded text-[11px] font-semibold bg-muted">
                            Mark email confirmed
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap gap-2 pt-2">
                    {canSuspend ? (
                    <button
                      type="button"
                      onClick={() => handleToggleSuspend(detail.user)}
                      className="px-2.5 py-1 rounded text-[11px] font-semibold bg-amber-500/10 text-amber-600"
                    >
                      {detail.user.is_suspended ? 'Unsuspend' : 'Suspend'}
                    </button>
                    ) : null}
                    {canReset ? (
                    <button
                      type="button"
                      onClick={() =>
                        handlePasswordReset(String(detail.user.email || ''), String(detail.user.user_id))
                      }
                      className="px-2.5 py-1 rounded text-[11px] font-semibold bg-blue-500/10 text-blue-600"
                    >
                      Send password reset
                    </button>
                    ) : null}
                    {canSuspend ? (
                    <button
                      type="button"
                      onClick={() => handleForceLogout(String(detail.user.user_id))}
                      disabled={actionLoading === `logout-${detail.user.user_id}`}
                      className="px-2.5 py-1 rounded text-[11px] font-semibold bg-red-500/10 text-red-600"
                    >
                      Force logout
                    </button>
                    ) : null}
                  </div>
                </div>

                {detail.user.tenant_id ? (
                  <p className="text-[11px] text-muted-foreground font-mono">
                    tenant/org: {String(detail.user.tenant_id)}
                  </p>
                ) : null}
                {(detail.order_tree || []).slice(0, 8).map((order: Record<string, unknown>) => (
                  <div key={String(order.id)} className="rounded-lg border border-border overflow-hidden text-xs">
                    <div className="px-3 py-2 bg-muted/30 font-semibold">
                      Order {String(order.plan_name || order.id)} · {String(order.status)} · {String(order.total ?? '')}
                      {order.razorpay_payment_id ? (
                        <span className="block font-mono text-[10px] text-muted-foreground font-normal">
                          pay {String(order.razorpay_payment_id)}
                        </span>
                      ) : null}
                    </div>
                    <ul className="divide-y divide-border/40">
                      {((order.services as Record<string, unknown>[]) || []).map((s) => (
                        <li key={String(s.id)} className="px-3 py-1.5">
                          svc · {String(s.plan_name || '')} · {String(s.status || '')} · {String(s.hostname || s.id)}
                        </li>
                      ))}
                      {((order.invoices as Record<string, unknown>[]) || []).map((inv) => (
                        <li key={String(inv.id)} className="px-3 py-1.5 text-muted-foreground">
                          inv · {String(inv.status)} · {String(inv.amount)}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                <div className="rounded-lg border border-border overflow-hidden">
                  <div className="px-3 py-2 bg-muted/30 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Company seats on this account ({(detail.seats_granted || []).length})
                  </div>
                  {(detail.seats_granted || []).length === 0 ? (
                    <p className="px-3 py-3 text-xs text-muted-foreground">No seats granted.</p>
                  ) : (
                    <ul className="divide-y divide-border/50 text-xs">
                      {(detail.seats_granted || []).map((row) => (
                        <li key={String(row.id)} className="px-3 py-2 flex justify-between gap-2">
                          <span className="truncate font-mono">
                            {String(row.user_id)} · {String(row.role)} · {String(row.status || 'active')}
                          </span>
                          {canWrite && String(row.status || 'active') !== 'revoked' ? (
                            <button type="button" className="underline text-red-500" onClick={() => void handleRevokeSeat(String(row.id))}>
                              Revoke
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                  {canWrite ? (
                    <div className="px-3 py-2 flex flex-wrap gap-2 border-t border-border/40">
                      <input
                        value={seatUserId}
                        onChange={(e) => setSeatUserId(e.target.value)}
                        placeholder="Seat user UUID or email"
                        className="flex-1 min-w-[160px] rounded border border-border bg-background px-2 py-1 text-xs font-mono"
                      />
                      <select value={seatRole} onChange={(e) => setSeatRole(e.target.value)} className="rounded border border-border bg-background px-2 py-1 text-xs">
                        <option value="viewer">viewer</option>
                        <option value="billing">billing</option>
                        <option value="operator">operator</option>
                      </select>
                      <button type="button" onClick={() => void handleAssignSeat()} className="px-2 py-1 rounded text-[11px] font-semibold bg-primary/10 text-primary">
                        Assign seat
                      </button>
                    </div>
                  ) : null}
                </div>

                <div className="rounded-lg border border-border overflow-hidden">
                  <div className="px-3 py-2 bg-muted/30 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Staff activity ({(detail.activity || []).length})
                  </div>
                  {(detail.activity || []).length === 0 ? (
                    <p className="px-3 py-3 text-xs text-muted-foreground">No staff actions recorded for this account yet.</p>
                  ) : (
                    <ul className="divide-y divide-border/50 text-xs">
                      {(detail.activity || []).map((row) => (
                        <li key={String(row.id)} className="px-3 py-2">
                          <p>{String(row.description || row.type)}</p>
                          <p className="text-muted-foreground">
                            {String(row.admin_email || '')} · {row.created_at ? new Date(String(row.created_at)).toLocaleString() : ''}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {canWrite ? (
                  <div className="rounded-lg border border-red-500/30 p-3 space-y-2">
                    <p className="text-xs font-semibold text-red-500">Delete account</p>
                    <p className="text-[11px] text-muted-foreground">
                      Type the email to confirm. Deletion is blocked while services are active or provisioning, and while a staff role remains. Non-master staff also need a live PAM grant.
                    </p>
                    <input
                      value={deleteConfirm}
                      onChange={(e) => setDeleteConfirm(e.target.value)}
                      placeholder={String(detail.user.email || 'email')}
                      className="w-full rounded border border-border bg-background px-2 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleDelete()}
                      disabled={deleteConfirm.trim().toLowerCase() !== String(detail.user.email || '').toLowerCase()}
                      className="px-2.5 py-1 rounded text-[11px] font-semibold bg-red-500/10 text-red-600 disabled:opacity-40"
                    >
                      Delete customer
                    </button>
                  </div>
                ) : null}

                {[
                  { title: 'Credit notes', rows: detail.credit_notes || [], cols: ['amount', 'reason', 'refund_reference'] },
                  { title: 'Tickets', rows: detail.tickets, cols: ['subject', 'status', 'first_response_at', 'resolved_at'] },
                  { title: 'Organizations', rows: detail.organizations || [], cols: ['role'] },
                  { title: 'IAM bindings', rows: detail.iam_bindings || [], cols: ['entity_type', 'entity_id', 'role'] },
                  { title: 'Reseller links', rows: detail.reseller_links || [], cols: ['reseller_id'] },
                  { title: 'Licenses', rows: detail.licenses || [], cols: ['product_id', 'tier', 'status'] },
                  { title: 'Retainers', rows: detail.retainers || [], cols: ['plan_id', 'hours_used', 'hours_included', 'status'] },
                  {
                    title: 'Wallet',
                    rows: detail.wallet ? [detail.wallet] : [],
                    cols: ['balance_paise', 'lifetime_credited_paise'],
                  },
                ].map((section) => (
                  <div key={section.title} className="rounded-lg border border-border overflow-hidden">
                    <div className="px-3 py-2 bg-muted/30 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {section.title} ({section.rows.length})
                    </div>
                    {section.rows.length === 0 ? (
                      <p className="px-3 py-3 text-xs text-muted-foreground">None</p>
                    ) : (
                      <ul className="divide-y divide-border/50 text-xs">
                        {section.rows.slice(0, 12).map((row, idx) => (
                          <li key={String(row.id || idx)} className="px-3 py-2 flex justify-between gap-2">
                            <span className="truncate">
                              {section.cols.map((c) => String(row[c] ?? '')).filter(Boolean).join(' · ') ||
                                String(row.id)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── TICKETS ─────────────────────────────────────────────────
export function TicketsTab({ tickets, searchQuery, setSearchQuery, statusFilter, setStatusFilter, actionLoading, updateTicketStatus, admin, showToast, statusColors, fetchTickets }: {
  tickets: Record<string, unknown>[]; searchQuery: string; setSearchQuery: (v: string) => void; statusFilter: string; setStatusFilter: (v: string) => void;
  actionLoading: string | null; updateTicketStatus: (id: string, s: string, extra?: Record<string, string>) => void; admin: { email: string; name: string } | null; showToast: (t: 'success' | 'error', m: string) => void; statusColors: Record<string, string>;
  fetchTickets?: () => Promise<void> | void;
}) {
  const [expandedTicket, setExpandedTicket] = useState<string | null>(null);
  const [macros, setMacros] = useState<{ id: string; title: string; body: string }[]>([]);
  const [repliesError, setRepliesError] = useState('');
  useEffect(() => {
    void (async () => {
      const res = await adminFetch('list-support-macros', {});
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('error', (json as { error?: string }).error || 'Support macros could not be loaded');
        return;
      }
      setMacros(Array.isArray(json.macros) ? json.macros.filter((m: { active?: boolean }) => m.active !== false) : []);
    })();
  }, []);
  const [ticketReplies, setTicketReplies] = useState<Record<string, unknown>[]>([]);
  const [ticketAttachments, setTicketAttachments] = useState<Array<{ id: string; file_name?: string; byte_size?: number }>>([]);
  const [replyText, setReplyText] = useState('');
  const [replyLoading, setReplyLoading] = useState(false);
  const [assignDraft, setAssignDraft] = useState<Record<string, string>>({});
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [selectedTicketIds, setSelectedTicketIds] = useState<string[]>([]);
  const [bulkAssignee, setBulkAssignee] = useState('');

  const loadTicketReplies = async (ticketId: string) => {
    setRepliesError('');
    const res = await adminFetch('get-ticket-replies', { ticketId });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setTicketReplies([]);
      setRepliesError(json.error || 'Could not load replies');
      return;
    }
    setTicketReplies(Array.isArray(json.data) ? json.data : []);
    const filesRes = await adminFetch('get-ticket-attachments', { ticketId });
    const filesJson = await filesRes.json().catch(() => ({}));
    setTicketAttachments(filesRes.ok && Array.isArray(filesJson.data) ? filesJson.data : []);
  };

  const handleTicketExpand = (ticketId: string) => {
    if (expandedTicket === ticketId) { setExpandedTicket(null); setTicketReplies([]); }
    else { setExpandedTicket(ticketId); loadTicketReplies(ticketId); setReplyText(''); }
  };

  const sendTicketReply = async (ticketId: string) => {
    if (!replyText.trim() || !admin) return;
    setReplyLoading(true);
    const res = await adminFetch('reply-ticket', { ticketId, message: replyText, adminEmail: admin.email });
    if (res.ok) {
      showToast('success', 'Reply sent');
      setReplyText('');
      loadTicketReplies(ticketId);
      await fetchTickets?.();
    } else {
      const json = await res.json().catch(() => ({}));
      showToast('error', json.error || 'Failed to send reply');
    }
    setReplyLoading(false);
  };

  const normalizedTickets = tickets.map((row) => normalizeTicket(row));
  type Ticket = (typeof normalizedTickets)[number];
  const assignees = Array.from(new Set(normalizedTickets.map((t) => t.assigned_to).filter(Boolean))) as string[];
  const slaOf = (t: Ticket) => computeSlaClock({
    priority: t.priority,
    created_at: t.created_at as string,
    first_response_at: t.first_response_at as string | null,
    resolved_at: t.resolved_at as string | null,
  });
  const isLive = (t: Ticket) => !['resolved', 'closed'].includes(t.status);
  const rank: Record<string, number> = { low: 0, normal: 1, medium: 1, high: 2, urgent: 3, critical: 4 };

  const filteredTickets = normalizedTickets.filter((t) => ticketMatchesQuery(t, searchQuery) && (statusFilter === 'all' || t.status === statusFilter));
  const meta = useRecordMeta('ticket');
  const [bulkBusy, setBulkBusy] = useState(false);
  const desk = useDesk(filteredTickets, {
    desk: 'tickets',
    source: normalizedTickets,
    date: (t) => t.created_at,
    dateLabel: 'Opened',
    facets: [
      {
        key: 'queue', label: 'Queue', value: (t) => t.status,
        options: [{ value: 'live', label: 'Unresolved' }, { value: 'done', label: 'Resolved or closed' }],
        match: (t, v) => (v === 'live' ? isLive(t) : !isLive(t)),
      },
      {
        key: 'sla', label: 'SLA', value: (t) => t.first_response_at,
        options: [{ value: 'breached', label: 'First reply overdue' }, { value: 'awaiting', label: 'Awaiting first reply' }],
        match: (t, v) => (v === 'breached' ? Boolean(slaOf(t).firstResponseBreached) : !t.first_response_at && !t.resolved_at),
      },
      {
        key: 'assignee', label: 'Assignee', value: (t) => t.assigned_to,
        options: [
          { value: '__none', label: 'Unassigned' },
          ...(admin?.email ? [{ value: admin.email, label: 'Assigned to me' }] : []),
          ...assignees.filter((a) => a !== admin?.email).map((a) => ({ value: a, label: a })),
        ],
        match: (t, v) => (v === '__none' ? !t.assigned_to : t.assigned_to === v),
      },
      { key: 'priority', label: 'Priority', value: (t) => t.priority },
      { key: 'category', label: 'Category', value: (t) => t.category },
      {
        key: 'csat', label: 'Satisfaction', value: (t) => t.csat_score,
        options: [{ value: 'low', label: 'Low (1–2)' }, { value: 'rated', label: 'Rated' }, { value: 'unrated', label: 'Not rated' }],
        match: (t, v) => (v === 'low' ? t.csat_score != null && Number(t.csat_score) <= 2 : v === 'rated' ? t.csat_score != null : t.csat_score == null),
      },
      metaFacet<Ticket>(meta, (t) => t.id),
    ],
    sorts: [
      { key: 'created', label: 'Opened', value: (t) => toTime(t.created_at) },
      { key: 'updated', label: 'Last update', value: (t) => toTime(t.updated_at || t.created_at) },
      { key: 'priority', label: 'Priority', value: (t) => rank[t.priority] ?? 1 },
      { key: 'due', label: 'SLA due', value: (t) => toTime(slaOf(t).firstResponseDueAt), dir: 'asc' },
    ],
    columns: [
      { label: 'Ticket ID', value: (t) => t.id },
      { label: 'Subject', value: (t) => ticketTitle(t) },
      { label: 'Customer', value: (t) => t.user_email },
      { label: 'Status', value: (t) => t.status },
      { label: 'Priority', value: (t) => t.priority },
      { label: 'Category', value: (t) => t.category },
      { label: 'Assignee', value: (t) => t.assigned_to },
      { label: 'Opened', value: (t) => t.created_at },
      { label: 'First response', value: (t) => t.first_response_at },
      { label: 'Resolved', value: (t) => t.resolved_at },
      { label: 'CSAT', value: (t) => t.csat_score },
    ],
  });

  const bulkTickets = async (label: string, patch: (t: Ticket) => Record<string, unknown>) => {
    if (!window.confirm(`${label} for ${selectedTicketIds.length} ticket(s)?`)) return;
    setBulkBusy(true);
    const r = await runEach(selectedTicketIds, async (id) => {
      const t = normalizedTickets.find((x) => x.id === id);
      return t ? (await opsCall('update-ticket', { ticketId: id, ...patch(t) })).ok : false;
    });
    setBulkBusy(false);
    showToast(r.failed ? 'error' : 'success', `${label}: ${r.done} done${r.failed ? `, ${r.failed} failed` : ''}`);
    setSelectedTicketIds([]);
    await fetchTickets?.();
  };

  const assignSelected = async (to: string) => {
    setBulkBusy(true);
    const r = await opsCall('bulk-assign-tickets', { ticketIds: selectedTicketIds, assigned_to: to });
    setBulkBusy(false);
    if (!r.ok) { showToast('error', r.error); return; }
    showToast('success', `Assigned ${selectedTicketIds.length} tickets`);
    setSelectedTicketIds([]);
    await fetchTickets?.();
  };

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Support queue"
        description="Assign owners, set priority, keep internal notes, reply, and close with auditability."
        breadcrumbs={[{ href: '/admin/overview/', label: 'Admin' }, { label: 'Support' }]}
        metrics={[
          { label: 'Open', value: normalizedTickets.filter((t) => t.status === 'open').length, tone: 'warn' },
          { label: 'Unassigned', value: normalizedTickets.filter((t) => isLive(t) && !t.assigned_to).length },
          { label: 'SLA breached', value: normalizedTickets.filter((t) => isLive(t) && slaOf(t).firstResponseBreached).length, tone: 'bad' },
        ]}
        actions={
          fetchTickets ? (
            <button type="button" onClick={() => void fetchTickets()} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-[12px]">
              Refresh
            </button>
          ) : null
        }
      />

      <DeskToolbar
        desk={desk}
        query={searchQuery}
        onQuery={setSearchQuery}
        placeholder="Search subject, customer email, assignee, or ticket id"
        status={statusFilter}
        onStatus={setStatusFilter}
        statuses={['open', 'in_progress', 'pending', 'answered', 'resolved', 'closed']}
        presets={[
          { label: 'All' },
          { label: 'Unresolved', filters: { facets: { queue: 'live' }, sort: 'priority' } },
          ...(admin?.email ? [{ label: 'Mine', filters: { facets: { queue: 'live', assignee: admin.email } } }] : []),
          { label: 'Unassigned', filters: { facets: { queue: 'live', assignee: '__none' } } },
          { label: 'Awaiting reply', filters: { facets: { queue: 'live', sla: 'awaiting' }, sort: 'due', dir: 'asc' as const } },
          { label: 'SLA breached', filters: { facets: { queue: 'live', sla: 'breached' } } },
          { label: 'Low CSAT', filters: { facets: { csat: 'low' } } },
        ]}
      />
      <BulkBar count={selectedTicketIds.length} onClear={() => setSelectedTicketIds([])} busy={bulkBusy}>
        {admin?.email ? <button type="button" className={btn} onClick={() => void assignSelected(admin.email)}>Assign to me</button> : null}
        <input value={bulkAssignee} onChange={(e) => setBulkAssignee(e.target.value)} placeholder="Assignee email" aria-label="Bulk assignee email" className={`${ctl} w-44`} />
        <button type="button" className={btn} disabled={!bulkAssignee.trim()} onClick={() => void assignSelected(bulkAssignee.trim())}>Assign</button>
        <select aria-label="Set status" className={ctl} value="" onChange={(e) => { const v = e.target.value; if (v) void bulkTickets(`Set ${v}`, () => ({ status: v })); }}>
          <option value="">Set status…</option>
          {['open', 'pending', 'resolved', 'closed'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select aria-label="Set priority" className={ctl} value="" onChange={(e) => { const v = e.target.value; if (v) void bulkTickets(`Set priority ${v}`, () => ({ priority: v })); }}>
          <option value="">Set priority…</option>
          {['low', 'medium', 'high', 'urgent', 'critical'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <button type="button" className={btn} onClick={() => desk.exportCsv(normalizedTickets.filter((t) => selectedTicketIds.includes(t.id)))}>Export selected</button>
      </BulkBar>
      {desk.visible.length ? (
        <label className="flex items-center gap-2 text-[12px] text-muted-foreground">
          <SelectAll all={desk.visible.map((t) => t.id)} ids={selectedTicketIds} onChange={setSelectedTicketIds} /> Select this page
        </label>
      ) : null}

      {desk.filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/50 p-12 text-center bg-muted/5"><LifeBuoy className="h-8 w-8 text-muted-foreground/30 mx-auto mb-3" /><p className="text-[13px] text-muted-foreground">No tickets matching criteria.</p></div>
      ) : (
        <div className="space-y-2">
          {desk.visible.map((ticket) => {
            const sla = computeSlaClock({
              priority: ticket.priority as string,
              created_at: ticket.created_at as string,
              first_response_at: ticket.first_response_at as string | null,
              resolved_at: ticket.resolved_at as string | null,
            });
            const slaLabel = formatSlaBadge(sla);
            return (
            <div key={ticket.id as string} className="rounded-lg bg-background border border-border shadow-sm hover:border-primary/30 transition-colors admin-row-enter">
              <div className="flex items-start justify-between p-3">
                <label className="pr-2 pt-0.5">
                  <input
                    type="checkbox"
                    checked={selectedTicketIds.includes(String(ticket.id))}
                    onChange={(e) => {
                      const id = String(ticket.id);
                      setSelectedTicketIds((prev) => (e.target.checked ? [...prev, id] : prev.filter((row) => row !== id)));
                    }}
                  />
                </label>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <h3 className="text-[13px] font-semibold text-foreground truncate">{ticketTitle(ticket)}</h3>
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${statusColors[ticket.status as string] || 'text-muted-foreground bg-muted'}`}>{ticket.status as string}</span>
                    <span className="text-[10px] text-muted-foreground capitalize bg-muted/30 px-1.5 py-0.5 rounded">{ticket.priority as string}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${sla.firstResponseBreached ? 'bg-red-500/15 text-red-600' : 'bg-emerald-500/10 text-emerald-700'}`}>
                      {slaLabel}
                    </span>
                  </div>
                  <p className="text-[12px] text-muted-foreground line-clamp-1">{ticketBody(ticket)}</p>
                  <RecordTags meta={meta.get(ticket.id)} />
                  <p className="text-[10px] text-muted-foreground mt-1 font-mono">
                    {(ticket.user_email as string) || 'No customer email'}
                    {' · '}
                    {ticket.assigned_to ? `Assigned ${ticket.assigned_to}` : 'Unassigned'}
                    {' · '}FR {sla.firstResponseAt ? new Date(sla.firstResponseAt).toLocaleString() : '—'}
                    {' · '}Resolved {sla.resolvedAt ? new Date(sla.resolvedAt).toLocaleString() : '—'}
                    {sla.firstResponseDueAt ? ` · due ${new Date(sla.firstResponseDueAt).toLocaleString()}` : ''}
                    {ticket.csat_score != null ? ` · CSAT ${ticket.csat_score}` : ''}
                    {ticket.csat_comment ? ` · ${String(ticket.csat_comment)}` : ''}
                  </p>
                </div>
                <span className="text-[11px] text-muted-foreground whitespace-nowrap ml-4 shrink-0">{new Date(ticket.created_at as string).toLocaleDateString()}</span>
              </div>

              <div className="flex items-center gap-1.5 px-3 pb-3 flex-wrap">
                <select
                  value={(ticket.priority as string) || 'normal'}
                  aria-label="Priority"
                  onChange={(e) => updateTicketStatus(ticket.id as string, '', { priority: e.target.value })}
                  className="px-2 py-1 rounded text-[10px] uppercase tracking-wider bg-background border border-border"
                  disabled={actionLoading === ticket.id}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                  <option value="urgent">Urgent</option>
                </select>
                {ticket.status !== 'resolved' && ticket.status !== 'closed' && (
                  <>
                    {admin?.email && ticket.assigned_to !== admin.email ? (
                      <button onClick={() => updateTicketStatus(ticket.id as string, '', { assigned_to: admin.email })} disabled={actionLoading === ticket.id} className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wider bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 transition-colors">
                        Take
                      </button>
                    ) : null}
                    <button onClick={() => updateTicketStatus(ticket.id as string, 'pending')} disabled={actionLoading === ticket.id} className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wider bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 transition-colors">
                      Pending
                    </button>
                    <button onClick={() => { if (!window.confirm('Resolve this ticket?')) return; updateTicketStatus(ticket.id as string, 'resolved'); }} disabled={actionLoading === ticket.id} className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wider bg-green-500/10 text-green-600 hover:bg-green-500/20 transition-colors">
                      {actionLoading === ticket.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}Resolve
                    </button>
                    <button onClick={() => { if (!window.confirm('Close this ticket?')) return; updateTicketStatus(ticket.id as string, 'closed'); }} disabled={actionLoading === ticket.id} className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wider bg-muted/50 text-muted-foreground hover:bg-muted transition-colors">
                      <XIcon className="h-3 w-3" />Close
                    </button>
                  </>
                )}
                {(ticket.status === 'resolved' || ticket.status === 'closed') && (
                  <button onClick={() => updateTicketStatus(ticket.id as string, 'open')} disabled={actionLoading === ticket.id} className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wider bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 transition-colors">
                    <RefreshCw className="h-3 w-3" />Reopen
                  </button>
                )}
                <button onClick={() => handleTicketExpand(ticket.id as string)} className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wider bg-primary/10 text-primary hover:bg-primary/20 transition-colors ml-auto">
                  {expandedTicket === ticket.id ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                  <MessageSquare className="h-3 w-3" />Ops detail
                </button>
              </div>

              {expandedTicket === ticket.id && (
                <div className="px-3 pb-3 pt-2 border-t border-border/50 space-y-3">
                  <div className="grid sm:grid-cols-2 gap-2 text-[12px]">
                    <div className="rounded-md border border-border/60 p-2 space-y-1">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Customer</p>
                      <p className="font-mono text-[11px]">{(ticket.user_email as string) || (ticket.user_id as string)?.slice(0, 8) || '—'}</p>
                      <p className="text-muted-foreground whitespace-pre-wrap">{ticketBody(ticket)}</p>
                    </div>
                    <div className="rounded-md border border-border/60 p-2 space-y-2">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Assignment &amp; notes</p>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          placeholder="Assignee email"
                          value={assignDraft[ticket.id as string] ?? ((ticket.assigned_to as string) || '')}
                          onChange={(e) => setAssignDraft((d) => ({ ...d, [ticket.id as string]: e.target.value }))}
                          className="flex-1 px-2 py-1 rounded-md bg-background border border-border text-[12px]"
                        />
                        <button
                          type="button"
                          className="px-2 py-1 rounded-md bg-muted text-[10px] font-semibold uppercase"
                          onClick={() => updateTicketStatus(ticket.id as string, '', {
                            assigned_to: assignDraft[ticket.id as string] ?? (ticket.assigned_to || admin?.email || ''),
                          })}
                        >
                          Save
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        placeholder="Internal ops notes (not visible to customer)"
                        value={notesDraft[ticket.id as string] ?? ((ticket.internal_notes as string) || '')}
                        onChange={(e) => setNotesDraft((d) => ({ ...d, [ticket.id as string]: e.target.value }))}
                        className="w-full px-2 py-1 rounded-md bg-background border border-border text-[12px]"
                      />
                      <button
                        type="button"
                        className="px-2 py-1 rounded-md bg-primary/10 text-primary text-[10px] font-semibold uppercase"
                        onClick={() => updateTicketStatus(ticket.id as string, '', {
                          internal_notes: notesDraft[ticket.id as string] ?? String(ticket.internal_notes || ''),
                        })}
                      >
                        Save notes
                      </button>
                    </div>
                  </div>
                  <RecordOps
                    entity="ticket"
                    id={ticket.id}
                    label={ticketTitle(ticket)}
                    customerEmail={ticket.user_email || ''}
                    userId={String(ticket.user_id || '')}
                    links={[
                      ...(ticket.service_id ? [{ href: `/admin/services/?q=${encodeURIComponent(String(ticket.service_id))}`, label: 'Service' }] : []),
                      ...(ticket.order_id ? [{ href: `/admin/orders/?q=${encodeURIComponent(String(ticket.order_id))}`, label: 'Order' }] : []),
                    ]}
                  />
                  {ticketAttachments.length > 0 ? (
                    <ul className="space-y-1 text-[12px]">
                      {ticketAttachments.map((file) => (
                        <li key={file.id}>
                          <button
                            type="button"
                            className="text-primary underline"
                            onClick={async () => {
                              const res = await adminFetch('download-ticket-attachment', {
                                ticketId: ticket.id,
                                attachmentId: file.id,
                              });
                              const json = await res.json().catch(() => ({}));
                              if (!res.ok || !json.content_base64) {
                                showToast('error', json.error || 'Could not download attachment');
                                return;
                              }
                              const bytes = Uint8Array.from(atob(json.content_base64), (c) => c.charCodeAt(0));
                              const blob = new Blob([bytes], { type: json.content_type || 'application/octet-stream' });
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = json.file_name || file.file_name || 'attachment';
                              a.click();
                              URL.revokeObjectURL(url);
                            }}
                          >
                            {file.file_name || 'Attachment'}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                    {repliesError ? <p className="text-[11px] text-red-500 text-center py-3">{repliesError}</p> : null}
                    {ticketReplies.length > 0 ? ticketReplies.map((reply) => (
                      <div key={reply.id as string} className={`flex ${reply.sender_type === 'admin' || reply.is_staff ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[80%] rounded-md px-3 py-2 text-[12px] ${reply.sender_type === 'admin' || reply.is_staff ? 'bg-primary/10 border border-primary/20' : 'bg-muted/50 border border-border'}`}>
                          <p className="text-[10px] text-muted-foreground mb-0.5 capitalize font-semibold">{reply.sender_type === 'admin' || reply.is_staff ? 'staff' : 'customer'}</p>
                          <p className="text-foreground whitespace-pre-wrap">{reply.message as string}</p>
                          <p className="text-[10px] text-muted-foreground mt-1">{reply.created_at ? new Date(reply.created_at as string).toLocaleString() : ''}</p>
                        </div>
                      </div>
                    )) : !repliesError ? <p className="text-[11px] text-muted-foreground text-center py-3">No replies yet.</p> : null}
                  </div>
                  {macros.length > 0 && (
                    <select
                      className="w-full px-2 py-1.5 rounded-md bg-background border border-border text-[12px]"
                      defaultValue=""
                      onChange={(e) => {
                        const m = macros.find((x) => x.id === e.target.value);
                        if (m) setReplyText(m.body);
                        e.target.value = '';
                      }}
                    >
                      <option value="">Insert macro…</option>
                      {macros.map((m) => (
                        <option key={m.id} value={m.id}>{m.title}</option>
                      ))}
                    </select>
                  )}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <textarea
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      rows={3}
                      placeholder="Write a staff reply. The customer sees this on the ticket."
                      className="flex-1 px-3 py-1.5 rounded-md bg-background border border-border text-[13px] focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
                    />
                    <button onClick={() => sendTicketReply(ticket.id as string)} disabled={replyLoading || !replyText.trim()} className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-[12px] font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors">
                      {replyLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}Send
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
          })}
          <DeskPager desk={desk} />
        </div>
      )}
    </div>
  );
}
