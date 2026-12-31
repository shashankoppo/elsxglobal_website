'use client';

import { useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { Field, LeafShell, LeafTable, Unsupported, inputClass } from '@/components/portal/leaves/LeafShell';
import { asList, asRecord, dataOf, getJson, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';

export function DomainsLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/domains', '/api/portal/domains');
  const payload = asRecord(state.payload);
  const services = asList(payload.services);
  const activity = asList(payload.activity);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [nameservers, setNameservers] = useState('');
  const filtered = useMemo(
    () => services.filter((row) => matchesQuery(`${text(row.domain)} ${text(row.status)} ${text(row.lifecycleLabel)}`, search)),
    [services, search],
  );
  const selected = filtered.find((row) => text(row.id) === selectedId) || filtered[0] || null;

  async function act(action: string, extra: Record<string, unknown> = {}) {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson('/api/portal/domains', 'POST', { action, serviceId: text(selected.id), ...extra });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    else state.setNotice(text(asRecord(result.json).message, 'Domain action saved.'));
    await state.load();
  }

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      refreshing={state.refreshing}
      hasData={state.hasData}
      error={state.error}
      notice={state.notice}
      honesty="Registrar controls use the NameSilo reseller API."
      metrics={[{ label: 'Domains', value: services.length }]}
      onRefresh={() => void state.load()}
    >
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter domains" />
      {leaf === 'records' || leaf === 'overview' ? (
        <LeafTable
          columns={['Domain', 'Lifecycle', 'Locked', 'Privacy', 'Expires']}
          rows={filtered.map((row) => {
            const registrar = asRecord(row.registrar);
            return {
              id: text(row.id),
              cells: [
                <button key={text(row.id)} type="button" className="font-medium" onClick={() => setSelectedId(text(row.id))}>
                  {text(row.domain)}
                </button>,
                text(row.lifecycleLabel, text(row.lifecycle)),
                registrar.locked ? 'locked' : 'unlocked',
                registrar.privacy ? 'on' : 'off',
                text(registrar.expires, text(row.renewal_date, '—')),
              ],
            };
          })}
          emptyTitle="No domains on this account"
          emptyHint="Registered domains appear after checkout fulfillment."
        />
      ) : null}
      {leaf === 'events' ? (
        <LeafTable
          columns={['When', 'Domain', 'Action', 'Detail']}
          rows={activity
            .filter((row) => matchesQuery(`${text(row.domain)} ${text(row.action)} ${text(row.detail)}`, search))
            .map((row, index) => ({
              id: text(row.id, String(index)),
              cells: [text(row.created_at, text(row.at)), text(row.domain, '—'), text(row.operation, text(row.action, text(row.kind))), text(row.response_detail, text(row.detail, text(row.message)))],
            }))}
          emptyTitle="No domain activity"
          emptyHint="Empty stays empty until a registrar action is recorded."
        />
      ) : null}
      {leaf === 'settings' && selected ? (
        <div className="max-w-lg space-y-2 rounded border border-hairline p-3">
          <p className="text-sm font-medium">{text(selected.domain)}</p>
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn onClick={() => void act('sync')}>Sync registrar</ConsoleBtn>
            <ConsoleBtn onClick={() => void act(asRecord(selected.registrar).locked ? 'unlock' : 'lock')}>
              {asRecord(selected.registrar).locked ? 'Unlock' : 'Lock'}
            </ConsoleBtn>
            <ConsoleBtn onClick={() => void act(asRecord(selected.registrar).privacy ? 'privacy-off' : 'privacy-on')}>
              {asRecord(selected.registrar).privacy ? 'Privacy off' : 'Privacy on'}
            </ConsoleBtn>
          </div>
          <Field label="Nameservers">
            <input className={inputClass} value={nameservers} onChange={(event) => setNameservers(event.target.value)} placeholder="ns1.example.net ns2.example.net" />
          </Field>
          <ConsoleBtn variant="primary" disabled={!nameservers.trim()} onClick={() => void act('nameservers', { nameservers })}>
            Save nameservers
          </ConsoleBtn>
        </div>
      ) : null}
      {leaf === 'settings' && !selected ? (
        <Unsupported title="No domain selected" hint="Register a domain before changing lock, privacy, or nameservers." />
      ) : null}
    </LeafShell>
  );
}

