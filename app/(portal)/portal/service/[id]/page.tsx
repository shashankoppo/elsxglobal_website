'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { CONTACT } from '@/lib/contact';
import { STATIC_IP_ABSENT } from '@/lib/console/accessFields';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs } from '@/components/console/ConsoleKit';
import { DomainControls } from '@/components/domains/domain-controls';
import { customerServiceKind, customerServiceSituation } from '@/lib/portal/customerServiceSituation';
import { serviceProductDesk } from '@/lib/portal/serviceProductDesk';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  Copy, Check, ExternalLink, Eye, EyeOff, Loader2, RefreshCw, Server,
} from 'lucide-react';

type InvoiceRow = {
  id: string;
  invoice_number?: string;
  status?: string;
  total?: number;
  currency?: string;
  created_at?: string;
};

type ServiceDetail = {
  kind: 'service';
  service: {
    id: string;
    orderId: string | null;
    planId: string | null;
    planName: string;
    hostname: string | null;
    domain: string | null;
    status: string;
    setupStatus: string | null;
    provisioningMode: string;
    adapter: string | null;
    tier: string | null;
    billingCycle: string;
    createdLabel: string;
    issuedLabel?: string;
    renewsLabel: string;
    location: string | null;
    osTemplate: string | null;
    ipAddress: string | null;
    ipv6Address: string | null;
    controlPanelUrl: string | null;
    sshPort: number;
    sshUser: string;
    sshPublicKeySaved: boolean;
    allocation: { vcpu: string; ram: string; disk: string };
  };
  credentials: {
    state: string;
    label: string;
    login: string | null;
    password: string | null;
    consoleLogin?: string | null;
    consolePassword?: string | null;
    notes: string | null;
    deliveredByStaff: boolean;
  };
  registrar: {
    provider: string | null;
    status: string | null;
    expires: string | null;
    message: string | null;
    nameservers: string[];
    locked: boolean | null;
    privacy?: boolean | null;
    lifecycle: { state: string; label: string } | null;
  } | null;
  registrarLive?: boolean | null;
  registrarMessage?: string | null;
  console: { url: string | null; mode: string; reason: string | null; bound: boolean };
  capabilities: {
    powerLive: boolean;
    metricsPossible: boolean;
    consoleBound: boolean;
    firewallLive: boolean;
    osReinstallLive: boolean;
    staffManaged: boolean;
  };
  order: { id: string; status: string | null; paymentStatus: string | null; billingCycle: string } | null;
  invoices: InvoiceRow[];
  hostInventory?: {
    mailboxes: Array<Record<string, unknown>>;
    dnsRecords: Array<Record<string, unknown>>;
    certificates: Array<Record<string, unknown>>;
  };
  links: { billing: string; invoices: string; support: string; services: string; console: string };
};

type OrderDetail = {
  kind: 'order';
  order: {
    id: string;
    planName: string;
    status: string;
    billingCycle: string;
    domain: string | null;
    location: string | null;
    total: number | null;
    currency: string;
    createdLabel: string;
  };
  invoices: InvoiceRow[];
  links: { billing: string; invoices: string; support: string; services: string };
};

type MetricsPayload = {
  available?: boolean;
  reason?: string;
  cpu?: number | null;
  ram?: number | null;
  disk?: number | null;
  cpuPercent?: number | null;
  memoryUsedMb?: number | null;
  memoryTotalMb?: number | null;
  diskUsedGb?: number | null;
  diskTotalGb?: number | null;
  network?: { in?: number | null; out?: number | null } | null;
  last_updated?: string;
};

