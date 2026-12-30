'use client';

import { useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { Field, LeafShell, LeafTable, Unsupported, inputClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';

const HONESTY = 'Zones and records are stored here. Public resolution follows nameserver delegation.';
const TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SRV', 'CAA'];

export function DnsLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/dns', '/api/cloud/dns');
  const payload = dataOf(state.payload);
  const zones = asList(payload.zones);
  const records = asList(payload.records);
  const [search, setSearch] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [domain, setDomain] = useState('');
  const [type, setType] = useState('A');
  const [name, setName] = useState('@');
  const [content, setContent] = useState('');
  const [ttl, setTtl] = useState('300');
  const [priority, setPriority] = useState('');

  const activeZone = zones.find((row) => text(row.id) === zoneId) || zones[0] || null;
  const zoneRecords = useMemo(() => {
    const id = activeZone ? text(activeZone.id) : '';
    return records.filter((row) => (!id || text(row.zoneId) === id) && matchesQuery(`${text(row.type)} ${text(row.name)} ${text(row.content)}`, search));
  }, [records, activeZone, search]);

  async function createZone() {
    state.setBusy(true);
    const result = await sendJson('/api/cloud/dns', 'POST', { action: 'create_zone', domain: domain.trim() });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  async function createRecord() {
    if (!activeZone) return;
    state.setBusy(true);
    const result = await sendJson('/api/cloud/dns', 'POST', {
      action: 'create_record',
      zone: text(activeZone.id),
      record: {
        type,
        name: name.trim(),
        content: content.trim(),
        ttl: Number(ttl) || 300,
        priority: priority.trim() ? Number(priority) : undefined,
        zoneId: text(activeZone.id),
      },
    });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  async function deleteRecord(id: string) {
    const result = await sendJson('/api/cloud/dns', 'POST', { action: 'delete_record', id, record: { id } });
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      error={state.error}
      notice={state.notice}
      honesty={HONESTY}
      metrics={[
        { label: 'Zones', value: zones.length },
        { label: 'Records', value: records.length },
      ]}
      onRefresh={() => void state.load()}
    >
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter records">
        <select className={inputClass} value={activeZone ? text(activeZone.id) : ''} onChange={(event) => setZoneId(event.target.value)}>
          {zones.map((row) => (
            <option key={text(row.id)} value={text(row.id)}>
              {text(row.domain)}
            </option>
          ))}
        </select>
      </ConsoleToolbar>

      {leaf === 'records' || leaf === 'overview' ? (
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
          <ConsoleBtn variant="primary" disabled={!activeZone || !content.trim() || state.busy} onClick={() => void createRecord()}>
            Add record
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
                <ConsoleBtn key={text(row.id)} variant="danger" onClick={() => void deleteRecord(text(row.id))}>
                  Delete
                </ConsoleBtn>,
              ],
            }))}
            emptyTitle="No DNS records"
            emptyHint="Create a zone, then add records. Public answers follow nameserver delegation."
          />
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
              <ConsoleBtn variant="primary" disabled={state.busy || !domain.trim()} onClick={() => void createZone()}>
                Create zone
              </ConsoleBtn>
              {activeZone ? (
                <ConsoleBtn
                  variant="danger"
                  disabled={state.busy}
                  onClick={() =>
                    void sendJson('/api/cloud/dns', 'POST', { action: 'delete_zone', zoneId: text(activeZone.id) }).then(() => state.load())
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
    </LeafShell>
  );
}
