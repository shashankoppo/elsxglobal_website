'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { adminFetch } from './admin-fetch';

type DomainService = {
  id: string;
  domain: string | null;
  plan_name: string | null;
  status: string | null;
  issued_at?: string | null;
  renewal_date?: string | null;
  registrar: {
    status?: string;
    expires?: string;
    locked?: boolean;
    privacy?: boolean;
    nameservers?: string[];
    message?: string;
  } | null;
  lifecycleLabel: string;
};

type DomainOperation = {
  id: string;
  domain: string;
  operation: string;
  status: string;
  response_detail?: string | null;
  created_at?: string | null;
};

export function DomainDesk({ showToast }: { showToast: (t: 'success' | 'error', m: string) => void }) {
  const [services, setServices] = useState<DomainService[]>([]);
  const [operations, setOperations] = useState<DomainOperation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [ns, setNs] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const selected = services.find((row) => row.id === selectedId) || null;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [serviceRes, opRes] = await Promise.all([
        adminFetch('list-domain-services', {}),
        adminFetch('list-domain-operations', {}),
      ]);
      const serviceJson = await serviceRes.json().catch(() => ({}));
      const opJson = await opRes.json().catch(() => ({}));
      if (!serviceRes.ok) {
        setServices([]);
        setError((serviceJson as { error?: string }).error || 'Domain services could not be loaded.');
      } else {
        const list = Array.isArray((serviceJson as { services?: DomainService[] }).services)
          ? (serviceJson as { services: DomainService[] }).services
          : [];
        setServices(list);
        setSelectedId((prev) => (prev && list.some((row) => row.id === prev) ? prev : list[0]?.id || null));
      }
      if (opRes.ok) {
        setOperations(Array.isArray((opJson as { operations?: DomainOperation[] }).operations)
          ? (opJson as { operations: DomainOperation[] }).operations
          : []);
      }
    } catch {
      setError('Domain desk could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setNs((selected?.registrar?.nameservers || []).join('\n'));
  }, [selected]);

  const run = async (domainAction: string, extra?: Record<string, unknown>) => {
    if (!selected) return;
    setBusy(domainAction);
    const res = await adminFetch('domain-control', { serviceId: selected.id, domainAction, ...extra });
    const body = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      showToast('error', (body as { error?: string }).error || 'Domain action failed');
      return;
    }
    showToast('success', (body as { message?: string }).message || 'NameSilo completed that action');
    await load();
  };

  const executeTransfer = async (operationId: string) => {
    setBusy(operationId);
    const res = await adminFetch('execute-domain-transfer', { operationId });
    const body = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      showToast('error', (body as { error?: string }).error || 'Transfer was not submitted');
      return;
    }
    showToast('success', (body as { message?: string }).message || 'Transfer submitted');
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold">Domain operations</h1>
          <p className="text-sm text-muted-foreground">
            NameSilo lock, nameservers, auth-code email, sync, and staff transfer submit. This desk is not an ICANN EPP adapter.
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-muted text-[12px]">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>
      {error ? <p className="text-sm text-red-500">{error}</p> : null}
      {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-border p-3 space-y-2 max-h-[420px] overflow-auto">
          {services.length === 0 && !loading ? <p className="text-sm text-muted-foreground">No domain services on file.</p> : null}
          {services.map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => setSelectedId(row.id)}
              className={`w-full text-left rounded-lg px-3 py-2 text-sm ${selectedId === row.id ? 'bg-muted' : 'hover:bg-muted/50'}`}
            >
              <div className="font-medium">{row.domain || 'Domain not recorded'}</div>
              <div className="text-[12px] text-muted-foreground">{row.lifecycleLabel}</div>
            </button>
          ))}
        </div>
        <div className="rounded-xl border border-border p-4 space-y-3">
          {selected ? (
            <>
              <p className="text-sm font-medium">{selected.domain}</p>
              <p className="text-[12px] text-muted-foreground">{selected.registrar?.message || selected.lifecycleLabel}</p>
              <p className="text-[12px]">Expiry: {selected.registrar?.expires || 'Not recorded'} · Lock: {selected.registrar?.locked == null ? 'Unknown' : selected.registrar.locked ? 'Locked' : 'Unlocked'}</p>
              <p className="text-[12px] text-muted-foreground">
                Issued: {selected.issued_at ? new Date(selected.issued_at).toLocaleString('en-IN') : 'Not recorded'} ·
                Renews: {selected.renewal_date ? new Date(selected.renewal_date).toLocaleDateString('en-IN') : 'Not recorded'}
              </p>
              <p className="text-[12px]">
                <a className="underline" href={`/admin/services/?q=${encodeURIComponent(selected.domain || selected.id)}`}>Open service desk for issued and renewal dates</a>
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={Boolean(busy)} onClick={() => void run('sync')} className="px-3 py-1.5 rounded-md bg-muted text-[12px]">Sync</button>
                <button type="button" disabled={Boolean(busy)} onClick={() => void run(selected.registrar?.locked ? 'unlock' : 'lock')} className="px-3 py-1.5 rounded-md bg-muted text-[12px]">
                  {selected.registrar?.locked ? 'Unlock' : 'Lock'}
                </button>
                <button type="button" disabled={Boolean(busy)} onClick={() => void run('email-auth-code')} className="px-3 py-1.5 rounded-md bg-muted text-[12px]">Email auth code</button>
                <button type="button" disabled={Boolean(busy)} onClick={() => void run(selected.registrar?.privacy ? 'privacy-off' : 'privacy-on')} className="px-3 py-1.5 rounded-md bg-muted text-[12px]">
                  {selected.registrar?.privacy ? 'Disable privacy' : 'Enable privacy'}
                </button>
              </div>
              <textarea value={ns} onChange={(e) => setNs(e.target.value)} rows={3} className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm" />
              <button type="button" disabled={Boolean(busy)} onClick={() => void run('nameservers', { nameservers: ns.split(/[\s,]+/).filter(Boolean) })} className="px-3 py-1.5 rounded-md bg-muted text-[12px]">
                Save nameservers
              </button>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Select a domain service.</p>
          )}
        </div>
      </div>
      <div className="rounded-xl border border-border p-4 space-y-2">
        <h2 className="text-sm font-semibold">Operation log</h2>
        <p className="text-[12px] text-muted-foreground">Authorization codes are not listed. Transfer submit charges the NameSilo account.</p>
        {operations.length === 0 ? <p className="text-sm text-muted-foreground">No domain operations recorded yet.</p> : null}
        <ul className="space-y-2">
          {operations.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 text-sm border-b border-border/50 pb-2">
              <span>{row.domain} · {row.operation} · {row.status}{row.response_detail ? ` · ${row.response_detail}` : ''}</span>
              {row.operation === 'transfer-request' && (row.status === 'pending' || row.status === 'failed') ? (
                <button type="button" disabled={Boolean(busy)} onClick={() => void executeTransfer(row.id)} className="px-3 py-1 rounded-md bg-muted text-[12px]">
                  Submit transfer
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