function metricLabel(value: number | null | undefined, suffix = ''): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${value}${suffix}` : 'Unavailable';
}

function apiError(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string') return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

export default function ServiceDetailPage() {
  const params = useParams();
  const router = useRouter();
  const serviceId = String(params.id || '');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<ServiceDetail | OrderDetail | null>(null);
  const [metrics, setMetrics] = useState<MetricsPayload | null>(null);
  const [metricsError, setMetricsError] = useState('');
  const [metricsLoading, setMetricsLoading] = useState(false);
  const [copied, setCopied] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConsolePassword, setShowConsolePassword] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [mailboxLocal, setMailboxLocal] = useState('');
  const [mailboxPassword, setMailboxPassword] = useState('');
  const [dnsType, setDnsType] = useState('A');
  const [dnsName, setDnsName] = useState('@');
  const [dnsValue, setDnsValue] = useState('');
  const [hostActionBusy, setHostActionBusy] = useState(false);
  const [sshPublicKey, setSshPublicKey] = useState('');
  const [hostnameDraft, setHostnameDraft] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [revealedPassword, setRevealedPassword] = useState('');
  const [snapshotName, setSnapshotName] = useState('');
  const [deskTab, setDeskTab] = useState<'overview' | 'access' | 'network' | 'host' | 'monitor' | 'billing'>('overview');

  const copy = async (value: string, key: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(key);
    setTimeout(() => setCopied(''), 1600);
  };

  const loadDetail = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    setError('');
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace(`/portal/login?redirect=${encodeURIComponent(`/portal/service/${serviceId}`)}`);
        return;
      }
      const res = await fetch(`/api/portal/services/${encodeURIComponent(serviceId)}`);
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) {
        router.replace(`/portal/login?redirect=${encodeURIComponent(`/portal/service/${serviceId}`)}`);
        return;
      }
      if (!res.ok) {
        setDetail(null);
        setError(apiError(json, 'This service could not be loaded.'));
        return;
      }
      setDetail((json.data || json) as ServiceDetail | OrderDetail);
    } catch {
      setDetail(null);
      setError('This service could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [router, serviceId]);

  const loadMetrics = useCallback(async () => {
    setMetricsError('');
    setMetricsLoading(true);
    try {
      const res = await fetch(`/api/portal/metrics/?serviceId=${encodeURIComponent(serviceId)}`, { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMetricsError(apiError(json, 'Telemetry could not be loaded.'));
        return;
      }
      setMetrics((json.data || json) as MetricsPayload);
    } catch {
      setMetricsError('Telemetry could not be loaded.');
    } finally {
      setMetricsLoading(false);
    }
  }, [serviceId]);

  useDeskSync({
    path: '/portal/service',
    onRemoteChange: () => {
      void loadDetail({ silent: true });
      void loadMetrics();
    },
  });

  useEffect(() => {
    if (serviceId) void loadDetail();
  }, [loadDetail, serviceId]);

  useEffect(() => {
    if (detail?.kind === 'service' && customerServiceKind(detail.service) === 'compute') void loadMetrics();
  }, [detail, loadMetrics]);

  const runPower = async (action: 'start' | 'stop' | 'restart') => {
    if (detail?.kind !== 'service' || !detail.capabilities.powerLive) return;
    setActionBusy(true);
    setActionMessage('');
    try {
      const res = await fetch('/api/portal/server-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceId, action }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionMessage(apiError(json, 'The hypervisor did not apply that power action.'));
        return;
      }
      setActionMessage(json.message || 'Power action applied.');
      await loadDetail();
      await loadMetrics();
    } catch {
      setActionMessage('The hypervisor did not apply that power action.');
    } finally {
      setActionBusy(false);
    }
  };

  const runHostAction = async (action: string, extra: Record<string, unknown>) => {
    setHostActionBusy(true);
    setActionMessage('');
    try {
      const res = await fetch('/api/portal/server-action/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceId, action, ...extra }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionMessage(apiError(json, 'That host action did not complete.'));
        return;
      }
      setActionMessage(typeof json.message === 'string' ? json.message : 'Host action saved.');
      if (typeof json.password === 'string' && json.password) setRevealedPassword(json.password);
      if (action === 'create_email_account') {
        setMailboxLocal('');
        setMailboxPassword('');
      }
      if (action === 'add_dns_record') setDnsValue('');
      if (action === 'update_ssh_key') setSshPublicKey('');
      if (action === 'reset_password') setResetPassword('');
      await loadDetail({ silent: true });
    } catch {
      setActionMessage('That host action did not complete.');
    } finally {
      setHostActionBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-signal" />
      </div>
    );
  }

  if (error) {
    return (
      <ConsoleEmpty
        title="Service unavailable"
        hint={error}
        action={
          <div className="flex gap-2">
            <ConsoleBtn onClick={() => void loadDetail()}>Retry</ConsoleBtn>
            <Link href="/portal/service" className="console-btn">All services</Link>
          </div>
        }
      />
    );
  }

  if (!detail) {
    return (
      <ConsoleEmpty
        title="Service not found"
        hint="This record is missing or is not on your account."
        action={<Link href="/portal/service" className="console-btn">All services</Link>}
      />
    );
  }

  if (detail.kind === 'order') {
    return (
      <div className="space-y-6">
        <ConsolePageHeader
          title={detail.order.planName}
          description="This is a purchase. The matching product record appears after payment is recorded."
          breadcrumbs={[
            { href: '/portal/service', label: 'My services' },
            { label: 'Purchase' },
          ]}
        />
        <div className="v4-panel rounded-2xl p-6 space-y-4">
          <dl className="grid sm:grid-cols-2 gap-3 text-sm">
            <CopyField label="Order ID" value={detail.order.id} copied={copied === 'order'} onCopy={() => copy(detail.order.id, 'order')} />
            <Info label="Status" value={detail.order.status} />
            <Info label="Billing cycle" value={detail.order.billingCycle} />
            <Info label="Created" value={detail.order.createdLabel} />
            <Info label="Location" value={detail.order.location || 'Assigned after approval'} />
            <Info
              label="Total"
              value={`${detail.order.currency} ${Number(detail.order.total || 0).toLocaleString('en-IN')}`}
            />
          </dl>
          <InvoiceList invoices={detail.invoices} />
          <div className="flex flex-wrap gap-2">
            <Link href="/portal/billing" className="console-btn" data-variant="primary">Billing</Link>
            <Link href="/portal/support" className="console-btn">Support</Link>
            <Link href="/portal/service" className="console-btn">All services</Link>
          </div>
        </div>
      </div>
    );
  }

  const svc = detail.service;
  const sshCmd = svc.ipAddress
    ? `ssh ${svc.sshUser}@${svc.ipAddress}${svc.sshPort !== 22 ? ` -p ${svc.sshPort}` : ''}`
    : '';
  const metricsAvailable = metrics?.available === true;
  const kind = customerServiceKind(svc);
  const desk = serviceProductDesk({ ...svc, id: svc.id });
  const situation = customerServiceSituation({
    kind,
    status: svc.status,
    setupStatus: svc.setupStatus,
    credentialState: detail.credentials.state,
    hostname: svc.hostname,
    domain: svc.domain,
    ipAddress: svc.ipAddress,
    consoleUrl: detail.console.url,
    credentialsDelivered: detail.credentials.deliveredByStaff,
  });

  return (
    <div className="space-y-6">
      <ConsolePageHeader
        title={svc.hostname || svc.planName}
        description={situation.nextAction}
        breadcrumbs={[
          { href: '/portal/service', label: 'My services' },
          { label: svc.hostname || svc.planName },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn onClick={() => { void loadDetail(); void loadMetrics(); }}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </ConsoleBtn>
            {situation.showPower && detail.capabilities.powerLive ? (
              <>
                <ConsoleBtn disabled={actionBusy} onClick={() => void runPower('start')}>Start</ConsoleBtn>
                <ConsoleBtn disabled={actionBusy} onClick={() => void runPower('restart')}>Reboot</ConsoleBtn>
                <ConsoleBtn disabled={actionBusy} variant="danger" onClick={() => void runPower('stop')}>Stop</ConsoleBtn>
              </>
            ) : null}
            {situation.showConsole ? (
              <Link href={detail.links.console} className="console-btn" data-variant="primary">
                Browser console
              </Link>
            ) : null}
          </div>
        }
        metrics={[
          { label: 'Status', value: svc.status },
          { label: 'Renews', value: svc.renewsLabel },
          { label: 'Billing', value: svc.billingCycle },
          { label: 'Product', value: desk.label },
        ]}
      />

      <ConsoleTabs
        items={[
          { label: 'Overview', active: deskTab === 'overview', onClick: () => setDeskTab('overview') },
          ...(situation.showServerAccess ? [{ label: 'Access', active: deskTab === 'access', onClick: () => setDeskTab('access') }] : []),
          ...((situation.showRegistrar || situation.showMailboxes || situation.showDns || situation.showCertificate)
            ? [{ label: kind === 'domain' ? 'Registrar' : 'Network', active: deskTab === 'network', onClick: () => setDeskTab('network') }]
            : []),
          ...(situation.showHostTools ? [{ label: 'Host tools', active: deskTab === 'host', onClick: () => setDeskTab('host') }] : []),
          ...(situation.showTelemetry ? [{ label: 'Monitor', active: deskTab === 'monitor', onClick: () => setDeskTab('monitor') }] : []),
          { label: 'Billing', active: deskTab === 'billing', onClick: () => setDeskTab('billing') },
        ]}
      />

      {deskTab === 'overview' ? (
      <section className="v4-panel rounded-2xl p-6 space-y-4">
        <h2 className="text-sm font-semibold text-text-primary-v4 flex items-center gap-2">
          <Server className="h-4 w-4 text-signal" /> {desk.label}
        </h2>
        <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
          <Info label="Plan" value={svc.planName} />
          <Info label="Status" value={svc.status} />
          <Info label={kind === 'domain' ? 'Domain' : kind === 'compute' || kind === 'hosting' || kind === 'wordpress' ? 'Hostname' : 'Account record'} value={svc.hostname || svc.domain || (kind === 'compute' ? 'Assigned after staff delivery' : 'Not required for this product')} />
          <Info label="Renews" value={svc.renewsLabel} />
          {kind === 'compute' ? <Info label="Operating system" value={svc.osTemplate || 'Chosen when the server is saved'} /> : null}
          {kind === 'compute' ? <Info label="Plan size" value={`${svc.allocation.vcpu} · ${svc.allocation.ram} · ${svc.allocation.disk}`} /> : null}
          {situation.showAssignedIp ? <Info label="Assigned IPv4" value={svc.ipAddress || 'Not assigned yet'} /> : null}
          {desk.usesPanel && svc.controlPanelUrl ? <Info label="Panel" value={svc.controlPanelUrl} /> : null}
        </dl>
        {desk.portalHref !== `/portal/service/${svc.id}` && kind !== 'domain' ? (
          <div className="flex flex-wrap gap-2">
            <Link href={desk.portalHref} className="console-btn" data-variant="primary">
              Open {desk.label} desk
            </Link>
            {kind === 'email' ? <Link href="/portal/email" className="console-btn">Mailbox desk</Link> : null}
          </div>
        ) : kind === 'email' ? (
          <Link href="/portal/email" className="console-btn" data-variant="primary">Open mailbox desk</Link>
        ) : kind === 'backup' ? (
          <Link href={`/portal/support?service=${encodeURIComponent(svc.id)}`} className="console-btn" data-variant="primary">Confirm backup coverage</Link>
        ) : kind === 'ssl' ? (
          <p className="text-sm text-text-secondary-v4">Save a hostname on this record, then request a certificate from the Network tab. Issuance uses the configured hosting panel.</p>
        ) : null}
        <details className="rounded-xl border border-hairline bg-ink p-3">
          <summary className="cursor-pointer text-xs text-text-secondary-v4">Record identifiers</summary>
          <dl className="mt-3 grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
            <CopyField label="Service ID" value={svc.id} copied={copied === 'svc'} onCopy={() => copy(svc.id, 'svc')} />
            {svc.orderId ? (
              <CopyField label="Order ID" value={svc.orderId} copied={copied === 'order'} onCopy={() => copy(svc.orderId || '', 'order')} />
            ) : (
              <Info label="Order ID" value="Not linked" />
            )}
            <Info label="Created" value={svc.createdLabel} />
            <Info label="Issued" value={svc.issuedLabel || svc.createdLabel} />
            <Info label="Location" value={svc.location || 'Not recorded'} />
            <Info label="Fulfillment" value={detail.capabilities.staffManaged ? 'Manual / staff delivery' : `Adapter ${svc.adapter}`} />
          </dl>
        </details>
      </section>
      ) : null}

      {deskTab === 'network' && situation.showRegistrar && (
        <section className="v4-panel rounded-2xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-text-primary-v4">Registrar</h2>
          <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
            <Info label="Domain" value={svc.domain || svc.hostname || 'Not recorded'} />
            <Info label="Registrar status" value={detail.registrar?.status || 'Waiting for registration'} />
            <Info label="Lifecycle" value={detail.registrar?.lifecycle?.label || 'Registrar state is not confirmed'} />
            <Info label="Provider" value={detail.registrar?.provider || 'Not recorded'} />
            <Info label="Registry expiry" value={detail.registrar?.expires || 'Not recorded'} />
            <Info label="Transfer lock" value={detail.registrar?.locked == null ? 'Not recorded' : detail.registrar.locked ? 'Locked' : 'Unlocked'} />
            <Info label="Nameservers" value={detail.registrar?.nameservers?.length ? detail.registrar.nameservers.join(', ') : 'Not recorded'} />
          </dl>
          <p className="text-sm text-text-secondary-v4">{detail.registrar?.message || 'Registration stays pending until NameSilo or staff confirm the name.'}</p>
          <DomainControls
            serviceId={svc.id}
            domain={String(svc.domain || svc.hostname || '').toLowerCase()}
            transferring={detail.registrar?.status === 'transfer_pending'}
            nameservers={detail.registrar?.nameservers || []}
            locked={detail.registrar?.locked ?? null}
            privacy={detail.registrar?.privacy ?? null}
            registered={detail.registrar?.status === 'registered'}
            connected={detail.registrarLive !== false}
            connectedMessage={detail.registrarMessage}
            onDone={() => void loadDetail({ silent: true })}
          />
        </section>
      )}

      {deskTab === 'access' && situation.showServerAccess ? (
      <section className="v4-panel rounded-2xl p-6 space-y-4">
        <h2 className="text-sm font-semibold text-text-primary-v4">Access</h2>
        <p className="text-sm text-text-secondary-v4">{detail.credentials.label}</p>
        <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
          <Info label="Delivery state" value={detail.credentials.state.replace(/_/g, ' ')} />
          <CopyField
            label={kind === 'compute' ? 'Server login (SSH/RDP)' : 'Panel or service login'}
            value={detail.credentials.login || 'Not saved'}
            copied={copied === 'login'}
            onCopy={detail.credentials.login ? () => copy(detail.credentials.login || '', 'login') : undefined}
          />
          <div className="rounded-xl border border-hairline bg-ink p-3">
            <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold">{kind === 'compute' ? 'Server password (SSH/RDP)' : 'Panel or service password'}</p>
            <div className="mt-1 flex items-center gap-2">
              <p className="font-mono text-sm break-all">
                {detail.credentials.password ? (showPassword ? detail.credentials.password : '••••••••') : 'Not saved'}
              </p>
              {detail.credentials.password ? (
                <>
                  <button type="button" onClick={() => setShowPassword((v) => !v)} className="text-text-muted-v4">
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                  <button type="button" onClick={() => copy(detail.credentials.password || '', 'pass')} className="text-signal">
                    {copied === 'pass' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  </button>
                </>
              ) : null}
            </div>
          </div>
          {kind === 'compute' ? (
          <CopyField
            label="Static IPv4"
            value={svc.ipAddress || STATIC_IP_ABSENT}
            copied={copied === 'ip'}
            onCopy={svc.ipAddress ? () => copy(svc.ipAddress || '', 'ip') : undefined}
          />
          ) : null}
          {kind === 'compute' ? <Info label="SSH user" value={`${svc.sshUser} · port ${svc.sshPort}`} /> : null}
          {kind === 'compute' ? (sshCmd ? (
            <CopyField label="SSH command" value={sshCmd} copied={copied === 'ssh'} onCopy={() => copy(sshCmd, 'ssh')} />
          ) : (
            <Info label="SSH command" value="Available after a static IPv4 is saved" />
          )) : null}
          {kind !== 'compute' && svc.controlPanelUrl ? (
            <CopyField label="Panel URL" value={svc.controlPanelUrl} copied={copied === 'panel'} onCopy={() => copy(svc.controlPanelUrl || '', 'panel')} />
          ) : null}
        </dl>
        {kind === 'compute' && (detail.credentials.consoleLogin || detail.credentials.consolePassword) ? (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-text-primary-v4">Web console login</h3>
            <p className="text-xs text-text-secondary-v4">Use these to sign in to the browser console. They are separate from the server login.</p>
            <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
              <CopyField
                label="Console username"
                value={detail.credentials.consoleLogin || 'Not saved'}
                copied={copied === 'console-login'}
                onCopy={detail.credentials.consoleLogin ? () => copy(detail.credentials.consoleLogin || '', 'console-login') : undefined}
              />
              <div className="rounded-xl border border-hairline bg-ink p-3">
                <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold">Console password</p>
                <div className="mt-1 flex items-center gap-2">
                  <p className="font-mono text-sm break-all">
                    {detail.credentials.consolePassword ? (showConsolePassword ? detail.credentials.consolePassword : '••••••••') : 'Not saved'}
                  </p>
                  {detail.credentials.consolePassword ? (
                    <>
                      <button type="button" onClick={() => setShowConsolePassword((v) => !v)} className="text-text-muted-v4" aria-label="Show console password">
                        {showConsolePassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                      <button type="button" onClick={() => copy(detail.credentials.consolePassword || '', 'console-pass')} className="text-signal" aria-label="Copy console password">
                        {copied === 'console-pass' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            </dl>
          </div>
        ) : null}
        {detail.credentials.notes ? (
          <p className="text-xs text-text-secondary-v4 whitespace-pre-wrap">{detail.credentials.notes}</p>
        ) : null}
        {kind === 'compute' ? (
          <>
        {!detail.console.url ? (
          <p className="text-xs text-text-muted-v4">
            {detail.console.reason || 'This server does not have a browser console session yet.'}
          </p>
        ) : (
          <a href={detail.console.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-signal">
            Open saved console URL <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
        <Link href={detail.links.console} className="inline-flex text-sm text-signal">
          Open console desk
        </Link>
          </>
        ) : svc.controlPanelUrl ? (
          <a href={svc.controlPanelUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-signal">
            Open panel <ExternalLink className="h-3.5 w-3.5" />
          </a>
        ) : null}
      </section>
      ) : null}

      {deskTab === 'network' && (situation.showMailboxes || situation.showDns || situation.showCertificate) ? (
      <section className="v4-panel rounded-2xl p-6 space-y-4">
        <h2 className="text-sm font-semibold text-text-primary-v4">Mailbox, DNS, and certificate</h2>
        <p className="text-sm text-text-secondary-v4">
          These actions use the signed-in server-action desk. Mailboxes wait until credentials are delivered. A domain or hostname must already be saved on this service. Certificate issuance talks to the panel adapter when one is allocated.
        </p>
        {!(svc.domain || svc.hostname) ? (
          <p className="text-sm text-text-muted-v4">Save a domain or hostname on this service before mailbox, DNS, or certificate actions.</p>
        ) : (
          <div className="space-y-4">
            {situation.showMailboxes ? (
            <form
              className="grid sm:grid-cols-3 gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void runHostAction('create_email_account', { localPart: mailboxLocal, password: mailboxPassword });
              }}
            >
              <input className="w-full rounded-xl border border-hairline bg-ink px-3 py-2 text-sm" placeholder="mailbox local part" value={mailboxLocal} onChange={(e) => setMailboxLocal(e.target.value)} />
              <input className="w-full rounded-xl border border-hairline bg-ink px-3 py-2 text-sm" type="password" placeholder="mailbox password" value={mailboxPassword} onChange={(e) => setMailboxPassword(e.target.value)} />
              <button type="submit" disabled={hostActionBusy || !mailboxLocal.trim()} className="v4-btn-primary px-3 py-2 text-xs">
                Create mailbox
              </button>
            </form>
            ) : null}
            {situation.showDns ? (
            <form
              className="grid sm:grid-cols-4 gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void runHostAction('add_dns_record', { type: dnsType, name: dnsName, value: dnsValue });
              }}
            >
              <select className="w-full rounded-xl border border-hairline bg-ink px-3 py-2 text-sm" value={dnsType} onChange={(e) => setDnsType(e.target.value)}>
                <option>A</option>
                <option>AAAA</option>
                <option>CNAME</option>
                <option>MX</option>
                <option>TXT</option>
              </select>
              <input className="w-full rounded-xl border border-hairline bg-ink px-3 py-2 text-sm" placeholder="name" value={dnsName} onChange={(e) => setDnsName(e.target.value)} />
              <input className="w-full rounded-xl border border-hairline bg-ink px-3 py-2 text-sm" placeholder="value" value={dnsValue} onChange={(e) => setDnsValue(e.target.value)} />
              <button type="submit" disabled={hostActionBusy || !dnsValue.trim()} className="v4-btn-secondary px-3 py-2 text-xs">
                Add DNS record
              </button>
            </form>
            ) : null}
            {situation.showCertificate ? (
            <button
              type="button"
              disabled={hostActionBusy}
              onClick={() => void runHostAction('request_certificate', {})}
              className="v4-btn-secondary px-3 py-2 text-xs"
            >
              Request certificate
            </button>
            ) : null}
            {situation.showMailboxes && (detail.hostInventory?.mailboxes || []).length > 0 ? (
              <ul className="space-y-2 text-sm">
                {(detail.hostInventory?.mailboxes || []).map((row) => (
                  <li key={String(row.id)} className="flex items-center justify-between gap-2 rounded-xl border border-hairline px-3 py-2">
                    <span>{String(row.local_part || '')}@{String(row.domain || '')}</span>
                    <button type="button" disabled={hostActionBusy} className="text-xs text-error" onClick={() => void runHostAction('delete_email_account', { accountId: row.id })}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            ) : situation.showMailboxes ? (
              <p className="text-xs text-text-muted-v4">No mailboxes are stored for this domain yet.</p>
            ) : null}
            {situation.showDns && (detail.hostInventory?.dnsRecords || []).length > 0 ? (
              <ul className="space-y-2 text-sm">
                {(detail.hostInventory?.dnsRecords || []).map((row) => (
                  <li key={String(row.id)} className="flex items-center justify-between gap-2 rounded-xl border border-hairline px-3 py-2">
                    <span>{String(row.type || '')} {String(row.name || '')} → {String(row.value || '')}</span>
                    <button type="button" disabled={hostActionBusy} className="text-xs text-error" onClick={() => void runHostAction('delete_dns_record', { recordId: row.id })}>
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            ) : situation.showDns ? (
              <p className="text-xs text-text-muted-v4">No DNS records are stored for this domain yet.</p>
            ) : null}
            {(detail.hostInventory?.certificates || []).length > 0 ? (
              <ul className="space-y-1 text-xs text-text-secondary-v4">
                {(detail.hostInventory?.certificates || []).map((row) => (
                  <li key={String(row.id)}>{String(row.domain || '')} · {String(row.status || '')}</li>
                ))}
              </ul>
            ) : null}
          </div>
        )}
      </section>
      ) : null}

      {deskTab === 'host' && situation.showHostTools ? (
      <section className="v4-panel rounded-2xl p-6 space-y-4">
        <h2 className="text-sm font-semibold text-text-primary-v4">Hostname, SSH key, password, snapshot</h2>
        <div className="space-y-4">
        <h2 className="sr-only">Access and hostname</h2>
        <p className="text-sm text-text-secondary-v4">
          These actions call the signed-in server-action desk. Password reset needs delivered credentials and a live panel adapter. SSH keys and hostname are saved on this service.
        </p>
        <form
          className="grid sm:grid-cols-[1fr_auto] gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void runHostAction('update_hostname', { hostname: hostnameDraft || svc.hostname || '' });
          }}
        >
          <input className="w-full rounded-xl border border-hairline bg-ink px-3 py-2 text-sm" placeholder={svc.hostname || 'hostname'} value={hostnameDraft} onChange={(e) => setHostnameDraft(e.target.value)} />
          <button type="submit" disabled={hostActionBusy || !(hostnameDraft || svc.hostname)} className="v4-btn-secondary px-3 py-2 text-xs">Save hostname</button>
        </form>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void runHostAction('update_ssh_key', { sshPublicKey });
          }}
        >
          <textarea className="w-full rounded-xl border border-hairline bg-ink px-3 py-2 text-sm min-h-[72px]" placeholder="ssh-ed25519 AAAA... comment" value={sshPublicKey} onChange={(e) => setSshPublicKey(e.target.value)} />
          <button type="submit" disabled={hostActionBusy || !sshPublicKey.trim()} className="v4-btn-secondary px-3 py-2 text-xs">
            {svc.sshPublicKeySaved ? 'Replace SSH public key' : 'Save SSH public key'}
          </button>
        </form>
        <form
          className="grid sm:grid-cols-[1fr_auto] gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void runHostAction('reset_password', resetPassword.trim() ? { newPassword: resetPassword.trim() } : {});
          }}
        >
          <input className="w-full rounded-xl border border-hairline bg-ink px-3 py-2 text-sm" type="password" placeholder="Optional new password" value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} />
          <button type="submit" disabled={hostActionBusy} className="v4-btn-secondary px-3 py-2 text-xs">Reset password</button>
        </form>
        {revealedPassword ? (
          <p className="text-xs text-text-secondary-v4">New password (shown once): <span className="font-mono">{revealedPassword}</span></p>
        ) : null}
        <form
          className="grid sm:grid-cols-[1fr_auto] gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void runHostAction('snapshot', { snapshotName: snapshotName || undefined });
          }}
        >
          <input className="w-full rounded-xl border border-hairline bg-ink px-3 py-2 text-sm" placeholder="snapshot name" value={snapshotName} onChange={(e) => setSnapshotName(e.target.value)} />
          <button type="submit" disabled={hostActionBusy} className="v4-btn-secondary px-3 py-2 text-xs">Request snapshot</button>
        </form>
        </div>
      </section>
      ) : null}

      {deskTab === 'monitor' && situation.showTelemetry ? (
      <section className="v4-panel rounded-2xl p-6 space-y-4">
        <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-text-primary-v4">Telemetry</h2>
          <ConsoleBtn onClick={() => void loadMetrics()}>Refresh metrics</ConsoleBtn>
        </div>
        {metricsError ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 space-y-2">
            <p className="text-sm text-error">{metricsError}</p>
            <ConsoleBtn onClick={() => void loadMetrics()}>Retry telemetry</ConsoleBtn>
          </div>
        ) : null}
        {metricsLoading && !metrics ? (
          <p className="text-sm text-text-muted-v4" role="status">Loading live telemetry…</p>
        ) : null}
        {!metricsLoading && !metrics && !metricsError ? (
          <div className="rounded-xl border border-hairline bg-ink p-4">
            <p className="text-sm text-text-primary-v4">No telemetry sample yet</p>
            <p className="text-xs text-text-muted-v4 mt-1">Refresh metrics to request a live hypervisor sample. Unpublished values stay Unavailable.</p>
          </div>
        ) : null}
        {metrics && metricsAvailable ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
            <Info label="CPU" value={metricLabel(metrics.cpuPercent ?? metrics.cpu, '%')} />
            <Info
              label="Memory"
              value={
                metrics.memoryUsedMb != null
                  ? `${Math.round(metrics.memoryUsedMb)} / ${metrics.memoryTotalMb != null ? Math.round(metrics.memoryTotalMb) : 'Unavailable'} MB`
                  : metricLabel(metrics.ram, '%')
              }
            />
            <Info
              label="Disk"
              value={
                metrics.diskTotalGb != null
                  ? `${metrics.diskUsedGb != null ? metrics.diskUsedGb : 'Unavailable'} / ${metrics.diskTotalGb} GB`
                  : metricLabel(metrics.disk, '%')
              }
            />
            <Info
              label="Network"
              value={
                metrics.network
                  ? `${metricLabel(metrics.network.in)} in · ${metricLabel(metrics.network.out)} out`
                  : 'Unavailable'
              }
            />
            <Info label="Updated" value={metrics.last_updated ? new Date(metrics.last_updated).toLocaleString('en-IN') : 'Unavailable'} />
          </div>
        ) : metrics && !metricsAvailable ? (
          <div className="rounded-xl border border-hairline bg-ink p-4">
            <p className="text-sm text-text-primary-v4">Live telemetry is unavailable</p>
            <p className="text-xs text-text-muted-v4 mt-1">
              {metrics.reason || 'No hypervisor is reporting CPU, RAM, or disk for this server.'}
            </p>
          </div>
        ) : null}
        <h2 className="text-sm font-semibold text-text-primary-v4">Power</h2>
        {detail.capabilities.powerLive ? (
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn disabled={actionBusy} onClick={() => void runPower('start')}>Start</ConsoleBtn>
            <ConsoleBtn disabled={actionBusy} onClick={() => void runPower('restart')}>Restart</ConsoleBtn>
            <ConsoleBtn disabled={actionBusy} variant="danger" onClick={() => void runPower('stop')}>Stop</ConsoleBtn>
          </div>
        ) : (
          <p className="text-sm text-text-secondary-v4">
            Start, reboot, and stop stay pending while fulfillment is manual. Staff apply power changes after you open a ticket.
          </p>
        )}
        {actionMessage ? <p className="text-xs text-text-secondary-v4">{actionMessage}</p> : null}
        <p className="text-xs text-text-muted-v4">
          Firewall policy, OS reinstall, and cloud-init stay with staff or a live hypervisor adapter. This desk does not invent those buttons.
        </p>
        </div>
      </section>
      ) : actionMessage && deskTab !== 'overview' ? (
        <p className="text-xs text-text-secondary-v4">{actionMessage}</p>
      ) : null}

      {deskTab === 'overview' || deskTab === 'billing' ? (
      <section className="v4-panel rounded-2xl p-6 space-y-4">
        <h2 className="text-sm font-semibold text-text-primary-v4">Invoices and support</h2>
        <InvoiceList invoices={detail.invoices} />
        <div className="flex flex-wrap gap-2">
          <Link href="/portal/invoice" className="console-btn">All invoices</Link>
          <Link href="/portal/billing" className="console-btn">Billing</Link>
          <Link href={`/portal/support?service=${encodeURIComponent(svc.id)}`} className="console-btn">Open support</Link>
        </div>
        <p className="text-xs text-text-muted-v4">
          Engineering support: {CONTACT.email.support} · {CONTACT.phone.primary}
        </p>
      </section>
      ) : null}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-hairline bg-ink p-3">
      <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold">{label}</p>
      <p className="mt-1 font-medium text-text-primary-v4 break-words">{value}</p>
    </div>
  );
}

function CopyField({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  copied: boolean;
  onCopy?: () => void;
}) {
  return (
    <div className="rounded-xl border border-hairline bg-ink p-3">
      <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold">{label}</p>
      <div className="mt-1 flex items-start justify-between gap-2">
        <p className="font-mono text-sm text-text-primary-v4 break-all">{value}</p>
        {onCopy ? (
          <button type="button" onClick={onCopy} className="text-signal shrink-0" aria-label={`Copy ${label}`}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function InvoiceList({ invoices }: { invoices: InvoiceRow[] }) {
  if (!invoices.length) {
    return <p className="text-sm text-text-muted-v4">No invoices are linked to this order yet.</p>;
  }
  return (
    <ul className="space-y-2">
      {invoices.map((invoice) => (
        <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline px-3 py-2 text-sm">
          <span className="font-mono">{invoice.invoice_number || invoice.id}</span>
          <span className="text-text-muted-v4">{invoice.status || 'recorded'}</span>
          <Link href={`/portal/invoice/${invoice.id}`} className="text-signal hover:underline">
            Open invoice
          </Link>
        </li>
      ))}
    </ul>
  );
}
