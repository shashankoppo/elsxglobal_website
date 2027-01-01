'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, ExternalLink, Loader2, Plus, RefreshCw } from 'lucide-react';
import { ConnectorSetup } from '@/components/console/ConnectorSetup';
import { ConsoleChip, ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { DeskCode, DeskField, DeskModal, DeskNotice, DeskPanel, deskError, deskInput } from '@/components/console/DeskKit';
import { AppEditor, DECISION_LABEL, GroupEditor, IdpEditor, KIND_LABEL, ListEditor, PolicyEditor, RuleEditor, TokenEditor, UsersEditor } from '@/components/zerotrust/editors';
import { DevicesPanel, IdentityPanel, Insights, ListsPanel, OrgSettings, PeoplePanel, RequestsPanel, Row, methodLabel, posture, when } from '@/components/zerotrust/panels';
import { publishedSiteOrigin } from '@/lib/platform/publicSite';
import { EVENT_KINDS } from '@/lib/zerotrust/config';
import { list, OS_NAMES, type GatewayRule, type Group, type Policy, type Verdict, type ZtList } from '@/lib/zerotrust/policy';
import type { ZtApp, ZtDesk, ZtIdp, ZtSettings } from '@/lib/zerotrust/store';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

const DESK_WORKFLOW_ID = 'zt-overview';

const ZT_HONESTY =
  'Zero Trust uses the account Access desk. Isolate fleets are not attached. This desk does not operate Tor.';

const TABS = [
  ['overview', 'Overview'],
  ['apps', 'Applications'],
  ['policies', 'Policies'],
  ['identity', 'Identity'],
  ['people', 'People'],
  ['groups', 'Groups & lists'],
  ['devices', 'Devices'],
  ['requests', 'Requests'],
  ['tokens', 'Service tokens'],
  ['traffic', 'Traffic rules'],
  ['sessions', 'Sessions'],
  ['logs', 'Logs'],
  ['settings', 'Settings'],
] as const;
type Tab = (typeof TABS)[number][0];

type Editor =
  | { kind: 'app'; item: ZtApp | null }
  | { kind: 'policy'; item: Policy | null }
  | { kind: 'group'; item: Group | null }
  | { kind: 'rule'; item: GatewayRule | null }
  | { kind: 'idp'; item: ZtIdp | null }
  | { kind: 'list'; item: ZtList | null }
  | { kind: 'users' }
  | { kind: 'token' };

const recent = (v: string | null) => Boolean(v && Date.now() - Date.parse(v) < 60_000);
const filterSelect = 'rounded-lg border border-hairline bg-ink-surface-2 px-2 py-1.5 text-xs text-text-primary-v4';
const callback = `${publishedSiteOrigin()}/api/access/idp/callback`;

function policySummary(p: Policy, desk: ZtDesk): string {
  const r = p.rules;
  const bits: string[] = [];
  if (r.everyone) bits.push('everyone');
  if (r.emails.length) bits.push(`${r.emails.length} email${r.emails.length > 1 ? 's' : ''}`);
  if (r.domains.length) bits.push(r.domains.map((d) => `@${d}`).join(', '));
  for (const g of r.groups) bits.push(desk.groups.find((x) => x.id === g)?.name || 'removed group');
  for (const t of r.serviceTokens) bits.push(desk.tokens.find((x) => x.id === t)?.name || 'removed token');
  for (const l of [...r.includeLists, ...r.ipLists]) bits.push(desk.lists.find((x) => x.id === l)?.name || 'removed list');
  if (r.idpGroups.length) bits.push(`SSO ${r.idpGroups.join(', ')}`);
  if (r.ips.length) bits.push(`from ${r.ips.join(', ')}`);
  if (r.countries.length) bits.push(r.countries.join(', '));
  if (r.requireMfa) bits.push('2FA required');
  if (r.requireDevice) bits.push('approved device');
  if (r.approval) bits.push('approval required');
  if (r.justification) bits.push('reason required');
  if (r.hours) bits.push(`${r.hours.start}:00–${r.hours.end}:00 ${r.timezone}`);
  if (r.days.length) bits.push(`${r.days.length} days a week`);
  if (r.expiresAt) bits.push(`${Date.parse(r.expiresAt) < Date.now() ? 'expired' : 'expires'} ${when(r.expiresAt)}`);
  return bits.join(' · ') || 'No conditions';
}

export function ZeroTrustDesk({ initialTab = 'overview', deskId = DESK_WORKFLOW_ID }: { initialTab?: Tab; deskId?: string }) {
  const [desk, setDesk] = useState<ZtDesk | null>(null);
  const [owner, setOwner] = useState('');
  const [canEdit, setCanEdit] = useState(false);
  const [checkout, setCheckout] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [secret, setSecret] = useState<{ title: string; rows: Array<[string, string]>; gateway?: ZtApp | { id: string } } | null>(null);
  const [setupApp, setSetupApp] = useState<ZtApp | null>(null);
  const [query, setQuery] = useState('');
  const [outcome, setOutcome] = useState('all');
  const [test, setTest] = useState({ appId: '', email: '', ip: '', mfa: false, serviceTokenId: '', method: 'otp', country: '', idpGroups: '', os: '', deviceApproved: false, approved: false });
  const [logKind, setLogKind] = useState('');
  const [logApp, setLogApp] = useState('');
  const [found, setFound] = useState<ZtDesk['events'] | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [settings, setSettings] = useState<ZtSettings | null>(null);
  const [storeConnected, setStoreConnected] = useState(true);
  const [tunnelCount, setTunnelCount] = useState<number | null>(null);
  const [onlineTunnels, setOnlineTunnels] = useState<number | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await fetch('/api/portal/zero-trust');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStoreConnected(false);
        throw new Error(deskError(json, 'Zero Trust could not be loaded.'));
      }
      const d = json.data;
      setStoreConnected(true);
      if (!d.entitled) {
        setCheckout(d.checkout);
        return;
      }
      setDesk(d.desk);
      setSettings(d.desk.settings);
      setOwner(d.owner);
      setCanEdit(d.canEdit);
      const tunnelsRes = await fetch('/api/cloud/tunnel', { cache: 'no-store' });
      const tunnelsJson = await tunnelsRes.json().catch(() => null);
      if (tunnelsRes.ok) {
        const list = Array.isArray(tunnelsJson?.data?.tunnels) ? tunnelsJson.data.tunnels : [];
        setTunnelCount(list.length);
        setOnlineTunnels(list.filter((row: { status?: string }) => row.status === 'online').length);
      } else {
        setTunnelCount(null);
        setOnlineTunnels(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Zero Trust could not be loaded.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const deskPath = initialTab === 'apps' ? '/portal/app-access' : '/portal/zero-trust';
  const { live } = useDeskSync({
    path: deskPath,
    onRemoteChange: () => void load(true),
  });

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab');
    if (TABS.some(([k]) => k === wanted)) setTab(wanted as Tab);
    void load();
  }, [load]);

  const go = (next: Tab) => {
    setTab(next);
    setQuery('');
    const url = new URL(window.location.href);
    if (next === initialTab) url.searchParams.delete('tab');
    else url.searchParams.set('tab', next);
    window.history.replaceState(window.history.state, '', url);
  };

  const call = async (action: string, payload: Record<string, unknown>) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/portal/zero-trust', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, owner, ...payload }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(deskError(json, 'The change was not saved.'));
      const { result, desk: next } = json.data as { result: Record<string, unknown>; desk?: ZtDesk };
      if (next) {
        setDesk(next);
        setSettings(next.settings);
      }
      if (action === 'import_config') return result;
      if (result.oidcClientSecret) {
        setSetupApp(null);
        setSecret({ title: 'Single sign-on credentials', rows: [['Issuer', `${publishedSiteOrigin()}/api/access/oidc/${result.oidcClientId}`], ['Client ID', String(result.oidcClientId)], ['Client secret', String(result.oidcClientSecret)]] });
      } else if (result.webhookSecret) {
        setSecret({ title: 'Webhook signing secret', rows: [['Signing secret', String(result.webhookSecret)]] });
      } else if (result.gatewayToken) {
        const appId = String(result.id || payload.id);
        setSetupApp(null);
        setSecret({ title: 'Gateway token', rows: [['Gateway token', String(result.gatewayToken)]], gateway: { id: appId } });
      } else if (result.secret) {
        setSecret({ title: 'Service token', rows: [['X-VH-Client-Id', String(result.clientId)], ['X-VH-Client-Secret', String(result.secret)]] });
      }
      return result;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The change was not saved.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const save = async (action: string, payload: Record<string, unknown>) => {
    const result = await call(action, payload);
    if (result) setNotice('Saved.');
    return Boolean(result);
  };
  const remove = (kind: string, id: string, name: string) => {
    if (window.confirm(`Delete ${name}?`)) void call('delete', { kind, id }).then((r) => r && setNotice(`${name} deleted.`));
  };
  const open = (e: Editor) => {
    setError('');
    setEditor(e);
  };

  const appName = (id: string | null) => desk?.apps.find((a) => a.id === id)?.name || '';
  const events = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (found || desk?.events || []).filter((e) => (outcome === 'all' || e.outcome === outcome) && (!logKind || e.kind === logKind) && (!logApp || e.appId === logApp) && (!q || `${e.actor} ${e.ip} ${e.detail} ${e.kind}`.toLowerCase().includes(q)));
  }, [desk, found, query, outcome, logKind, logApp]);

  const exportLogs = () => {
    const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
    const rows = [['time', 'kind', 'outcome', 'application', 'actor', 'ip', 'detail'], ...events.map((e) => [e.createdAt || '', e.kind, e.outcome, appName(e.appId), e.actor, e.ip, e.detail])];
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zero-trust-logs.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const header = (
    <ConsolePageHeader
      title={deskId === 'access' || initialTab === 'apps' ? 'Application access' : 'Zero Trust'}
      description={`Put identity-based access in front of your applications and private services. ${ZT_HONESTY}`}
      breadcrumbs={[{ href: '/portal', label: 'Portal' }, { label: initialTab === 'apps' ? 'Application access' : 'Zero Trust' }]}
      actions={
        <>
          <Link className="console-btn" href="/portal/cloud/tunnels">Tunnels</Link>
          <Link className="console-btn" href="/portal/desk/gateway">Gateway</Link>
          <Link className="console-btn" href="/portal/connectors">Connectors</Link>
          <ConsoleBtn onClick={() => void load()} disabled={loading}><RefreshCw className="h-3.5 w-3.5" /> Refresh</ConsoleBtn>
        </>
      }
    />
  );

  if (checkout) {
    return (
      <div className="space-y-5">
        {header}
        <ConsoleEmpty title="Zero Trust is included with tunnel, WAF, and server plans" hint="Add one of these plans to protect your applications." action={<Link className="console-btn" data-variant="primary" href={checkout}>View plans</Link>} />
      </div>
    );
  }
  if (!desk) {
    return (
      <div className="space-y-5">
        {header}
        {error ? <DeskNotice tone="error">{error}</DeskNotice> : <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-text-muted-v4" /></div>}
      </div>
    );
  }

  const panel = { desk, canEdit, busy, call, remove, notify: setNotice };
  const pendingRequests = desk.requests.filter((r) => r.status === 'pending').length;
  const findings = posture(desk);
  const editorProps = { desk, save, busy, error, onClose: () => { setEditor(null); setError(''); } };
  const add = (label: string, e: Editor) => (canEdit ? <ConsoleBtn variant="primary" onClick={() => open(e)}><Plus className="h-3.5 w-3.5" /> {label}</ConsoleBtn> : null);
  const editDelete = (e: Editor, kind: string, item: { id: string; name: string }) =>
    canEdit ? (
      <>
        <ConsoleBtn onClick={() => open(e)}>Edit</ConsoleBtn>
        <ConsoleBtn variant="danger" disabled={busy} onClick={() => remove(kind, item.id, item.name)}>Delete</ConsoleBtn>
      </>
    ) : null;

  const allowed = desk.daily.reduce((n, d) => n + d.allowed, 0);
  const denied = desk.daily.reduce((n, d) => n + d.denied, 0);
  const peak = Math.max(1, ...desk.daily.map((d) => d.allowed + d.denied));
  const users = Array.from(new Set(desk.sessions.map((s) => s.email)));
  const steps = [
    { done: desk.policies.length > 0, label: 'Create an access policy', go: () => { go('policies'); open({ kind: 'policy', item: null }); } },
    { done: desk.apps.length > 0, label: 'Add an application', go: () => { go('apps'); open({ kind: 'app', item: null }); } },
    { done: desk.apps.some((a) => a.gatewaySeenAt) || desk.tunnels.some((t) => t.accessAppId), label: 'Start a gateway or attach a tunnel', go: () => go('apps') },
  ];

  return (
    <div className="space-y-5">
      {header}
      <ProviderStatusBanner
        connected={storeConnected}
        provider="Zero Trust Access store"
        detail={storeConnected ? 'Apps, policies, and sessions load from the Access API on this account.' : 'The Access store did not respond. Usage stays blocked until the store returns.'}
      />
      <DeskWorkflow deskId={deskId} leaf={initialTab} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Applications" value={desk.apps.length} />
        <HonestMeter label="Policies" value={desk.policies.length} />
        <HonestMeter label="Allowed (14d)" value={desk.daily.length ? allowed : null} />
        <HonestMeter label="Denied (14d)" value={desk.daily.length ? denied : null} />
        <HonestMeter label="Tunnels" value={tunnelCount} />
        <HonestMeter label="Tunnels online" value={onlineTunnels} />
        <HonestMeter label="Gateway requests" value={desk.apps.some((app) => app.gatewaySeenAt) ? desk.apps.reduce((sum, app) => sum + (Number(app.gatewayInfo.requests) || 0), 0) : null} />
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        <Link className="underline" href="/portal/desk/dex">Digital experience</Link>
        <Link className="underline" href="/portal/desk/casb">CASB</Link>
        <Link className="underline" href="/portal/desk/dlp">DLP</Link>
        <Link className="underline" href="/portal/desk/browser-isolation">Browser isolation</Link>
      </div>
      <ConsoleStatStrip
        items={[
          { label: 'Applications', value: desk.apps.length },
          { label: 'Gateways online', value: desk.apps.filter((a) => recent(a.gatewaySeenAt)).length, tone: 'good' },
          { label: 'People', value: desk.users.length },
          { label: 'Active sessions', value: desk.sessions.length },
          { label: 'Allowed (14d)', value: allowed, tone: 'good' },
          { label: 'Denied (14d)', value: denied, tone: denied ? 'warn' : undefined },
          { label: 'Live sync', value: live ? 'connected' : 'reconnecting', tone: live ? 'good' : 'warn' },
        ]}
      />
      <p className="text-[11px] text-text-muted-v4 leading-relaxed">{ZT_HONESTY}</p>
      <div className="overflow-x-auto">
        <ConsoleTabs items={TABS.map(([k, label]) => ({ label: k === 'requests' && pendingRequests ? `${label} (${pendingRequests})` : label, active: tab === k, onClick: () => go(k) }))} />
      </div>
      {error && !editor ? <DeskNotice tone="error">{error}</DeskNotice> : null}
      {notice ? <DeskNotice tone="ok">{notice}</DeskNotice> : null}
      {!canEdit ? <DeskNotice tone="warn">You have read-only access to this account.</DeskNotice> : null}
      {desk.settings.config.lockdown ? (
        <DeskNotice tone="error">
          Emergency lockdown is on. Nobody can reach your applications.{' '}
          {canEdit ? <button type="button" className="underline" onClick={() => void call('save_org', { config: { lockdown: false } })}>Turn off</button> : null}
        </DeskNotice>
      ) : null}
      {pendingRequests && tab !== 'requests' ? (
        <DeskNotice tone="warn">
          {pendingRequests} access {pendingRequests === 1 ? 'request is' : 'requests are'} waiting for review.{' '}
          <button type="button" className="underline" onClick={() => go('requests')}>Review</button>
        </DeskNotice>
      ) : null}

      {tab === 'overview' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {steps.some((s) => !s.done) ? (
            <DeskPanel title="Get started" className="lg:col-span-2">
              <ol className="grid gap-3 sm:grid-cols-3">
                {steps.map((s, i) => (
                  <li key={s.label}>
                    <button type="button" disabled={!canEdit} onClick={s.go} className="flex w-full items-center gap-3 rounded-lg border border-hairline bg-ink-surface-2 p-3 text-left text-xs text-text-primary-v4 hover:border-signal">
                      <ConsoleChip tone={s.done ? 'good' : 'signal'}>{s.done ? 'Done' : i + 1}</ConsoleChip> {s.label}
                    </button>
                  </li>
                ))}
              </ol>
            </DeskPanel>
          ) : null}
          <DeskPanel title="Access decisions" hint="Last 14 days">
            {desk.daily.length ? (
              <div className="flex h-36 items-end gap-1" role="img" aria-label={`${allowed} allowed and ${denied} denied`}>
                {Array.from({ length: 14 }, (_, i) => {
                  const day = new Date(Date.now() - (13 - i) * 86_400_000).toISOString().slice(0, 10);
                  return desk.daily.find((d) => d.day === day) || { day, allowed: 0, denied: 0 };
                }).map((d) => (
                  <div key={d.day} title={`${d.day}: ${d.allowed} allowed, ${d.denied} denied`} className="flex h-full flex-1 flex-col justify-end rounded-sm bg-ink-surface-2">
                    <div className="bg-red-400/70" style={{ height: `${(d.denied / peak) * 100}%` }} />
                    <div className="bg-emerald-400/70" style={{ height: `${(d.allowed / peak) * 100}%` }} />
                  </div>
                ))}
              </div>
            ) : <p className="text-xs text-text-muted-v4">No access decisions yet.</p>}
          </DeskPanel>
          <DeskPanel title="Application launcher" hint="Open a protected application" actions={desk.settings.slug ? <a className="console-btn" href={`/access-login/apps?team=${desk.settings.slug}`} target="_blank" rel="noreferrer">Team launcher</a> : <ConsoleBtn onClick={() => go('settings')}>Set up team launcher</ConsoleBtn>}>
            {desk.apps.some((a) => a.launcher && a.enabled) ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {desk.apps.filter((a) => a.launcher && a.enabled).map((a) => (
                  <a key={a.id} href={a.publicUrl || `/access-login?app=${a.id}`} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-2 rounded-lg border border-hairline bg-ink-surface-2 p-3 text-xs text-text-primary-v4 hover:border-signal">
                    <span className="truncate">{a.name}</span><ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                ))}
              </div>
            ) : <p className="text-xs text-text-muted-v4">Applications you add appear here.</p>}
          </DeskPanel>
          <DeskPanel title="Test access" hint="Check what a policy would decide">
            <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
              e.preventDefault();
              setVerdict(null);
              const r = await call('test_access', { ...test, idpGroups: list(test.idpGroups), appId: test.appId || desk.apps[0]?.id });
              if (r) setVerdict(r.verdict as Verdict);
            }}>
              <DeskField label="Application">
                <select className={deskInput} value={test.appId || desk.apps[0]?.id || ''} onChange={(e) => setTest({ ...test, appId: e.target.value })}>
                  {desk.apps.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </DeskField>
              <DeskField label="Email"><input className={deskInput} value={test.email} onChange={(e) => setTest({ ...test, email: e.target.value })} /></DeskField>
              <DeskField label="IP address"><input className={deskInput} value={test.ip} onChange={(e) => setTest({ ...test, ip: e.target.value })} placeholder="203.0.113.5" /></DeskField>
              <DeskField label="Service token">
                <select className={deskInput} value={test.serviceTokenId} onChange={(e) => setTest({ ...test, serviceTokenId: e.target.value })}>
                  <option value="">None</option>
                  {desk.tokens.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </DeskField>
              <DeskField label="Sign-in method">
                <select className={deskInput} value={test.method} onChange={(e) => setTest({ ...test, method: e.target.value })}>
                  <option value="otp">Email code</option><option value="portal">VaultHost account</option><option value="sso">Single sign-on</option>
                </select>
              </DeskField>
              <DeskField label="Country"><input className={deskInput} maxLength={2} value={test.country} onChange={(e) => setTest({ ...test, country: e.target.value })} placeholder="IN" /></DeskField>
              <DeskField label="Identity provider groups"><input className={deskInput} value={test.idpGroups} onChange={(e) => setTest({ ...test, idpGroups: e.target.value })} /></DeskField>
              <DeskField label="Operating system">
                <select className={deskInput} value={test.os} onChange={(e) => setTest({ ...test, os: e.target.value })}>
                  <option value="">Unknown</option>
                  {OS_NAMES.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </DeskField>
              <div className="flex flex-wrap gap-3 text-xs text-text-primary-v4 sm:col-span-2">
                <label className="flex items-center gap-2"><input type="checkbox" checked={test.mfa} onChange={(e) => setTest({ ...test, mfa: e.target.checked })} /> Signed in with 2FA</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={test.deviceApproved} onChange={(e) => setTest({ ...test, deviceApproved: e.target.checked })} /> Approved device</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={test.approved} onChange={(e) => setTest({ ...test, approved: e.target.checked })} /> Approval granted</label>
              </div>
              <div className="flex justify-end sm:col-span-2"><ConsoleBtn type="submit" variant="primary" disabled={busy || !desk.apps.length}>Test</ConsoleBtn></div>
            </form>
            {verdict ? <div className="mt-3"><DeskNotice tone={verdict.allowed ? 'ok' : verdict.needsApproval ? 'warn' : 'error'}>{verdict.reason}</DeskNotice></div> : null}
          </DeskPanel>
          <DeskPanel title="Recent activity" actions={<ConsoleBtn onClick={() => go('logs')}>All logs</ConsoleBtn>}>
            {desk.events.length ? (
              <ul className="divide-y divide-hairline">
                {desk.events.slice(0, 6).map((e) => (
                  <Row key={e.id} title={<span className="text-xs">{e.detail}</span>} meta={[e.actor, appName(e.appId), when(e.createdAt)].filter(Boolean).join(' · ')} />
                ))}
              </ul>
            ) : <p className="text-xs text-text-muted-v4">Nothing recorded yet.</p>}
          </DeskPanel>
          <DeskPanel title="Security recommendations" hint={findings.length ? `${findings.length} to review` : 'Nothing to review'} className="lg:col-span-2">
            {findings.length ? (
              <ul className="grid gap-2 sm:grid-cols-2">
                {findings.map((f) => (
                  <li key={f.label}><button type="button" onClick={() => go(f.tab as Tab)} className="w-full rounded-lg border border-hairline bg-ink-surface-2 p-3 text-left text-xs text-text-primary-v4 hover:border-signal">{f.label}</button></li>
                ))}
              </ul>
            ) : <p className="text-xs text-text-muted-v4">{desk.apps.length ? 'Your setup covers the recommended protections.' : 'Recommendations appear once you add an application.'}</p>}
          </DeskPanel>
          <Insights desk={desk} />
        </div>
      ) : null}

      {tab === 'apps' ? (
        <DeskPanel title="Applications" hint="Each application is protected by its policies." actions={add('Add application', { kind: 'app', item: null })}>
          {desk.apps.length ? (
            <ul className="divide-y divide-hairline">
              {desk.apps.map((a) => {
                const web = a.kind === 'web' || a.kind === 'api';
                const tunnels = desk.tunnels.filter((t) => t.accessAppId === a.id);
                return (
                  <Row key={a.id}
                    title={<>{a.name}<ConsoleChip>{KIND_LABEL[a.kind]}</ConsoleChip>{!a.enabled ? <ConsoleChip tone="warn">Disabled</ConsoleChip> : null}{a.config.maintenance ? <ConsoleChip tone="warn">Maintenance</ConsoleChip> : null}
                      {web ? <ConsoleChip tone={recent(a.gatewaySeenAt) ? 'good' : 'default'}>{recent(a.gatewaySeenAt) ? 'Gateway online' : 'Gateway offline'}</ConsoleChip> : null}</>}
                    meta={[a.publicUrl ? `${a.publicUrl}${a.pathPrefix === '/' ? '' : a.pathPrefix}` : '', a.originUrl].filter(Boolean).join(' → ') || a.config.description}
                    actions={<>
                      {a.kind !== 'bookmark' ? <ConsoleBtn onClick={() => setSetupApp(a)}>Connect</ConsoleBtn> : null}
                      {canEdit ? <ConsoleBtn disabled={busy} onClick={() => void call('toggle_app', { id: a.id })}>{a.enabled ? 'Disable' : 'Enable'}</ConsoleBtn> : null}
                      {canEdit ? <ConsoleBtn disabled={busy} onClick={() => void save('clone_app', { id: a.id })}>Duplicate</ConsoleBtn> : null}
                      {editDelete({ kind: 'app', item: a }, 'app', a)}
                    </>}>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {a.policyIds.length ? a.policyIds.map((id) => <ConsoleChip key={id} tone="signal">{desk.policies.find((p) => p.id === id)?.name || 'Policy'}</ConsoleChip>) : <ConsoleChip tone="bad">No policy: all access denied</ConsoleChip>}
                      {tunnels.map((t) => <ConsoleChip key={t.id}>Tunnel {t.name}</ConsoleChip>)}
                      {a.config.waf !== 'off' ? <ConsoleChip>Firewall {a.config.waf}</ConsoleChip> : null}
                      {a.config.dlp !== 'off' ? <ConsoleChip>DLP {a.config.dlp}</ConsoleChip> : null}
                    </div>
                    {a.gatewaySeenAt ? (
                      <p className="mt-2 text-[11px] text-text-muted-v4">
                        Gateway {String(a.gatewayInfo.version || '')} on {String(a.gatewayInfo.hostname || 'unknown')} · {Number(a.gatewayInfo.requests) || 0} requests · {Number(a.gatewayInfo.blocked) || 0} blocked
                        {Number(a.gatewayInfo.latencyMs) ? ` · ${Number(a.gatewayInfo.latencyMs)} ms` : ''} · seen {when(a.gatewaySeenAt)}
                      </p>
                    ) : null}
                  </Row>
                );
              })}
            </ul>
          ) : <ConsoleEmpty title="No applications yet" hint="Add a web app, API, SSH host, TCP service, or SaaS single sign-on." />}
        </DeskPanel>
      ) : null}

      {tab === 'policies' ? (
        <DeskPanel title="Policies" hint="Deny policies always win. Access is refused unless a policy allows it." actions={add('Add policy', { kind: 'policy', item: null })}>
          {desk.policies.length ? (
            <ul className="divide-y divide-hairline">
              {desk.policies.map((p) => (
                <Row key={p.id} title={<>{p.name}<ConsoleChip tone={p.decision === 'deny' ? 'bad' : p.decision === 'bypass' ? 'warn' : 'good'}>{DECISION_LABEL[p.decision]}</ConsoleChip></>}
                  meta={`${policySummary(p, desk)} · used by ${desk.apps.filter((a) => a.policyIds.includes(p.id)).length} apps`}
                  actions={editDelete({ kind: 'policy', item: p }, 'policy', p)} />
              ))}
            </ul>
          ) : <ConsoleEmpty title="No policies yet" hint="Decide who may reach your applications." />}
        </DeskPanel>
      ) : null}

      {tab === 'identity' ? <IdentityPanel {...panel} callback={callback} edit={(item) => open({ kind: 'idp', item })} add={add('Add provider', { kind: 'idp', item: null })} /> : null}
      {tab === 'people' ? <PeoplePanel {...panel} add={add('Add people', { kind: 'users' })} /> : null}
      {tab === 'devices' ? <DevicesPanel {...panel} /> : null}
      {tab === 'requests' ? <RequestsPanel {...panel} /> : null}

      {tab === 'groups' ? (
        <div className="space-y-4">
        <DeskPanel title="Groups" hint="Reuse the same people across policies." actions={add('Add group', { kind: 'group', item: null })}>
          {desk.groups.length ? (
            <ul className="divide-y divide-hairline">
              {desk.groups.map((g) => (
                <Row key={g.id} title={g.name} meta={[...g.domains.map((d) => `@${d}`), ...g.emails].slice(0, 8).join(', ') + (g.emails.length + g.domains.length > 8 ? ' …' : '')} actions={editDelete({ kind: 'group', item: g }, 'group', g)} />
              ))}
            </ul>
          ) : <ConsoleEmpty title="No groups yet" />}
        </DeskPanel>
        <ListsPanel {...panel} edit={(item) => open({ kind: 'list', item })} add={add('Add list', { kind: 'list', item: null })} />
        </div>
      ) : null}

      {tab === 'tokens' ? (
        <DeskPanel title="Service tokens" hint="Let scripts and services in with X-VH-Client-Id and X-VH-Client-Secret headers." actions={add('Create token', { kind: 'token' })}>
          {desk.tokens.length ? (
            <ul className="divide-y divide-hairline">
              {desk.tokens.map((t) => (
                <Row key={t.id} title={<>{t.name}{t.revoked ? <ConsoleChip tone="bad">Revoked</ConsoleChip> : null}</>}
                  meta={`${t.clientId} · expires ${t.expiresAt ? when(t.expiresAt) : 'never'} · last used ${t.lastUsedAt ? when(t.lastUsedAt) : 'never'}${t.allowedIps.length ? ` · only from ${t.allowedIps.join(', ')}` : ''}`}
                  actions={canEdit ? <>
                    {!t.revoked ? <ConsoleBtn disabled={busy} onClick={() => void call('rotate_token', { id: t.id })}>Rotate</ConsoleBtn> : null}
                    {!t.revoked ? <ConsoleBtn disabled={busy} onClick={() => window.confirm(`Revoke ${t.name}?`) && void call('revoke_token', { id: t.id })}>Revoke</ConsoleBtn> : null}
                    <ConsoleBtn variant="danger" disabled={busy} onClick={() => remove('token', t.id, t.name)}>Delete</ConsoleBtn>
                  </> : null} />
              ))}
            </ul>
          ) : <ConsoleEmpty title="No service tokens yet" />}
        </DeskPanel>
      ) : null}

      {tab === 'traffic' ? (
        <DeskPanel title="Traffic rules" hint="Gateways apply these before checking identity." actions={add('Add rule', { kind: 'rule', item: null })}>
          {desk.rules.length ? (
            <ul className="divide-y divide-hairline">
              {desk.rules.map((r) => (
                <Row key={r.id}
                  title={<>{r.name}<ConsoleChip tone={r.action === 'block' ? 'bad' : r.action === 'allow' ? 'good' : 'warn'}>{r.action === 'rate_limit' ? `${r.limitPerMinute}/min` : r.action}</ConsoleChip>{!r.enabled ? <ConsoleChip>Off</ConsoleChip> : null}</>}
                  meta={`#${r.priority} · ${r.appId ? appName(r.appId) : 'All applications'} · ${[...r.match.ips, ...r.match.paths, ...r.match.methods, ...r.match.userAgents, ...r.match.countries, ...r.match.ipLists.map((id) => desk.lists.find((l) => l.id === id)?.name || 'list')].join(', ')}`}
                  actions={editDelete({ kind: 'rule', item: r }, 'rule', r)} />
              ))}
            </ul>
          ) : <ConsoleEmpty title="No traffic rules yet" hint="Block IP ranges or paths, or rate limit requests." />}
        </DeskPanel>
      ) : null}

      {tab === 'sessions' ? (
        <DeskPanel title="Active sessions" hint={`${users.length} signed-in ${users.length === 1 ? 'person' : 'people'}`}
          actions={canEdit && desk.sessions.length ? <ConsoleBtn variant="danger" disabled={busy} onClick={() => window.confirm('Sign everyone out?') && void call('revoke_sessions', {})}>Revoke all</ConsoleBtn> : null}>
          {desk.sessions.length ? (
            <ul className="divide-y divide-hairline">
              {desk.sessions.map((s) => (
                <Row key={s.id} title={<>{s.email}<ConsoleChip>{methodLabel(s.method)}</ConsoleChip>{s.country ? <ConsoleChip>{s.country}</ConsoleChip> : null}</>}
                  meta={[appName(s.appId), s.policy, s.ip, s.purpose ? `Reason: ${s.purpose}` : '', `last seen ${when(s.lastSeenAt)}`, `expires ${when(s.expiresAt)}`].filter(Boolean).join(' · ')}
                  actions={canEdit ? <>
                    <ConsoleBtn disabled={busy} onClick={() => void call('revoke_session', { id: s.id })}>Revoke</ConsoleBtn>
                    <ConsoleBtn disabled={busy} onClick={() => void call('revoke_sessions', { email: s.email })}>Revoke user</ConsoleBtn>
                  </> : null} />
              ))}
            </ul>
          ) : <ConsoleEmpty title="No active sessions" />}
        </DeskPanel>
      ) : null}

      {tab === 'logs' ? (
        <DeskPanel title="Logs" hint={`Kept for ${desk.settings.logRetentionDays} days`} actions={<ConsoleBtn onClick={exportLogs} disabled={!events.length}><Download className="h-3.5 w-3.5" /> Export CSV</ConsoleBtn>}>
          <ConsoleToolbar search={query} onSearchChange={setQuery} searchPlaceholder="Search email, IP, or detail">
            <select aria-label="Outcome" className="rounded-lg border border-hairline bg-ink-surface-2 px-2 py-1.5 text-xs text-text-primary-v4" value={outcome} onChange={(e) => setOutcome(e.target.value)}>
              <option value="all">All outcomes</option>
              <option value="allowed">Allowed</option>
              <option value="denied">Denied</option>
              <option value="info">Changes</option>
            </select>
            <select aria-label="Event type" className={filterSelect} value={logKind} onChange={(e) => setLogKind(e.target.value)}>
              <option value="">All types</option>
              {EVENT_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
            <select aria-label="Application" className={filterSelect} value={logApp} onChange={(e) => setLogApp(e.target.value)}>
              <option value="">All applications</option>
              {desk.apps.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <ConsoleBtn disabled={busy} onClick={async () => {
              const r = await call('search_events', { q: query, kind: logKind, outcome: outcome === 'all' ? '' : outcome, appId: logApp, days: desk.settings.logRetentionDays });
              if (r) setFound(r.events as ZtDesk['events']);
            }}>Search all history</ConsoleBtn>
            {found ? <ConsoleBtn onClick={() => setFound(null)}>Show latest</ConsoleBtn> : null}
          </ConsoleToolbar>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-text-muted-v4"><tr>{['Time', 'Outcome', 'Type', 'Application', 'Actor', 'IP', 'Detail'].map((h) => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-hairline text-text-secondary-v4">
                {events.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap px-2 py-2">{when(e.createdAt)}</td>
                    <td className="px-2 py-2"><ConsoleChip tone={e.outcome === 'denied' ? 'bad' : e.outcome === 'allowed' ? 'good' : 'default'}>{e.outcome}</ConsoleChip></td>
                    <td className="px-2 py-2">{e.kind}</td>
                    <td className="px-2 py-2">{appName(e.appId) || desk.tunnels.find((t) => t.id === e.tunnelId)?.name || '—'}</td>
                    <td className="px-2 py-2">{e.actor || '—'}</td>
                    <td className="px-2 py-2 font-mono">{e.ip || '—'}</td>
                    <td className="px-2 py-2 text-text-primary-v4">{e.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!events.length ? <p className="py-6 text-center text-xs text-text-muted-v4">No matching events.</p> : null}
          </div>
        </DeskPanel>
      ) : null}

      {tab === 'settings' && settings ? (
        <div className="space-y-4">
        <DeskPanel title="Settings">
          <form className="grid max-w-2xl gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void save('save_settings', settings); }}>
            <DeskField label="Team name" hint="Shown on the sign-in page."><input className={deskInput} value={settings.teamName} onChange={(e) => setSettings({ ...settings, teamName: e.target.value })} /></DeskField>
            <DeskField label="Default session (minutes)"><input className={deskInput} type="number" min={5} max={43200} value={settings.sessionMinutes} onChange={(e) => setSettings({ ...settings, sessionMinutes: Number(e.target.value) })} /></DeskField>
            <DeskField label="Keep logs (days)"><input className={deskInput} type="number" min={1} max={365} value={settings.logRetentionDays} onChange={(e) => setSettings({ ...settings, logRetentionDays: Number(e.target.value) })} /></DeskField>
            <fieldset className="space-y-2 text-xs text-text-primary-v4">
              <legend className="mb-2 font-medium">Sign-in methods</legend>
              <label className="flex items-center gap-2"><input type="checkbox" checked={settings.allowEmailOtp} onChange={(e) => setSettings({ ...settings, allowEmailOtp: e.target.checked })} /> One-time email code</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={settings.allowPortalLogin} onChange={(e) => setSettings({ ...settings, allowPortalLogin: e.target.checked })} /> VaultHost account</label>
            </fieldset>
            {canEdit ? <div className="sm:col-span-2"><ConsoleBtn type="submit" variant="primary" disabled={busy}>Save settings</ConsoleBtn></div> : null}
          </form>
        </DeskPanel>
        <OrgSettings key={JSON.stringify([desk.settings.slug, desk.settings.config])} {...panel} origin={publishedSiteOrigin()} />
        </div>
      ) : null}

      {editor?.kind === 'app' ? <AppEditor app={editor.item} {...editorProps} /> : null}
      {editor?.kind === 'policy' ? <PolicyEditor policy={editor.item} {...editorProps} /> : null}
      {editor?.kind === 'group' ? <GroupEditor group={editor.item} {...editorProps} /> : null}
      {editor?.kind === 'rule' ? <RuleEditor rule={editor.item} {...editorProps} /> : null}
      {editor?.kind === 'token' ? <TokenEditor {...editorProps} /> : null}
      {editor?.kind === 'idp' ? <IdpEditor idp={editor.item} callback={callback} {...editorProps} /> : null}
      {editor?.kind === 'list' ? <ListEditor item={editor.item} {...editorProps} /> : null}
      {editor?.kind === 'users' ? <UsersEditor {...editorProps} /> : null}

      {setupApp ? (
        <DeskModal title={`Connect ${setupApp.name}`} onClose={() => setSetupApp(null)} wide>
          <div className="space-y-4 text-xs text-text-secondary-v4">
            {setupApp.kind === 'web' || setupApp.kind === 'api' ? (
              <>
                <ol className="list-decimal space-y-1 pl-4">
                  <li>Run the gateway on the server that hosts {setupApp.originUrl}.</li>
                  <li>Send traffic for {setupApp.publicUrl} to the gateway on 127.0.0.1:8787.</li>
                  <li>Keep the origin closed to the internet so requests cannot skip the gateway.</li>
                </ol>
                <DeskCode label="Caddy example" value={`${setupApp.publicUrl.replace(/^https?:\/\//, '').split('/')[0]} {\n  reverse_proxy 127.0.0.1:8787\n}`} />
                {canEdit ? <ConsoleBtn variant="primary" disabled={busy} onClick={() => void call('rotate_gateway', { id: setupApp.id })}>Issue gateway token</ConsoleBtn> : null}
                <p>Your application receives the signed-in person in the <span className="font-mono">X-VH-User-Email</span> header and a signed identity token in <span className="font-mono">X-VH-Jwt-Assertion</span>. People can sign out at <span className="font-mono">/__vh/logout</span> and check their identity at <span className="font-mono">/__vh/whoami</span>.</p>
                <DeskCode label="Public keys for verifying the identity token" value={`${publishedSiteOrigin()}/api/access/oidc/${setupApp.id}/jwks`} />
                <DeskCode label="Forward-auth check for nginx, Traefik, or Caddy (service tokens and sessions)" value={`${publishedSiteOrigin()}/api/access/forward\nX-VH-Gateway: <gateway token>\nX-VH-Client-Ip: <visitor IP>`} />
                <p>If your proxy reports the visitor&apos;s country, start the gateway with <span className="font-mono">--country-header cf-ipcountry</span>.</p>
              </>
            ) : setupApp.kind === 'saas' ? (
              <>
                <p>Enter these values in the application&apos;s OpenID Connect settings.</p>
                <DeskCode label="Discovery URL" value={`${publishedSiteOrigin()}/api/access/oidc/${setupApp.id}/.well-known/openid-configuration`} />
                <DeskCode label="Issuer" value={`${publishedSiteOrigin()}/api/access/oidc/${setupApp.id}`} />
                <DeskCode label="Client ID" value={setupApp.id} />
                {canEdit ? <ConsoleBtn variant="primary" disabled={busy} onClick={() => window.confirm('Replace the current client secret?') && void call('rotate_client_secret', { id: setupApp.id })}>Issue new client secret</ConsoleBtn> : null}
              </>
            ) : (
              <p>Attach this application on the Access tab of a <Link className="text-signal underline" href="/portal/cloud/tunnels">tunnel</Link>. People then sign in at <a className="text-signal underline" href={`/access-login?app=${setupApp.id}`} target="_blank" rel="noreferrer">this access link</a>.</p>
            )}
          </div>
        </DeskModal>
      ) : null}

      {secret ? (
        <DeskModal title={secret.title} onClose={() => setSecret(null)} wide>
          <div className="space-y-4">
            <DeskNotice tone="warn">Copy this now. It will not be shown again.</DeskNotice>
            {secret.rows.map(([k, v]) => <DeskCode key={k} label={k} value={v} />)}
            {secret.gateway ? <ConnectorSetup mode="gateway" unit={`vh-gateway-${secret.gateway.id.slice(0, 8)}`} env={{ VH_TOKEN: secret.rows[0][1], VH_TRUST_PROXY: 'true' }} /> : null}
          </div>
        </DeskModal>
      ) : null}
    </div>
  );
}
