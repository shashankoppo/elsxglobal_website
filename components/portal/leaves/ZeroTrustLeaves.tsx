'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { Field, LeafShell, LeafTable, inputClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';

const HONESTY = 'Zero Trust uses the account Access desk. Isolate fleets are not attached. This desk does not operate Tor.';

function httpUrl(value: string, fallback: 'https' | 'http'): string {
  const raw = value.trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw) || /^tcp:\/\//i.test(raw)) return raw;
  return `${fallback}://${raw}`;
}

export function ZeroTrustLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const path = contract.href;
  const state = useProductLeaf(path, '/api/portal/zero-trust');
  const data = dataOf(state.payload);
  const desk = data.desk && typeof data.desk === 'object' ? (data.desk as Record<string, unknown>) : {};
  const apps = asList(desk.apps);
  const policies = asList(desk.policies);
  const events = asList(desk.events);
  const sessions = asList(desk.sessions);
  const daily = asList(desk.daily);
  const settings = desk.settings && typeof desk.settings === 'object' ? (desk.settings as Record<string, unknown>) : {};
  const owner = text(data.owner);
  const canEdit = Boolean(data.canEdit);
  const entitled = data.entitled !== false;
  const storeConnected = !state.error;
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [hostname, setHostname] = useState('');
  const [origin, setOrigin] = useState('');
  const [policyName, setPolicyName] = useState('');
  const [decision, setDecision] = useState('allow');
  const [emails, setEmails] = useState('');
  const [teamName, setTeamName] = useState('');
  const [sessionMinutes, setSessionMinutes] = useState('');

  const filteredApps = useMemo(
    () => apps.filter((row) => matchesQuery(`${text(row.name)} ${text(row.publicUrl)} ${text(row.originUrl)}`, search)),
    [apps, search],
  );

  const allowed = daily.reduce((sum, row) => sum + (Number(row.allowed) || 0), 0);
  const denied = daily.reduce((sum, row) => sum + (Number(row.denied) || 0), 0);
  const gatewayRequests = apps.some((row) => text(row.gatewaySeenAt))
    ? apps.reduce((sum, row) => {
        const info = row.gatewayInfo && typeof row.gatewayInfo === 'object' ? (row.gatewayInfo as Record<string, unknown>) : {};
        return sum + (Number(info.requests) || 0);
      }, 0)
    : null;

  async function post(body: Record<string, unknown>) {
    if (!canEdit) {
      state.setError('An operator seat is required to change Zero Trust.');
      return false;
    }
    state.setBusy(true);
    const result = await sendJson('/api/portal/zero-trust', 'POST', { owner, ...body });
    state.setBusy(false);
    if (!result.ok) {
      state.setError(result.error);
      return false;
    }
    await state.load();
    return true;
  }

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      refreshing={state.refreshing}
      hasData={state.hasData}
      error={!entitled ? 'Zero Trust needs a tunnel, WAF, or server plan.' : state.error}
      notice={state.notice}
      honesty={HONESTY}
      metrics={[
        { label: 'Apps', value: apps.length },
        { label: 'Policies', value: policies.length },
      ]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner
        connected={storeConnected && entitled}
        provider="Zero Trust Access store"
        detail={storeConnected ? 'This leaf reads and writes /api/portal/zero-trust.' : 'The Access store did not respond.'}
      />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Applications" value={entitled ? apps.length : null} />
        <HonestMeter label="Policies" value={entitled ? policies.length : null} />
        <HonestMeter label="Sessions" value={entitled ? sessions.length : null} />
        <HonestMeter label="Allowed (14d)" value={daily.length ? allowed : null} />
        <HonestMeter label="Denied (14d)" value={daily.length ? denied : null} />
        <HonestMeter label="Gateway requests" value={gatewayRequests} />
      </div>
      <p className="text-xs text-text-muted-v4">
        <Link className="underline" href="/portal/zero-trust">Open Zero Trust console</Link>
        {' · '}
        <Link className="underline" href="/portal/app-access">Open application access</Link>
      </p>
      {!entitled ? null : (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter Access records" />

          {leaf === 'policies' ? (
            <div className="space-y-3">
              <div className="grid gap-2 md:grid-cols-3">
                <Field label="Policy name">
                  <input className={inputClass} value={policyName} onChange={(event) => setPolicyName(event.target.value)} />
                </Field>
                <Field label="Decision">
                  <select className={inputClass} value={decision} onChange={(event) => setDecision(event.target.value)}>
                    <option value="allow">allow</option>
                    <option value="deny">deny</option>
                    <option value="bypass">bypass</option>
                    <option value="service">service</option>
                  </select>
                </Field>
                <Field label="Allow emails">
                  <input className={inputClass} value={emails} onChange={(event) => setEmails(event.target.value)} placeholder="ops@example.com" />
                </Field>
              </div>
              <ConsoleBtn
                variant="primary"
                disabled={state.busy || !policyName.trim() || (decision === 'allow' && !emails.trim())}
                onClick={() =>
                  void post({
                    action: 'save_policy',
                    name: policyName.trim(),
                    decision,
                    rules: { emails: emails.split(',').map((item) => item.trim()).filter(Boolean) },
                  })
                }
              >
                Save policy
              </ConsoleBtn>
              <LeafTable
                columns={['Policy', 'Decision', '']}
                rows={policies
                  .filter((row) => matchesQuery(text(row.name), search))
                  .map((row) => ({
                    id: text(row.id),
                    cells: [
                      text(row.name),
                      text(row.decision),
                      <ConsoleBtn key={text(row.id)} variant="danger" onClick={() => void post({ action: 'delete', kind: 'policy', id: text(row.id) })}>
                        Delete
                      </ConsoleBtn>,
                    ],
                  }))}
                emptyTitle="No Access policies"
                emptyHint="Save a policy with at least one allow rule such as an email address."
              />
            </div>
          ) : null}

          {leaf === 'logs' ? (
            <LeafTable
              columns={['When', 'Kind', 'Outcome', 'Actor', 'Detail']}
              rows={events
                .filter((row) => matchesQuery(`${text(row.kind)} ${text(row.detail)} ${text(row.actor)}`, search))
                .map((row) => ({
                  id: text(row.id),
                  cells: [text(row.createdAt), text(row.kind), text(row.outcome), text(row.actor, '—'), text(row.detail)],
                }))}
              emptyTitle="No Access events"
              emptyHint="Empty stays empty until Access writes a login or policy event."
            />
          ) : null}

          {leaf === 'settings' ? (
            <div className="max-w-lg space-y-2 rounded border border-hairline p-3">
              <Field label="Team name">
                <input className={inputClass} value={teamName || text(settings.teamName)} onChange={(event) => setTeamName(event.target.value)} />
              </Field>
              <Field label="Session minutes">
                <input
                  className={inputClass}
                  value={sessionMinutes || text(settings.sessionMinutes, '480')}
                  onChange={(event) => setSessionMinutes(event.target.value)}
                />
              </Field>
              <ConsoleBtn
                variant="primary"
                disabled={state.busy}
                onClick={() =>
                  void post({
                    action: 'save_settings',
                    teamName: (teamName || text(settings.teamName)).trim(),
                    sessionMinutes: Number(sessionMinutes || settings.sessionMinutes || 480),
                  })
                }
              >
                Save Access settings
              </ConsoleBtn>
            </div>
          ) : null}

          {leaf === 'overview' || (leaf !== 'policies' && leaf !== 'logs' && leaf !== 'settings') ? (
            <div className="space-y-3">
              <div className="grid gap-2 md:grid-cols-3">
                <Field label="App name">
                  <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
                </Field>
                <Field label="Public hostname">
                  <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
                </Field>
                <Field label="Origin">
                  <input className={inputClass} value={origin} onChange={(event) => setOrigin(event.target.value)} placeholder="http://127.0.0.1:3000" />
                </Field>
              </div>
              <ConsoleBtn
                variant="primary"
                disabled={state.busy || !name.trim()}
                onClick={() =>
                  void post({
                    action: 'save_app',
                    name: name.trim(),
                    kind: 'web',
                    publicUrl: httpUrl(hostname, 'https'),
                    originUrl: httpUrl(origin || hostname, 'http'),
                  })
                }
              >
                Save application
              </ConsoleBtn>
              <LeafTable
                columns={['App', 'Public URL', 'Origin', 'Status', '']}
                rows={filteredApps.map((row) => ({
                  id: text(row.id),
                  cells: [
                    text(row.name),
                    text(row.publicUrl),
                    text(row.originUrl),
                    row.enabled === false ? 'disabled' : 'enabled',
                    <span key={text(row.id)} className="flex gap-2">
                      <ConsoleBtn onClick={() => void post({ action: 'toggle_app', id: text(row.id) })}>
                        {row.enabled === false ? 'Enable' : 'Disable'}
                      </ConsoleBtn>
                      <ConsoleBtn variant="danger" onClick={() => void post({ action: 'delete', kind: 'app', id: text(row.id) })}>
                        Delete
                      </ConsoleBtn>
                    </span>,
                  ],
                }))}
                emptyTitle="No Access applications"
                emptyHint="Save an application with a public hostname and origin."
              />
            </div>
          ) : null}
        </>
      )}
    </LeafShell>
  );
}