export function EmailLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/email', '/api/portal/email');
  const payload = asRecord(state.payload);
  const services = asList(payload.services);
  const mailboxes = asList(payload.mailboxes);
  const [search, setSearch] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [localPart, setLocalPart] = useState('');
  const [password, setPassword] = useState('');
  const [forward, setForward] = useState('');
  const selected = services.find((row) => text(row.id) === serviceId) || services[0] || null;

  async function createMailbox() {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson('/api/portal/server-action', 'POST', {
      action: 'create_email_account',
      serviceId: text(selected.id),
      localPart: localPart.trim(),
      password,
      forward_to: forward.trim() || undefined,
    });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    else {
      setPassword('');
      state.setNotice('Mailbox create requested on the hosting panel.');
    }
    await state.load();
  }

  async function removeMailbox(id: string) {
    const box = mailboxes.find((row) => text(row.id) === id);
    const service = services.find((row) => text(row.domain) === text(box?.domain)) || selected;
    if (!service) return;
    const result = await sendJson('/api/portal/server-action', 'POST', {
      action: 'delete_email_account',
      serviceId: text(service.id),
      accountId: id,
    });
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      refreshing={state.refreshing}
      hasData={state.hasData}
      error={state.error}
      notice={state.notice}
      honesty={text(payload.honesty, 'Mailbox writes go through the hosting panel action path.')}
      metrics={[
        { label: 'Services', value: services.length },
        { label: 'Mailboxes', value: mailboxes.length },
      ]}
      onRefresh={() => void state.load()}
    >
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter mailboxes" />
      {leaf === 'records' || leaf === 'overview' ? (
        <div className="space-y-3">
          <div className="grid gap-2 md:grid-cols-4">
            <Field label="Email service">
              <select className={inputClass} value={selected ? text(selected.id) : ''} onChange={(event) => setServiceId(event.target.value)}>
                {services.map((row) => (
                  <option key={text(row.id)} value={text(row.id)}>
                    {text(row.domain, text(row.plan_name))}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Local part">
              <input className={inputClass} value={localPart} onChange={(event) => setLocalPart(event.target.value)} />
            </Field>
            <Field label="Password">
              <input className={inputClass} type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
            </Field>
            <Field label="Forward to">
              <input className={inputClass} value={forward} onChange={(event) => setForward(event.target.value)} />
            </Field>
          </div>
          <ConsoleBtn variant="primary" disabled={!selected || !localPart.trim() || state.busy} onClick={() => void createMailbox()}>
            Create mailbox
          </ConsoleBtn>
          <LeafTable
            columns={['Mailbox', 'Forward', 'Status', '']}
            rows={mailboxes
              .filter((row) => matchesQuery(`${text(row.local_part)}@${text(row.domain)}`, search))
              .map((row) => ({
                id: text(row.id),
                cells: [
                  `${text(row.local_part)}@${text(row.domain)}`,
                  text(row.forward_to, '—'),
                  text(row.status, 'recorded'),
                  <ConsoleBtn key={text(row.id)} variant="danger" onClick={() => void removeMailbox(text(row.id))}>
                    Delete
                  </ConsoleBtn>,
                ],
              }))}
            emptyTitle="No mailboxes"
            emptyHint="Create a mailbox after credentials and a domain exist on the email service."
          />
        </div>
      ) : null}
      {leaf === 'events' ? (
        <Unsupported title="Send logs are not on this desk" hint="Mailbox create and delete talk to the panel adapter. Transactional send records stay on Email Service." />
      ) : null}
      {leaf === 'settings' ? (
        <LeafTable
          columns={['Service', 'Domain', 'Status', 'Credentials']}
          rows={services.map((row) => ({
            id: text(row.id),
            cells: [text(row.plan_name, text(row.plan_id)), text(row.domain, '—'), text(row.status), row.credentialsReady ? 'ready' : 'waiting'],
          }))}
          emptyTitle="No email services"
          emptyHint="Buy email-starter or email-business, then wait for fulfillment."
        />
      ) : null}
    </LeafShell>
  );
}

export function AnalyticsLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/analytics', '/api/v1/analytics/sites');
  const sites = asList(dataOf(state.payload).sites);
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [siteId, setSiteId] = useState('');
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [writeKey, setWriteKey] = useState<string | null>(null);
  const selected = sites.find((row) => text(row.id) === siteId) || sites[0] || null;

  async function createSite() {
    state.setBusy(true);
    const result = await sendJson('/api/v1/analytics/sites', 'POST', { name: name.trim(), domain: domain.trim() || undefined });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    else setWriteKey(text(dataOf(result.json).write_key) || null);
    await state.load();
  }

  async function querySite() {
    if (!selected) return;
    const result = await getJson(`/api/v1/analytics/query?site_id=${encodeURIComponent(text(selected.id))}&since_hours=24`);
    if (!result.ok) {
      state.setError(result.error);
      setSummary(null);
      return;
    }
    setSummary(dataOf(result.json));
  }

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      refreshing={state.refreshing}
      hasData={state.hasData}
      error={state.error}
      notice={state.notice}
      honesty="Analytics opens after the analytics entitlement is on the account."
      metrics={[{ label: 'Sites', value: sites.length }]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner
        connected={!state.error}
        provider="VaultAnalytics"
        detail="First-party sites and stored event counts. PostHog and Plausible stay partial until connected."
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Sites" value={sites.length} />
        <HonestMeter label="Events" value={summary && summary.eventCount != null ? Number(summary.eventCount) : summary && summary.event_count != null ? Number(summary.event_count) : null} />
        <HonestMeter label="Pageviews" value={summary && summary.pageviews != null ? Number(summary.pageviews) : null} />
      </div>
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter sites" />
      {leaf === 'query' || leaf === 'overview' ? (
        <div className="space-y-3">
          <select className={inputClass} value={selected ? text(selected.id) : ''} onChange={(event) => setSiteId(event.target.value)}>
            {sites.map((row) => (
              <option key={text(row.id)} value={text(row.id)}>
                {text(row.name, text(row.domain))}
              </option>
            ))}
          </select>
          <ConsoleBtn variant="primary" disabled={!selected} onClick={() => void querySite()}>
            Query last 24 hours
          </ConsoleBtn>
          {summary ? <pre className="overflow-x-auto rounded border border-hairline p-3 text-xs">{JSON.stringify(summary, null, 2)}</pre> : null}
        </div>
      ) : null}
      {leaf === 'alerts' ? (
        <Unsupported title="Analytics alerts are not stored here" hint="Account alerts live on the notifications desk. This leaf queries site pageviews only." />
      ) : null}
      {leaf === 'settings' ? (
        <div className="space-y-3">
          <div className="grid gap-2 md:grid-cols-2">
            <Field label="Site name">
              <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Domain">
              <input className={inputClass} value={domain} onChange={(event) => setDomain(event.target.value)} />
            </Field>
          </div>
          <ConsoleBtn variant="primary" disabled={!name.trim() || state.busy} onClick={() => void createSite()}>
            Create site
          </ConsoleBtn>
          {writeKey ? <p className="break-all text-xs">Write key (shown once): {writeKey}</p> : null}
          <LeafTable
            columns={['Site', 'Domain', '']}
            rows={sites
              .filter((row) => matchesQuery(`${text(row.name)} ${text(row.domain)}`, search))
              .map((row) => ({
                id: text(row.id),
                cells: [
                  text(row.name),
                  text(row.domain, '—'),
                  <ConsoleBtn
                    key={text(row.id)}
                    variant="danger"
                    onClick={() => void sendJson(`/api/v1/analytics/sites?id=${encodeURIComponent(text(row.id))}`, 'DELETE').then(() => state.load())}
                  >
                    Delete
                  </ConsoleBtn>,
                ],
              }))}
            emptyTitle="No analytics sites"
            emptyHint="Create a site after the analytics entitlement is on this account."
          />
        </div>
      ) : null}
    </LeafShell>
  );
}

export function UsageLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const [days, setDays] = useState('30');
  const [product, setProduct] = useState('');
  const [q, setQ] = useState('');
  const list = `/api/portal/usage/explorer?days=${encodeURIComponent(days)}${product ? `&product=${encodeURIComponent(product)}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`;
  const state = useProductLeaf('/portal/usage', list);
  const payload = dataOf(state.payload);
  const records = asList(payload.records);
  const products = asList(payload.products);

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      refreshing={state.refreshing}
      hasData={state.hasData}
      error={state.error}
      notice={state.notice}
      honesty="Usage reads meter rows. Empty stays empty until a writer records usage."
      metrics={[
        { label: 'Records', value: text(payload.record_count, String(records.length)) },
        { label: 'Total paise', value: text(payload.total_paise, '0') },
      ]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner
        connected={!state.error}
        provider="Usage meters"
        detail="This leaf reads stored usage_records only. Empty stays empty."
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Meter rows" value={state.error ? null : records.length} />
        <HonestMeter
          label="Total paise"
          value={state.error || records.length === 0 ? null : ((payload.total_paise as number | undefined) ?? null)}
          unavailable={records.length === 0 ? 'No meter rows' : 'Unavailable'}
        />
        <HonestMeter label="Products" value={state.error ? null : products.length} />
      </div>
      <ConsoleToolbar search={q} onSearchChange={setQ} searchPlaceholder="Filter usage">
        <select className={inputClass} value={days} onChange={(event) => setDays(event.target.value)}>
          <option value="7">7 days</option>
          <option value="30">30 days</option>
          <option value="90">90 days</option>
        </select>
        <input className={inputClass} value={product} onChange={(event) => setProduct(event.target.value)} placeholder="product filter" />
        <ConsoleBtn onClick={() => void state.load()}>Apply filters</ConsoleBtn>
      </ConsoleToolbar>
      {leaf === 'query' || leaf === 'settings' || leaf === 'overview' ? (
        <LeafTable
          columns={['When', 'Product', 'Quantity', 'Amount paise', 'Invoiced']}
          rows={records.map((row) => ({
            id: text(row.id),
            cells: [text(row.created_at), text(row.product_type), text(row.quantity), text(row.amount_paise), row.invoiced ? 'yes' : 'no'],
          }))}
          emptyTitle="No usage rows"
          emptyHint="Empty stays empty until a meter writer records usage."
        />
      ) : null}
      {leaf === 'alerts' ? (
        <LeafTable
          columns={['Product', 'Quantity', 'Amount paise']}
          rows={products.map((row, index) => ({
            id: text(row.product_type, String(index)),
            cells: [text(row.product_type, text(row.product)), text(row.quantity), text(row.amount_paise, text(row.total_paise))],
          }))}
          emptyTitle="No product rollup"
          emptyHint="Usage alerts are not a separate pipeline. Product totals appear after meter rows exist."
        />
      ) : null}
    </LeafShell>
  );
}

export function AlertsLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/notifications', '/api/portal/notifications');
  const payload = dataOf(state.payload);
  const notifications = asList(payload.notifications);
  const [search, setSearch] = useState('');
  const [prefs, setPrefs] = useState<Record<string, unknown> | null>(null);

  async function loadPrefs() {
    const result = await getJson('/api/portal/notification-preferences');
    if (!result.ok) state.setError(result.error);
    else setPrefs(dataOf(result.json));
  }

  async function mark(id?: string) {
    const result = await sendJson('/api/portal/notifications', 'PATCH', id ? { id } : { all: true });
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  async function savePref(key: string, value: boolean) {
    const result = await sendJson('/api/portal/notification-preferences', 'PUT', { [key]: value });
    if (!result.ok) state.setError(result.error);
    await loadPrefs();
  }

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      refreshing={state.refreshing}
      hasData={state.hasData}
      error={state.error}
      notice={state.notice}
      honesty="Alerts are account notifications, not a separate metrics pipeline."
      metrics={[
        { label: 'Inbox', value: notifications.length },
        { label: 'Unread', value: text(payload.unreadCount, '0') },
      ]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner
        connected={!state.error}
        provider="Account notifications"
        detail="Alerts are stored notifications for this account."
      />
      <div className="grid gap-2 sm:grid-cols-2">
        <HonestMeter label="Inbox" value={state.error ? null : notifications.length} />
        <HonestMeter label="Unread" value={state.error ? null : text(payload.unreadCount, String(notifications.filter((row) => !row.read).length))} />
      </div>
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter alerts">
        <ConsoleBtn onClick={() => void mark()}>Mark all read</ConsoleBtn>
      </ConsoleToolbar>
      {leaf === 'query' || leaf === 'alerts' || leaf === 'overview' ? (
        <LeafTable
          columns={['When', 'Title', 'Severity', 'Read', '']}
          rows={notifications
            .filter((row) => matchesQuery(`${text(row.title)} ${text(row.message)}`, search))
            .map((row) => ({
              id: text(row.id),
              cells: [
                text(row.created_at),
                text(row.title),
                text(row.severity, 'info'),
                row.read ? 'yes' : 'no',
                <ConsoleBtn key={text(row.id)} onClick={() => void mark(text(row.id))}>
                  Mark read
                </ConsoleBtn>,
              ],
            }))}
          emptyTitle="No notifications"
          emptyHint="Empty stays empty until the account receives an alert."
        />
      ) : null}
      {leaf === 'settings' ? (
        <div className="space-y-2">
          <ConsoleBtn onClick={() => void loadPrefs()}>Load delivery preferences</ConsoleBtn>
          {prefs
            ? (['email_enabled', 'sms_enabled', 'push_enabled', 'offers_enabled', 'renewal_reminders_enabled'] as const).map((key) => (
                <label key={key} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={Boolean(prefs[key])} onChange={(event) => void savePref(key, event.target.checked)} />
                  {key.replace(/_/g, ' ')}
                </label>
              ))
            : null}
        </div>
      ) : null}
    </LeafShell>
  );
}
