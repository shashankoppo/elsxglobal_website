'use client';

import { useState, useEffect } from 'react';
import { adminFetch } from './admin-fetch';
import { IssuedAtEditor } from '@/components/admin/IssuedAtEditor';
import { OpsToolsBar } from './ops-tools-bar';
import { BulkBar, DeskPager, DeskToolbar, RecordTags, SelectAll, btn, metaFacet, useDesk, useRecordMeta } from './desk-kit';
import { RecordOps } from './record-ops';
import { relativeTime, toTime, type Row } from '@/lib/admin/deskFilters';
import {
  Loader2, X as XIcon, Eye, RotateCcw, CreditCard, RefreshCw,
} from 'lucide-react';

const ACTION_STATES = ['pending_verification', 'paid', 'processing', 'provisioning'];
const PAYMENT_STATES = ['pending', 'pending_payment', 'payment_failed', 'payment_cancelled'];
const gateway = (o: Row) => o.payment_method || o.payment_provider || (o.razorpay_order_id ? 'razorpay' : '');

export function OrdersTab({ orders, searchQuery, setSearchQuery, statusFilter, setStatusFilter, actionLoading, updateOrderStatus, refundOrder, statusColors, loadError, onRefresh }: {
  orders: Record<string, unknown>[]; searchQuery: string; setSearchQuery: (v: string) => void; statusFilter: string; setStatusFilter: (v: string) => void;
  actionLoading: string | null; updateOrderStatus: (id: string, s: string, manualOnly?: boolean) => void | Promise<boolean>; refundOrder: (id: string, r: string, markOnly?: boolean) => void | Promise<boolean>; statusColors: Record<string, string>;
  loadError?: string; onRefresh?: () => void;
}) {
  const [detailOrder, setDetailOrder] = useState<Record<string, unknown> | null>(null);
  const [detailData, setDetailData] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [refundModal, setRefundModal] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [refundMarkOnly, setRefundMarkOnly] = useState(false);
  const [planeBanner, setPlaneBanner] = useState('Loading fulfillment mode…');
  const [effectiveMode, setEffectiveMode] = useState<'manual' | 'auto'>('manual');
  const [provision, setProvision] = useState({
    hostname: '',
    ip_address: '',
    username: 'root',
    password: '',
    ssh_port: '22',
    guacamole_connection_id: '',
    web_console_url: '',
    console_username: '',
    console_password: '',
  });
  const [provisionMsg, setProvisionMsg] = useState('');
  const [provisioning, setProvisioning] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMsg, setBulkMsg] = useState('');
  const [createdAtDraft, setCreatedAtDraft] = useState('');
  const [createdAtSaving, setCreatedAtSaving] = useState(false);
  const [createdAtMsg, setCreatedAtMsg] = useState('');

  useEffect(() => {
    void (async () => {
      const res = await adminFetch('get-fulfillment-plane', {});
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPlaneBanner((json as { error?: string }).error || 'Fulfillment plane could not be loaded');
        return;
      }
      const d = (json as { data?: { banner?: string; effectiveMode?: string } }).data || {};
      setPlaneBanner(d.banner || 'MANUAL fulfillment');
      setEffectiveMode(d.effectiveMode === 'auto' ? 'auto' : 'manual');
    })();
  }, []);

  const meta = useRecordMeta('order');
  const desk = useDesk(orders, {
    desk: 'orders',
    date: (o) => o.created_at,
    dateLabel: 'Created',
    amount: (o) => o.total,
    amountLabel: 'Value',
    facets: [
      {
        key: 'stage', label: 'Stage', value: (o) => o.status,
        options: [{ value: 'action', label: 'Needs action' }, { value: 'payment', label: 'Awaiting payment' }, { value: 'closed', label: 'Closed' }],
        match: (o, v) => (v === 'action' ? ACTION_STATES : v === 'payment' ? PAYMENT_STATES : ['cancelled', 'refunded', 'failed']).includes(String(o.status)),
      },
      { key: 'plan', label: 'Plan', value: (o) => o.plan_name },
      { key: 'tier', label: 'Tier', value: (o) => o.plan_tier },
      { key: 'cycle', label: 'Billing cycle', value: (o) => o.billing_cycle },
      { key: 'pay', label: 'Payment status', value: (o) => o.payment_status },
      { key: 'gateway', label: 'Gateway', value: gateway },
      { key: 'region', label: 'Region', value: (o) => o.server_location },
      { key: 'country', label: 'Billing country', value: (o) => o.billing_country },
      {
        key: 'kind', label: 'Order type', value: (o) => (o.renewal_service_id ? 'renewal' : 'new'),
        options: [{ value: 'new', label: 'New purchase' }, { value: 'renewal', label: 'Renewal' }],
      },
      metaFacet<Row>(meta, (o) => o.id),
    ],
    sorts: [
      { key: 'created', label: 'Created', value: (o) => toTime(o.created_at) },
      { key: 'total', label: 'Total', value: (o) => Number(o.total) || 0 },
      { key: 'plan', label: 'Plan', value: (o) => o.plan_name, dir: 'asc' },
      { key: 'customer', label: 'Customer', value: (o) => o.user_email, dir: 'asc' },
      { key: 'status', label: 'Status', value: (o) => o.status, dir: 'asc' },
    ],
    columns: [
      { label: 'Order ID', value: (o) => o.id },
      { label: 'Created', value: (o) => o.created_at },
      { label: 'Customer', value: (o) => o.user_email },
      { label: 'Plan', value: (o) => o.plan_name },
      { label: 'Domain', value: (o) => o.domain },
      { label: 'Cycle', value: (o) => o.billing_cycle },
      { label: 'Subtotal', value: (o) => o.subtotal },
      { label: 'Tax', value: (o) => o.tax_amount },
      { label: 'Discount', value: (o) => o.discount_amount },
      { label: 'Total', value: (o) => o.total },
      { label: 'Status', value: (o) => o.status },
      { label: 'Payment status', value: (o) => o.payment_status },
      { label: 'Gateway', value: gateway },
    ],
  });

  function toggleSelect(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function runOrderAction(orderId: string, status: string, manualOnly?: boolean, label?: string) {
    if (!window.confirm(`${label || `Set order ${orderId.slice(0, 8)} to ${status}`}? This writes the live order.`)) return;
    const ok = await updateOrderStatus(orderId, status, manualOnly);
    if (ok && detailOrder && String(detailOrder.id) === orderId) await loadDetail(orderId);
    onRefresh?.();
  }

  async function bulkUpdate(newStatus: string) {
    if (!selectedIds.length) return;
    if (!window.confirm(`Set ${selectedIds.length} order(s) to ${newStatus}?`)) return;
    setBulkBusy(true);
    setBulkMsg('');
    const res = await adminFetch('bulk-update-orders', { orderIds: selectedIds, newStatus });
    const json = await res.json().catch(() => ({}));
    setBulkBusy(false);
    if (!res.ok) {
      setBulkMsg((json as { error?: string }).error || 'Bulk update failed');
      return;
    }
    setBulkMsg(`Updated ${selectedIds.length} order(s) → ${newStatus}`);
    setSelectedIds([]);
    if (onRefresh) onRefresh(); else window.location.reload();
  }

  async function bulkDelete() {
    if (!selectedIds.length) return;
    if (!confirm(`Permanently delete ${selectedIds.length} order(s)? This requires orders.write / PAM grant.`)) return;
    setBulkBusy(true);
    setBulkMsg('');
    const res = await adminFetch('bulk-delete-orders', { orderIds: selectedIds });
    const json = await res.json().catch(() => ({}));
    setBulkBusy(false);
    if (!res.ok) {
      setBulkMsg((json as { error?: string }).error || 'Bulk delete failed');
      return;
    }
    setBulkMsg(`Deleted ${selectedIds.length} order(s)`);
    setSelectedIds([]);
    if (onRefresh) onRefresh(); else window.location.reload();
  }

  const loadDetail = async (orderId: string) => {
    setDetailLoading(true);
    const res = await adminFetch('order-detail', { orderId });
    if (res.ok) {
      const data = await res.json();
      setDetailData(data);
      setDetailOrder(data.order);
      setCreatedAtDraft(String(data.order?.issued_at || data.order?.created_at || ''));
      setCreatedAtMsg('');
    } else {
      setDetailData(null);
    }
    setDetailLoading(false);
  };

  let parsedNotes: Record<string, any> = {};
  if (detailData?.order?.notes) {
    try {
      parsedNotes = typeof detailData.order.notes === 'string' ? JSON.parse(detailData.order.notes) : detailData.order.notes;
    } catch {
      parsedNotes = {};
    }
  }

  return (
    <div className="animate-fade-in space-y-4">
      <div className="flex items-center justify-between pb-4 border-b border-border/50">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Orders Management</h1>
          <p className="text-[13px] text-muted-foreground mt-1">View specs, approve automated provisioning, or assign to manual dedicated setup</p>
        </div>
        {onRefresh ? <button type="button" className={btn} onClick={() => onRefresh()}><RefreshCw className="h-3.5 w-3.5" /> Refresh</button> : null}
      </div>

      {loadError ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-400 flex items-center justify-between gap-2">
          <span>{loadError}</span>
          <button type="button" className="underline" onClick={() => onRefresh?.()}>Retry</button>
        </div>
      ) : null}

      {!detailOrder && !refundModal && (
        <DeskToolbar
          desk={desk}
          query={searchQuery}
          onQuery={setSearchQuery}
          placeholder="Search plan, order ID, email, domain, or gateway order"
          status={statusFilter}
          onStatus={setStatusFilter}
          statuses={['pending', 'pending_payment', 'pending_verification', 'processing', 'provisioning', 'paid', 'active', 'cancelled', 'refunded', 'failed', 'payment_failed', 'payment_cancelled']}
          presets={[
            { label: 'All' },
            { label: 'Needs action', filters: { facets: { stage: 'action' } } },
            { label: 'Awaiting payment', filters: { facets: { stage: 'payment' } } },
            { label: 'Active', status: 'active' },
            { label: 'This week', filters: { range: '7d' } },
            { label: 'Flagged', filters: { facets: { tag: '__flagged' } } },
          ]}
        />
      )}

      {!detailOrder && !refundModal && bulkMsg ? <p role="status" className="text-[12px] text-muted-foreground">{bulkMsg}</p> : null}
      {!detailOrder && !refundModal && (
        <BulkBar count={selectedIds.length} onClear={() => setSelectedIds([])} busy={bulkBusy}>
          <button type="button" onClick={() => void bulkUpdate('cancelled')} className={btn}>Mark cancelled</button>
          <button type="button" onClick={() => void bulkUpdate('paid')} className={btn}>Mark paid</button>
          <button type="button" onClick={() => desk.exportCsv(orders.filter((o) => selectedIds.includes(String(o.id))))} className={btn}>Export selected</button>
          <button type="button" onClick={() => void bulkDelete()} className={`${btn} !border-red-500/40 !text-red-600`}>Delete selected</button>
        </BulkBar>
      )}

      {detailOrder ? (
        <div className="rounded-lg bg-background border border-border shadow-sm animate-fade-in flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 p-4 border-b border-border/50 bg-muted/10">
            <h3 className="text-[14px] font-semibold text-foreground">Order Configuration &amp; Fulfillment</h3>
            <div className="flex flex-wrap items-center gap-2">
              {['pending_verification', 'paid', 'provisioning'].includes(String(detailData?.order?.status || '')) && effectiveMode === 'auto' && (
                <button
                  onClick={() => void runOrderAction(detailData.order.id, 'active', false, 'Approve and auto-provision this order')}
                  disabled={actionLoading === detailData?.order?.id}
                  className="px-3 py-1.5 rounded-md bg-green-600 text-white hover:bg-green-700 text-[12px] font-medium transition-colors"
                >
                  Approve &amp; Auto-Provision
                </button>
              )}
              {['pending_verification', 'paid', 'provisioning'].includes(String(detailData?.order?.status || '')) ? (
              <button
                onClick={() => void runOrderAction(detailData.order.id, 'active', true, 'Approve this order for manual setup')}
                disabled={actionLoading === detailData?.order?.id}
                className="px-3 py-1.5 rounded-md bg-blue-600 text-white hover:bg-blue-700 text-[12px] font-medium transition-colors"
              >
                {effectiveMode === 'manual' ? 'Create service for manual setup' : 'Approve & Manual Setup'}
              </button>
              ) : (
                <p className="text-[12px] text-muted-foreground">
                  {detailData?.order?.status === 'payment_cancelled'
                    ? 'The customer cancelled the last payment attempt. They can retry from their portal.'
                    : detailData?.order?.status === 'payment_failed'
                      ? 'The last payment attempt failed. The customer can retry from their portal.'
                      : 'Waiting for Razorpay capture or UPI/bank proof before this order can be approved.'}
                </p>
              )}
              <button onClick={() => setDetailOrder(null)} className="px-3 py-1.5 rounded-md bg-muted text-muted-foreground hover:text-foreground text-[12px] font-medium transition-colors">
                &larr; Back to List
              </button>
            </div>
          </div>
          {detailLoading ? <div className="flex justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div> : detailData && (
            <div className="p-4 space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-y-4 gap-x-6 text-[12px]">
                <div><p className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wider mb-1">Order ID</p><p className="font-mono text-foreground font-medium">{(detailData.order.id as string).slice(0, 8).toUpperCase()}</p></div>
                <div><p className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wider mb-1">Plan</p><p className="font-medium text-foreground">{detailData.order.plan_name}</p></div>
                <div><p className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wider mb-1">Email</p><p className="text-foreground truncate" title={detailData.order.user_email}>{detailData.order.user_email || '—'}</p></div>
                <div><p className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wider mb-1">Billing Cycle</p><p className="capitalize text-foreground">{detailData.order.billing_cycle}</p></div>
                <div><p className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wider mb-1">Total</p><p className="font-semibold text-foreground">₹{Number(detailData.order.total).toLocaleString('en-IN')}</p></div>
                <div><p className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wider mb-1">Status</p><span className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${statusColors[detailData.order.status] || 'text-muted-foreground bg-muted'}`}>{detailData.order.status}</span></div>
                <div><p className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wider mb-1">Domain / Host</p><p className="text-foreground font-mono">{parsedNotes.hostname || detailData.order.domain || '—'}</p></div>
                <div><p className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wider mb-1">Gateway</p><p className="capitalize text-foreground">{detailData.order.payment_method || detailData.order.payment_provider || (detailData.order.razorpay_order_id ? 'razorpay' : '—')}</p></div>
                <div><p className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wider mb-1">Payment</p><p className="capitalize text-foreground">{String(detailData.order.payment_status || 'pending').replace(/_/g, ' ')}</p></div>
                <div><p className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wider mb-1">OS</p><p className="text-foreground">{detailData.order.os_selection || '—'}</p></div>
                <div><p className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wider mb-1">Control Panel</p><p className="text-foreground">{detailData.order.panel_selection || '—'}</p></div>
                <div><p className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wider mb-1">Region</p><p className="text-foreground">{detailData.order.server_location || '—'}</p></div>
                <div><p className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wider mb-1">Created At</p><p className="text-foreground whitespace-nowrap">{new Date(detailData.order.created_at).toLocaleString()}</p></div>
              </div>
              <RecordOps
                entity="order"
                id={String(detailData.order.id)}
                label={`Order ${String(detailData.order.id).slice(0, 8)} · ${detailData.order.plan_name || ''}`}
                customerEmail={detailData.order.user_email || ''}
                userId={detailData.order.user_id || ''}
                links={[
                  { href: `/admin/services/?q=${encodeURIComponent(detailData.order.id)}`, label: 'Services' },
                  { href: `/admin/invoices/?q=${encodeURIComponent(detailData.order.id)}`, label: 'Invoices' },
                  { href: `/admin/payments/?q=${encodeURIComponent(detailData.order.id)}`, label: 'Payments' },
                ]}
              />
              <IssuedAtEditor
                createdAt={detailData.order.created_at}
                issuedAt={createdAtDraft || detailData.order.issued_at || detailData.order.created_at}
                onChange={setCreatedAtDraft}
                saving={createdAtSaving}
                onSave={() => {
                  void (async () => {
                    setCreatedAtSaving(true);
                    setCreatedAtMsg('');
                    const res = await adminFetch('update-record-issued-at', {
                      entity: 'order',
                      id: detailData.order.id,
                      issuedAt: createdAtDraft || detailData.order.issued_at || detailData.order.created_at,
                    });
                    const json = await res.json().catch(() => ({}));
                    setCreatedAtSaving(false);
                    if (!res.ok) {
                      setCreatedAtMsg((json as { error?: string }).error || 'Issued date could not be saved');
                      return;
                    }
                    setCreatedAtMsg('Issued date saved. Created and activity log times stay unchanged.');
                    await loadDetail(String(detailData.order.id));
                    onRefresh?.();
                  })();
                }}
              />
              {createdAtMsg ? <p className="text-[12px] text-muted-foreground">{createdAtMsg}</p> : null}

              {(parsedNotes.custom_vcpu || parsedNotes.custom_ram || parsedNotes.custom_storage || parsedNotes.ssh_public_key || parsedNotes.coupon_code) && (
                <div className="p-3 rounded-lg bg-muted/10 border border-border/50 text-[12px] grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {parsedNotes.custom_vcpu && <div><span className="text-muted-foreground">vCPU / RAM / NVMe:</span> <span className="font-mono font-semibold">{parsedNotes.custom_vcpu}c / {parsedNotes.custom_ram}GB / {parsedNotes.custom_storage}GB</span></div>}
                  {parsedNotes.hourly_rate && <div><span className="text-muted-foreground">PAYG Rate:</span> <span className="font-mono font-semibold">₹{parsedNotes.hourly_rate}/hr</span></div>}
                  {parsedNotes.coupon_code && <div><span className="text-muted-foreground">Coupon:</span> <span className="font-mono font-semibold">{parsedNotes.coupon_code}</span></div>}
                  {parsedNotes.ssh_public_key && <div className="sm:col-span-2 lg:col-span-4"><span className="text-muted-foreground">SSH Key:</span> <code className="font-mono text-[11px] block mt-1 truncate">{parsedNotes.ssh_public_key}</code></div>}
                </div>
              )}
              
              {detailData.order.payment_proof_url && (
                <div className="pt-4 border-t border-border/50">
                  <p className="text-[13px] font-semibold text-foreground mb-3">Verification Document</p>
                  <div className="bg-muted/10 border border-border/50 rounded-md p-3 flex flex-col items-center gap-2 max-w-sm">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img 
                      src={detailData.order.payment_proof_url} 
                      alt="Payment proof" 
                      className="max-h-48 rounded object-contain w-full"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                        const parent = (e.target as HTMLImageElement).parentElement;
                        if (parent && !parent.querySelector('a')) {
                          const link = document.createElement('a');
                          link.href = detailData.order.payment_proof_url;
                          link.target = "_blank";
                          link.rel = "noreferrer";
                          link.className = "text-[12px] text-primary hover:underline";
                          link.innerText = "View Document externally";
                          parent.appendChild(link);
                        }
                      }}
                    />
                  </div>
                </div>
              )}
              
              <div className="grid md:grid-cols-2 gap-6">
                {detailData.services?.length > 0 && (
                  <div className="pt-4 border-t border-border/50">
                    <p className="text-[13px] font-semibold text-foreground mb-2">Provisioned Resources</p>
                    <div className="space-y-1.5">
                      {detailData.services.map((s: any) => (
                        <div key={s.id} className="text-[12px] flex justify-between items-center bg-background border border-border p-2 rounded-md shadow-sm gap-2">
                          <div>
                            <span className="text-foreground font-medium">{s.plan_name}</span>
                            <span className="text-[10px] font-mono text-muted-foreground ml-2">{s.ip_address || s.setup_status || 'pending'}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${statusColors[s.status] || ''}`}>{s.status}</span>
                            <button
                              onClick={async () => {
                                const res = await adminFetch('trigger-provision', { serviceId: s.id });
                                const json = await res.json().catch(() => ({}));
                                if (!res.ok) {
                                  setProvisionMsg(
                                    (json as { error?: string; detail?: string }).error ||
                                      'Auto-provisioning did not complete. Deliver credentials manually, or connect a node and retry.',
                                  );
                                  return;
                                }
                                setProvisionMsg('Auto-provision retry completed.');
                                loadDetail(detailData.order.id);
                              }}
                              className="px-2 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-semibold hover:bg-primary/20"
                            >
                              Retry Auto-Provision
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <form
                  className="pt-4 border-t border-border/50 space-y-2 md:col-span-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const serviceId = detailData.services?.[0]?.id;
                    if (!serviceId) {
                      setProvisionMsg('Click Approve & Manual Setup first. That creates the service row this form updates.');
                      return;
                    }
                    if (!window.confirm('Deliver these credentials to the customer service?')) return;
                    setProvisioning(true);
                    setProvisionMsg('');
                    const res = await adminFetch('deliver-credentials', {
                      serviceId,
                      hostname: provision.hostname,
                      ip_address: provision.ip_address,
                      username: provision.username,
                      password: provision.password || undefined,
                      ssh_port: Number(provision.ssh_port || 22),
                      guacamole_connection_id: provision.guacamole_connection_id,
                      web_console_url: provision.web_console_url,
                      console_username: provision.console_username || undefined,
                      console_password: provision.console_password || undefined,
                    });
                    const json = await res.json().catch(() => ({}));
                    setProvisioning(false);
                    setProvisionMsg(
                      res.ok
                        ? ((json as { emailed?: boolean }).emailed
                            ? 'Credentials saved and customer notified by email.'
                            : 'Credentials saved. Customer can open them in the portal (mail may be unset).')
                        : (json as { error?: string }).error || 'Save failed'
                    );
                    if (res.ok) loadDetail(detailData.order.id);
                  }}
                >
                  <p className="text-[13px] font-semibold text-foreground">Deliver credentials</p>
                  <p className="text-[11px] text-muted-foreground">
                    Updates the service on this order via deliver-credentials. Leave console URL blank unless Guacamole is configured.
                  </p>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    <input className="rounded border border-border bg-background px-2 py-1.5 text-[12px]" placeholder="Hostname" value={provision.hostname} onChange={(e) => setProvision({ ...provision, hostname: e.target.value })} />
                    <input className="rounded border border-border bg-background px-2 py-1.5 text-[12px]" placeholder="IP address" value={provision.ip_address} onChange={(e) => setProvision({ ...provision, ip_address: e.target.value })} />
                    <input className="rounded border border-border bg-background px-2 py-1.5 text-[12px]" placeholder="SSH user" value={provision.username} onChange={(e) => setProvision({ ...provision, username: e.target.value })} />
                    <input className="rounded border border-border bg-background px-2 py-1.5 text-[12px]" placeholder="SSH password (blank keeps existing)" type="password" value={provision.password} onChange={(e) => setProvision({ ...provision, password: e.target.value })} />
                    <input className="rounded border border-border bg-background px-2 py-1.5 text-[12px]" placeholder="SSH port" value={provision.ssh_port} onChange={(e) => setProvision({ ...provision, ssh_port: e.target.value })} />
                    <input className="rounded border border-border bg-background px-2 py-1.5 text-[12px]" placeholder="Guacamole connection id" value={provision.guacamole_connection_id} onChange={(e) => setProvision({ ...provision, guacamole_connection_id: e.target.value })} />
                    <input className="rounded border border-border bg-background px-2 py-1.5 text-[12px]" placeholder="Guacamole user" autoComplete="off" value={provision.console_username} onChange={(e) => setProvision({ ...provision, console_username: e.target.value })} />
                    <input className="rounded border border-border bg-background px-2 py-1.5 text-[12px]" placeholder="Guacamole password" type="password" autoComplete="new-password" value={provision.console_password} onChange={(e) => setProvision({ ...provision, console_password: e.target.value })} />
                    <input className="rounded border border-border bg-background px-2 py-1.5 text-[12px] sm:col-span-2 lg:col-span-1" placeholder="Console URL" value={provision.web_console_url} onChange={(e) => setProvision({ ...provision, web_console_url: e.target.value })} />
                  </div>
                  <button type="submit" disabled={provisioning} className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-[12px] font-medium disabled:opacity-50">
                    {provisioning ? 'Saving…' : 'Save server and console'}
                  </button>
                  {provisionMsg && <p className="text-[12px] text-muted-foreground">{provisionMsg}</p>}
                </form>
                
                {detailData.attempts?.length > 0 && (
                  <div className="pt-4 border-t border-border/50">
                    <p className="text-[13px] font-semibold text-foreground mb-2">Payment attempts</p>
                    <div className="space-y-1.5">
                      {detailData.attempts.map((t: { id: string; gateway?: string; status?: string; created_at?: string; metadata?: { reason?: string } }) => (
                        <div key={t.id} className="text-[12px] flex items-center justify-between gap-3 bg-background border border-border p-2 rounded-md">
                          <div className="min-w-0">
                            <p className="capitalize text-foreground font-medium">{String(t.gateway || 'payment').replace(/_/g, ' ')}</p>
                            <p className="text-[10px] text-muted-foreground">{t.created_at ? new Date(t.created_at).toLocaleString() : ''}{t.metadata?.reason ? ` · ${t.metadata.reason}` : ''}</p>
                          </div>
                          <span className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${statusColors[String(t.status)] || ''}`}>{t.status}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {detailData.transactions?.length > 0 && (
                  <div className="pt-4 border-t border-border/50">
                    <p className="text-[13px] font-semibold text-foreground mb-2">Audit Ledger (Transactions)</p>
                    <div className="space-y-1.5">
                      {detailData.transactions.map((t: any) => (
                        <div key={t.id} className="text-[12px] flex items-center justify-between bg-background border border-border p-2 rounded-md shadow-sm">
                          <div className="flex flex-col">
                            <span className="capitalize text-foreground font-medium">{t.gateway || t.payment_method || t.invoice_number || 'Invoice'}</span>
                            <span className="text-[10px] text-muted-foreground">{new Date(t.created_at).toLocaleDateString()}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-semibold text-foreground">₹{Number(t.amount).toLocaleString('en-IN')}</span>
                            <span className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${statusColors[t.status] || ''}`}>{t.status}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : refundModal ? (
        <div className="rounded-lg bg-background border border-border shadow-sm animate-fade-in max-w-xl mx-auto mt-8">
          <div className="flex items-center justify-between p-4 border-b border-border/50 bg-muted/10">
            <h3 className="text-[14px] font-semibold text-foreground">Exceptional refund (internal only)</h3>
            <button onClick={() => { setRefundModal(null); setRefundReason(''); }} className="px-3 py-1.5 rounded-md bg-muted text-muted-foreground hover:text-foreground text-[12px] font-medium transition-colors">
              Cancel
            </button>
          </div>
          <div className="p-4">
            <div className="bg-amber-500/10 border border-amber-500/20 rounded-md p-3 mb-4">
              <p className="text-[12px] text-amber-600 font-medium">Public policy: all sales are final. Customers are not entitled to refunds.</p>
              <p className="text-[11px] text-amber-600/80 mt-1">
                Use this only for rare goodwill/chargeback/ops exceptions. Gateway refund needs a Razorpay payment id; otherwise use mark-only.
              </p>
            </div>
            <div className="mb-4 space-y-2">
              <label className="text-[12px] font-medium mb-1.5 block text-foreground">Exception justification (required)</label>
              <textarea value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="e.g. Chargeback case #… / founder-approved goodwill — never customer entitlement" className="w-full bg-background border border-border rounded-md px-3 py-2 text-[13px] focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all" rows={3} />
              <label className="flex items-center gap-2 text-[12px] text-muted-foreground">
                <input type="checkbox" checked={refundMarkOnly} onChange={(e) => setRefundMarkOnly(e.target.checked)} />
                Record manual refund only (no Razorpay API call) — for bank/UPI or missing payment id
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => { setRefundModal(null); setRefundReason(''); setRefundMarkOnly(false); }} className="px-4 py-1.5 rounded-md bg-muted text-foreground text-[12px] font-medium hover:bg-muted/80 transition-colors">Abort</button>
              <button
                onClick={async () => {
                  const id = refundModal;
                  const reason = refundReason;
                  const markOnly = refundMarkOnly;
                  const ok = await refundOrder(id, reason, markOnly);
                  if (ok) {
                    setRefundModal(null);
                    setRefundReason('');
                    setRefundMarkOnly(false);
                  }
                }}
                disabled={actionLoading === refundModal || refundReason.trim().length < 12}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-md bg-destructive text-destructive-foreground text-[12px] font-medium hover:bg-destructive/90 disabled:opacity-50 transition-colors"
              >
                {actionLoading === refundModal ? <Loader2 className="h-3 w-3 animate-spin" /> : <RotateCcw className="h-3 w-3" />} Record exceptional refund
              </button>
            </div>
          </div>
        </div>
      ) : loadError ? null : desk.filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/50 p-12 text-center animate-fade-in bg-muted/5"><CreditCard className="h-8 w-8 text-muted-foreground/30 mx-auto mb-3" /><p className="text-[13px] text-muted-foreground">No orders matching criteria.</p></div>
      ) : (
        <div className="rounded-lg bg-background border border-border shadow-sm overflow-hidden animate-fade-in">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border/50 bg-muted/20 text-[10px] text-muted-foreground uppercase tracking-wider">
                  <th className="px-3 py-2 font-medium w-8">
                    <SelectAll all={desk.visible.map((o) => String(o.id))} ids={selectedIds} onChange={setSelectedIds} />
                  </th>
                  <th className="px-4 py-2 font-medium">Identifier</th>
                  <th className="px-4 py-2 font-medium">Plan / Customer</th>
                  <th className="px-4 py-2 font-medium">Billing</th>
                  <th className="px-4 py-2 font-medium text-right">Total (₹)</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium text-right">Timestamp</th>
                  <th className="px-4 py-2 font-medium text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="text-[12px]">
                {desk.visible.map((order) => (
                  <tr key={order.id as string} className="border-b border-border/30 hover:bg-muted/10 transition-colors last:border-0">
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(order.id as string)}
                        onChange={() => toggleSelect(order.id as string)}
                        aria-label={`Select order ${(order.id as string).slice(0, 8)}`}
                      />
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-muted-foreground">
                      <button type="button" className="hover:underline" onClick={() => loadDetail(order.id as string)}>{(order.id as string).slice(0, 8)}</button>
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-foreground">{order.plan_name as string}{order.renewal_service_id ? <span className="ml-1.5 rounded bg-muted px-1 text-[10px] text-muted-foreground">Renewal</span> : null}</p>
                      <p className="text-[11px] text-muted-foreground">{(order.user_email as string) || '—'}</p>
                      <RecordTags meta={meta.get(String(order.id))} />
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground capitalize">{order.billing_cycle as string}</td>
                    <td className="px-4 py-2.5 text-right font-medium text-foreground">₹{(order.total as number)?.toLocaleString('en-IN', { maximumFractionDigits: 2 }) || '—'}</td>
                    <td className="px-4 py-2.5">
                      <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${statusColors[order.status as string] || 'text-muted-foreground bg-muted'}`}>
                        {order.status as string}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right text-muted-foreground whitespace-nowrap" title={new Date(order.created_at as string).toLocaleString()}>
                      {new Date(order.created_at as string).toLocaleDateString()}
                      <span className="block text-[10px]">{relativeTime(order.created_at)}</span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => loadDetail(order.id as string)} className="p-1 rounded bg-muted/50 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors" title="Inspect & Setup">
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {(order.status === 'pending_verification' || order.status === 'paid') && (
                          <div className="inline-flex items-center gap-1 border-l border-border/50 pl-1 ml-1">
                            {effectiveMode === 'auto' && (
                              <button onClick={() => void runOrderAction(order.id as string, 'active', false, 'Approve and auto-provision this order')} disabled={actionLoading === order.id} className="px-1.5 py-1 rounded bg-green-500/10 hover:bg-green-500/20 text-green-600 text-[10px] font-semibold transition-colors" title="Approve & Auto-Provision">
                                {actionLoading === order.id ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Auto'}
                              </button>
                            )}
                            <button onClick={() => void runOrderAction(order.id as string, 'active', true, 'Approve this order for manual setup')} disabled={actionLoading === order.id} className="px-1.5 py-1 rounded bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 text-[10px] font-semibold transition-colors" title="Create service for manual setup">
                              Manual
                            </button>
                            <button onClick={() => void runOrderAction(order.id as string, 'cancelled', false, 'Reject and cancel this order')} disabled={actionLoading === order.id} className="p-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-600 transition-colors" title="Reject">
                              <XIcon className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                        {(order.status === 'pending_payment' || order.status === 'pending' || order.status === 'payment_failed' || order.status === 'payment_cancelled') && (
                          <button onClick={() => void runOrderAction(order.id as string, 'cancelled', false, 'Reject and cancel this order')} disabled={actionLoading === order.id} className="p-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-600 transition-colors" title="Cancel unpaid order">
                            <XIcon className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {(order.status === 'paid' || order.status === 'active') && (
                          <div className="inline-flex items-center border-l border-border/50 pl-1 ml-1">
                            <button onClick={() => setRefundModal(order.id as string)} disabled={actionLoading === order.id} className="p-1 rounded bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 transition-colors" title="Exceptional refund (internal — sales are final)">
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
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
      {!detailOrder && !refundModal && (
        <details className="rounded-lg border border-border p-3">
          <summary className="cursor-pointer text-[12.5px] font-medium">Operations tools</summary>
          <div className="mt-3"><OpsToolsBar /></div>
        </details>
      )}
    </div>
  );
}






