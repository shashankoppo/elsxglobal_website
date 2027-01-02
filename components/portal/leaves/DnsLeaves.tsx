'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { Field, LeafShell, LeafTable, Unsupported, inputClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, matchesQuery, mutationError, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { useLeafGatewayConfirm, withGatewayOptions, type GatewayTokens } from '@/components/portal/leaves/LeafGatewayConfirm';
import { CONTACT } from '@/lib/contact';
import type { DeskContract } from '@/lib/portal/desk-contract';

const HONESTY = 'Zones and records are stored on /api/cloud/dns. Public resolution follows nameserver delegation. PowerDNS publication happens only when the adapter probe succeeds.';
const TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SRV', 'CAA'];

export function DnsLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const [payload, setPayload] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [domain, setDomain] = useState('');
  const [type, setType] = useState('A');
  const [name, setName] = useState('@');
  const [content, setContent] = useState('');
  const [ttl, setTtl] = useState('300');
  const [priority, setPriority] = useState('');
  const [editing, setEditing] = useState('');
  const data = dataOf(payload);
  const zones = asList(data.zones);
  const records = asList(data.records);
  const backend = (data.backend && typeof data.backend === 'object' ? data.backend : {}) as Record<string, unknown>;
  const configured = Boolean(backend.configured);
  const probeFailed = Boolean(backend.probeFailed) || (configured && backend.reachable === false);

  const load = useCallback(async (wanted?: string) => {
    setLoading(true);
    const id = wanted || '';
    const res = await fetch(id ? `/api/cloud/dns?zone=${encodeURIComponent(id)}` : '/api/cloud/dns', { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setError(typeof (json as { error?: { message?: string } })?.error?.message === 'string'
        ? (json as { error: { message: string } }).error.message
        : 'DNS could not be loaded.');
    } else {
      setError(null);
      setPayload(json);
      const next = dataOf(json);
      const nextZones = asList(next.zones);
      const active = text(next.activeZoneId) || (nextZones[0] ? text(nextZones[0].id) : '');
      if (active) setZoneId(active);
    }
    setLoading(false);
  }, []);
  const gateway = useLeafGatewayConfirm({ onSettled: () => load(zoneId) });

  useEffect(() => { void load(); }, [load]);

  const activeZone = zones.find((row) => text(row.id) === zoneId) || zones[0] || null;
  const zoneRecords = useMemo(() => {
    const id = activeZone ? text(activeZone.id) : '';
    return records.filter((row) => (!id || text(row.zoneId) === id) && matchesQuery(`${text(row.type)} ${text(row.name)} ${text(row.content)}`, search));
  }, [records, activeZone, search]);

  async function createZone(tokens?: GatewayTokens) {
    setBusy(true);
    const body = withGatewayOptions({ action: 'create_zone', zone: { domain: domain.trim() }, domain: domain.trim() }, tokens);
    const result = await sendJson('/api/cloud/dns', 'POST', body);
    setBusy(false);
    if (gateway.capture(result.json, (next) => createZone(next))) return;
    if (!result.ok) setError(mutationError(result, 'The zone was not saved.', 'Purchase the DNS plan before creating a zone.'));
    else setNotice('Zone saved.');
    await load();
  }

  async function saveRecord(tokens?: GatewayTokens) {
    if (!activeZone) return;
    setBusy(true);
    const result = await sendJson(
      '/api/cloud/dns',
      'POST',
      withGatewayOptions(
        {
          action: editing ? 'update_record' : 'create_record',
          record: {
            id: editing || undefined,
            type,
            name: name.trim(),
            content: content.trim(),
            ttl: Number(ttl) || 300,
            priority: priority.trim() ? Number(priority) : undefined,
            zoneId: text(activeZone.id),
          },
        },
        tokens
      )
    );
    setBusy(false);
    if (gateway.capture(result.json, (next) => saveRecord(next))) return;
    if (!result.ok) setError(mutationError(result, 'The record was not saved.', 'Purchase the DNS plan before writing records.'));
    else {
      setNotice(editing ? 'Record updated.' : 'Record saved.');
      setEditing('');
      setContent('');
    }
    await load(text(activeZone.id));
  }

  async function deleteRecord(id: string, tokens?: GatewayTokens) {
    if (!tokens && !window.confirm('Delete this DNS record?')) return;
    const result = await sendJson('/api/cloud/dns', 'POST', withGatewayOptions({ action: 'delete_record', record: { id } }, tokens));
    if (gateway.capture(result.json, (next) => deleteRecord(id, next))) return;
    if (!result.ok) setError(mutationError(result, 'The record was not deleted.', 'Purchase the DNS plan before deleting records.'));
    else setNotice('Record deleted.');
    await load(activeZone ? text(activeZone.id) : undefined);
  }

  async function toggleDnssec(enable: boolean, tokens?: GatewayTokens) {
    if (!activeZone) return;
    const result = await sendJson(
      '/api/cloud/dns',
      'POST',
      withGatewayOptions({ action: enable ? 'enable_dnssec' : 'disable_dnssec', zone: text(activeZone.id) }, tokens)
    );
    if (gateway.capture(result.json, (next) => toggleDnssec(enable, next))) return;
    if (!result.ok) setError(mutationError(result, 'DNSSEC was not changed.', 'Purchase the DNS plan before changing DNSSEC.'));
    else setNotice(enable ? 'DNSSEC enabled. Publish the returned DS records at the registrar.' : 'DNSSEC disabled.');
    await load(text(activeZone.id));
  }

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={false}
      loading={loading && payload == null}
      refreshing={loading && payload != null}
      hasData={payload != null}
      error={error}
      notice={notice}
      honesty={HONESTY}
      metrics={[
        { label: 'Zones', value: zones.length },
        { label: 'Records', value: records.length },
      ]}
      onRefresh={() => void load(zoneId)}
    >
      <ProviderStatusBanner
        connected={configured && !probeFailed}
        provider="PowerDNS"
        detail={
          probeFailed
            ? 'The PowerDNS probe failed. In-process account records still work.'
            : text(backend.detail, 'PowerDNS status is loading. Account inventory stays visible.')
        }
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Zones" value={zones.length} />
        <HonestMeter label="Records on zone" value={zoneRecords.length} />
        <HonestMeter label="Adapter" value={probeFailed ? 'Probe failed' : configured ? 'Configured' : 'Inventory only'} />
      </div>
      <p className="text-xs text-text-muted-v4">
        Help: <a className="text-signal" href={`mailto:${CONTACT.email.support}`}>{CONTACT.email.support}</a>
      </p>

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter records">
        <select
          className={inputClass}
          value={activeZone ? text(activeZone.id) : ''}
          onChange={(event) => {
            setZoneId(event.target.value);
            void load(event.target.value);
          }}
        >
          {zones.map((row) => (
            <option key={text(row.id)} value={text(row.id)}>
              {text(row.domain)}
            </option>
          ))}
        </select>
      </ConsoleToolbar>

      {leaf === 'records' || leaf === 'overview' || leaf === 'zones' ? (
        <div className="space-y-3">
          <div className="grid gap-2 md:grid-cols-5">
            <Field label="Type">
              <select className={inputClass} value={type} onChange={(event) => setType(event.target.value)}>
                {TYPES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </Field>
            <Field label="Name">
              <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Content">
              <input className={inputClass} value={content} onChange={(event) => setContent(event.target.value)} />
            </Field>
            <Field label="TTL">
              <input className={inputClass} value={ttl} onChange={(event) => setTtl(event.target.value)} />
            </Field>
            <Field label="Priority">
              <input className={inputClass} value={priority} onChange={(event) => setPriority(event.target.value)} />
            </Field>
          </div>
          <ConsoleBtn variant="primary" disabled={!activeZone || !content.trim() || busy} onClick={() => void saveRecord()}>
            {editing ? 'Update record' : 'Add record'}
          </ConsoleBtn>
          <LeafTable
            columns={['Type', 'Name', 'Content', 'TTL', '']}
            rows={zoneRecords.map((row) => ({
              id: text(row.id),
              cells: [
                text(row.type),
                text(row.fqdn, text(row.name)),
                text(row.content),
                text(row.ttl),
                <span key={text(row.id)} className="flex gap-2">
                  <ConsoleBtn
                    onClick={() => {
                      setEditing(text(row.id));
                      setType(text(row.type, 'A'));
                      setName(text(row.name, '@'));
                      setContent(text(row.content));
                      setTtl(text(row.ttl, '300'));
                      setPriority(text(row.priority));
                    }}
                  >
                    Edit
                  </ConsoleBtn>
                  <ConsoleBtn variant="danger" onClick={() => void deleteRecord(text(row.id))}>
                    Delete
                  </ConsoleBtn>
                </span>,
              ],
            }))}
            emptyTitle="No DNS records"
            emptyHint="Create a zone, then add records. Public answers follow nameserver delegation."
          />
        </div>
      ) : null}

      {leaf === 'dnssec' ? (
        <div className="space-y-3">
          <LeafTable
            columns={['Zone', 'DNSSEC', 'Status', 'Nameservers']}
            rows={zones
              .filter((row) => matchesQuery(text(row.domain), search))
              .map((row) => ({
                id: text(row.id),
                cells: [
                  text(row.domain),
                  text(row.dnssec, 'disabled'),
                  text(row.status),
                  Array.isArray(row.nameservers) ? row.nameservers.map(String).join(', ') : '—',
                ],
              }))}
            emptyTitle="No DNS zones"
            emptyHint="Create a zone, then read the stored DNSSEC status. Signing stays off until the DNS adapter records it."
          />
          {activeZone ? (
            <ConsoleBtn
              variant="primary"
              disabled={busy}
              onClick={() => void toggleDnssec(text(activeZone.dnssec, 'disabled') !== 'active')}
            >
              {text(activeZone.dnssec, 'disabled') === 'active' ? 'Disable DNSSEC' : 'Enable DNSSEC'}
            </ConsoleBtn>
          ) : null}
          <p className="text-xs text-text-muted-v4">
            DNSSEC changes need step-up confirmation. Public answers still follow nameserver delegation. Records stay DNS-only.
          </p>
        </div>
      ) : null}

      {leaf === 'events' ? (
        <Unsupported
          title="DNS query logs are not published"
          hint="This desk stores zones and records. Query and change-event streams are not on /api/cloud/dns."
        />
      ) : null}

      {leaf === 'settings' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <LeafTable
            columns={['Zone', 'Status', 'DNSSEC', 'Records']}
            rows={zones
              .filter((row) => matchesQuery(text(row.domain), search))
              .map((row) => ({
                id: text(row.id),
                cells: [text(row.domain), text(row.status), text(row.dnssec), text(row.recordCount, '0')],
              }))}
            emptyTitle="No DNS zones"
            emptyHint="Create a zone such as example.com."
          />
          <div className="space-y-2 rounded border border-hairline p-3">
            <Field label="Domain">
              <input className={inputClass} value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="example.com" />
            </Field>
            <div className="flex flex-wrap gap-2">
              <ConsoleBtn variant="primary" disabled={busy || !domain.trim()} onClick={() => void createZone()}>
                Create zone
              </ConsoleBtn>
              {activeZone ? (
                <ConsoleBtn
                  variant="danger"
                  disabled={busy}
                  onClick={() =>
                    void sendJson('/api/cloud/dns', 'POST', { action: 'delete_zone', zone: { id: text(activeZone.id) }, zoneId: text(activeZone.id) }).then((result) => {
                      if (gateway.capture(result.json, async (tokens) => {
                        const retry = await sendJson(
                          '/api/cloud/dns',
                          'POST',
                          withGatewayOptions({ action: 'delete_zone', zone: { id: text(activeZone.id) }, zoneId: text(activeZone.id) }, tokens)
                        );
                        if (!retry.ok) throw new Error(retry.error || 'Zone delete was not saved.');
                      })) return;
                      if (!result.ok) setError(mutationError(result, 'The zone was not deleted.', 'Purchase the DNS plan before deleting a zone.'));
                      else void load();
                    })
                  }
                >
                  Delete zone
                </ConsoleBtn>
              ) : null}
            </div>
            {activeZone ? (
              <p className="text-xs text-text-muted-v4">
                Nameservers: {Array.isArray(activeZone.nameservers) ? activeZone.nameservers.map(String).join(', ') : '—'}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
      {gateway.modal}
    </LeafShell>
  );
}
