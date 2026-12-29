'use client';

import { useState } from 'react';
import { ConsoleChip } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { DeskCode, DeskField, DeskPanel, deskInput } from '@/components/console/DeskKit';
import { Multi, Num, Toggle } from '@/components/zerotrust/editors';
import { EVENT_KINDS, IDP_PROVIDERS, type OrgConfig } from '@/lib/zerotrust/config';
import { list, type ZtList } from '@/lib/zerotrust/policy';
import type { ZtDesk, ZtIdp } from '@/lib/zerotrust/store';

export const when = (v: string | null) => (v ? new Date(v).toLocaleString() : '—');
export const methodLabel = (m: string) => ({ otp: 'Email code', portal: 'Account', portal_mfa: 'Account + 2FA', sso: 'Single sign-on' } as Record<string, string>)[m] || m || '—';

export function Row({ title, meta, children, actions }: { title: React.ReactNode; meta?: React.ReactNode; children?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-text-primary-v4">{title}</div>
        {meta ? <p className="mt-1 break-words text-xs text-text-secondary-v4">{meta}</p> : null}
        {children}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </li>
  );
}

export type PanelProps = {
  desk: ZtDesk;
  canEdit: boolean;
  busy: boolean;
  call: (action: string, payload: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
  remove: (kind: string, id: string, name: string) => void;
  notify: (message: string) => void;
};

export function posture(desk: ZtDesk): Array<{ label: string; tab: string }> {
  const out: Array<{ label: string; tab: string }> = [];
  const c = desk.settings.config;
  const allows = desk.policies.filter((p) => p.decision === 'allow');
  const web = desk.apps.filter((a) => a.enabled && (a.kind === 'web' || a.kind === 'api'));
  const open = allows.filter((p) => p.rules.everyone && !p.rules.requireMfa && !p.rules.requireDevice && !p.rules.approval);
  if (open.length) out.push({ label: `${open.length} ${open.length === 1 ? 'policy allows' : 'policies allow'} anyone with a verified email`, tab: 'policies' });
  if (allows.length && !allows.some((p) => p.rules.requireMfa)) out.push({ label: 'No policy requires multi-factor authentication', tab: 'policies' });
  const bypass = desk.policies.filter((p) => p.decision === 'bypass').length;
  if (bypass) out.push({ label: `${bypass} bypass ${bypass === 1 ? 'policy skips' : 'policies skip'} sign-in`, tab: 'policies' });
  const noWaf = web.filter((a) => a.config.waf === 'off').length;
  if (noWaf) out.push({ label: `${noWaf} web ${noWaf === 1 ? 'application has' : 'applications have'} the firewall off`, tab: 'apps' });
  const long = desk.apps.filter((a) => a.enabled && a.kind !== 'bookmark' && a.sessionMinutes > 1440 && !a.config.idleMinutes).length;
  if (long) out.push({ label: `${long} ${long === 1 ? 'application keeps' : 'applications keep'} sessions longer than a day without an idle timeout`, tab: 'apps' });
  const forever = desk.tokens.filter((t) => !t.revoked && !t.expiresAt).length;
  if (forever) out.push({ label: `${forever} service ${forever === 1 ? 'token never expires' : 'tokens never expire'}`, tab: 'tokens' });
  const soon = desk.tokens.filter((t) => !t.revoked && t.expiresAt && Date.parse(t.expiresAt) - Date.now() < 14 * 86_400_000).length;
  if (soon) out.push({ label: `${soon} service ${soon === 1 ? 'token expires' : 'tokens expire'} within 14 days`, tab: 'tokens' });
  if (desk.apps.length && !c.lockoutThreshold) out.push({ label: 'Repeated failed sign-ins are not locked out', tab: 'settings' });
  if (desk.apps.length && !c.webhookUrl) out.push({ label: 'Events are not streamed to a log service', tab: 'settings' });
  const idle = desk.users.filter((u) => u.status === 'active' && u.lastLoginAt && Date.now() - Date.parse(u.lastLoginAt) > 90 * 86_400_000).length;
  if (idle) out.push({ label: `${idle} ${idle === 1 ? 'person has' : 'people have'} not signed in for 90 days`, tab: 'people' });
  return out;
}

export function Insights({ desk }: { desk: ZtDesk }) {
  const name = (id: string) => desk.apps.find((a) => a.id === id)?.name || 'Removed application';
  const blocks: Array<[string, Array<{ label: string; n: number }>]> = [
    ['Most used applications', desk.insights.apps.map((x) => ({ ...x, label: name(x.label) }))],
    ['Most active people', desk.insights.users],
    ['Top denied IP addresses', desk.insights.deniedIps],
  ];
  return (
    <DeskPanel title="Last 7 days" className="lg:col-span-2">
      <div className="grid gap-5 md:grid-cols-3">
        {blocks.map(([title, rows]) => {
          const max = Math.max(1, ...rows.map((r) => r.n));
          return (
            <div key={title}>
              <h3 className="mb-2 text-xs font-semibold text-text-primary-v4">{title}</h3>
              {rows.length ? rows.map((r) => (
                <div key={r.label} className="mb-2 text-[11px]">
                  <div className="flex justify-between gap-2 text-text-secondary-v4"><span className="truncate">{r.label}</span><span>{r.n}</span></div>
                  <div className="mt-1 h-1.5 rounded bg-ink-surface-2"><div className="h-full rounded bg-signal/70" style={{ width: `${(r.n / max) * 100}%` }} /></div>
                </div>
              )) : <p className="text-[11px] text-text-muted-v4">Nothing yet.</p>}
            </div>
          );
        })}
      </div>
    </DeskPanel>
  );
}

export function IdentityPanel({ desk, canEdit, busy, remove, edit, add, callback }: PanelProps & { edit: (i: ZtIdp | null) => void; add: React.ReactNode; callback: string }) {
  return (
    <div className="space-y-4">
      <DeskPanel title="Identity providers" hint="Let people sign in with your company single sign-on." actions={add}>
        {desk.idps.length ? (
          <ul className="divide-y divide-hairline">
            {desk.idps.map((i) => (
              <Row key={i.id} title={<>{i.name}<ConsoleChip>{IDP_PROVIDERS.find((p) => p.id === i.provider)?.label || i.provider}</ConsoleChip>{!i.enabled ? <ConsoleChip tone="warn">Off</ConsoleChip> : null}</>}
                meta={`${i.issuer} · client ${i.clientId}`}
                actions={canEdit ? <><ConsoleBtn onClick={() => edit(i)}>Edit</ConsoleBtn><ConsoleBtn variant="danger" disabled={busy} onClick={() => remove('idp', i.id, i.name)}>Delete</ConsoleBtn></> : null} />
            ))}
          </ul>
        ) : <ConsoleEmpty title="No identity providers yet" hint="Connect Google Workspace, Microsoft Entra ID, Okta, Auth0, Keycloak, GitHub, or any OpenID Connect provider." />}
      </DeskPanel>
      <DeskPanel title="Redirect URI" hint="Register this address in every identity provider.">
        <DeskCode value={callback} />
      </DeskPanel>
    </div>
  );
}

export function PeoplePanel({ desk, canEdit, busy, call, remove, add }: PanelProps & { add: React.ReactNode }) {
  const [q, setQ] = useState('');
  const rows = desk.users.filter((u) => `${u.email} ${u.name}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <DeskPanel title="People" hint="Everyone who has signed in or been added to your directory." actions={add}>
      {desk.users.length ? (
        <>
          <ConsoleToolbar search={q} onSearchChange={setQ} searchPlaceholder="Search people" />
          <ul className="mt-3 divide-y divide-hairline">
            {rows.map((u) => {
              const groups = desk.groups.filter((g) => g.emails.includes(u.email) || g.domains.includes(u.email.split('@')[1] || ''));
              const sessions = desk.sessions.filter((s) => s.email === u.email).length;
              return (
                <Row key={u.id} title={<>{u.name || u.email}{u.status === 'blocked' ? <ConsoleChip tone="bad">Blocked</ConsoleChip> : null}{sessions ? <ConsoleChip tone="good">{sessions} active</ConsoleChip> : null}</>}
                  meta={[u.name ? u.email : '', u.lastLoginAt ? `Last sign-in ${when(u.lastLoginAt)} via ${methodLabel(u.lastMethod)}` : 'Never signed in', u.lastIp, u.lastCountry, `${u.loginCount} sign-ins`].filter(Boolean).join(' · ')}
                  actions={canEdit ? <>
                    <ConsoleBtn disabled={busy} onClick={() => void call('set_user_status', { id: u.id, status: u.status === 'blocked' ? 'active' : 'blocked' })}>{u.status === 'blocked' ? 'Unblock' : 'Block'}</ConsoleBtn>
                    {sessions ? <ConsoleBtn disabled={busy} onClick={() => void call('revoke_sessions', { email: u.email })}>Sign out</ConsoleBtn> : null}
                    <ConsoleBtn variant="danger" disabled={busy} onClick={() => window.confirm(`Offboard ${u.email}? This blocks them and removes them from groups, lists, and allow policies.`) && void call('offboard_user', { email: u.email })}>Offboard</ConsoleBtn>
                    <ConsoleBtn disabled={busy} onClick={() => remove('user', u.id, u.email)}>Remove</ConsoleBtn>
                  </> : null}>
                  {groups.length || u.idpGroups.length ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {groups.map((g) => <ConsoleChip key={g.id} tone="signal">{g.name}</ConsoleChip>)}
                      {u.idpGroups.slice(0, 8).map((g) => <ConsoleChip key={g}>{g}</ConsoleChip>)}
                    </div>
                  ) : null}
                </Row>
              );
            })}
          </ul>
        </>
      ) : <ConsoleEmpty title="No people yet" hint="People appear here after their first sign-in." />}
    </DeskPanel>
  );
}

export function DevicesPanel({ desk, canEdit, busy, call, remove }: PanelProps) {
  const [filter, setFilter] = useState('all');
  const rows = desk.devices.filter((d) => filter === 'all' || d.status === filter);
  return (
    <DeskPanel title="Devices" hint="Browsers people have signed in from. Policies can require an approved device."
      actions={
        <select aria-label="Device status" className="rounded-lg border border-hairline bg-ink-surface-2 px-2 py-1.5 text-xs text-text-primary-v4" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">All devices</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="blocked">Blocked</option>
        </select>
      }>
      {rows.length ? (
        <ul className="divide-y divide-hairline">
          {rows.map((d) => (
            <Row key={d.id} title={<>{d.name}<ConsoleChip tone={d.status === 'approved' ? 'good' : d.status === 'blocked' ? 'bad' : 'warn'}>{d.status}</ConsoleChip></>}
              meta={`${d.email} · ${d.lastIp} · last seen ${when(d.lastSeenAt)} · first seen ${when(d.createdAt)}`}
              actions={canEdit ? <>
                {d.status !== 'approved' ? <ConsoleBtn variant="primary" disabled={busy} onClick={() => void call('set_device_status', { id: d.id, status: 'approved' })}>Approve</ConsoleBtn> : null}
                {d.status !== 'blocked' ? <ConsoleBtn disabled={busy} onClick={() => void call('set_device_status', { id: d.id, status: 'blocked' })}>Block</ConsoleBtn> : null}
                <ConsoleBtn variant="danger" disabled={busy} onClick={() => remove('device', d.id, d.name)}>Forget</ConsoleBtn>
              </> : null} />
          ))}
        </ul>
      ) : <ConsoleEmpty title="No devices" hint="Devices are recorded when people sign in." />}
    </DeskPanel>
  );
}

export function RequestsPanel({ desk, canEdit, busy, call }: PanelProps) {
  const [minutes, setMinutes] = useState<Record<string, number>>({});
  const appName = (id: string) => desk.apps.find((a) => a.id === id)?.name || 'Application';
  return (
    <DeskPanel title="Access requests" hint="Grant time-limited access for policies that require approval.">
      {desk.requests.length ? (
        <ul className="divide-y divide-hairline">
          {desk.requests.map((r) => {
            const live = r.status === 'approved' && r.expiresAt && Date.parse(r.expiresAt) > Date.now();
            const status = r.status === 'approved' && !live ? 'expired' : r.status;
            const fallback = desk.policies.find((p) => p.id === r.policyId)?.rules.approvalMinutes || 240;
            const value = minutes[r.id] ?? fallback;
            return (
              <Row key={r.id} title={<>{r.email} → {appName(r.appId)}<ConsoleChip tone={status === 'approved' ? 'good' : status === 'pending' ? 'warn' : status === 'expired' ? 'default' : 'bad'}>{status}</ConsoleChip></>}
                meta={[r.reason, when(r.createdAt), r.ip, r.decidedBy ? `by ${r.decidedBy}` : '', live ? `until ${when(r.expiresAt)}` : ''].filter(Boolean).join(' · ')}
                actions={canEdit && r.status === 'pending' ? <>
                  <select aria-label="Access duration" className="rounded-lg border border-hairline bg-ink-surface-2 px-2 py-1.5 text-xs text-text-primary-v4" value={value} onChange={(e) => setMinutes({ ...minutes, [r.id]: Number(e.target.value) })}>
                    {Array.from(new Set([fallback, 60, 240, 480, 1440, 10080])).sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m >= 1440 ? `${Math.round(m / 1440)}d` : m >= 60 ? `${Math.round(m / 6) / 10}h` : `${m}m`}</option>)}
                  </select>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void call('decide_request', { id: r.id, status: 'approved', minutes: value })}>Approve</ConsoleBtn>
                  <ConsoleBtn disabled={busy} onClick={() => void call('decide_request', { id: r.id, status: 'denied' })}>Deny</ConsoleBtn>
                </> : canEdit && live ? <ConsoleBtn variant="danger" disabled={busy} onClick={() => void call('decide_request', { id: r.id, status: 'revoked' })}>Revoke</ConsoleBtn> : null} />
            );
          })}
        </ul>
      ) : <ConsoleEmpty title="No access requests" hint="Turn on approval in an allow policy to collect requests here." />}
    </DeskPanel>
  );
}

export function ListsPanel({ desk, canEdit, busy, remove, edit, add }: PanelProps & { edit: (l: ZtList) => void; add: React.ReactNode }) {
  return (
    <DeskPanel title="Lists" hint="Reusable sets of IP addresses, emails, or domains for policies and traffic rules." actions={add}>
      {desk.lists.length ? (
        <ul className="divide-y divide-hairline">
          {desk.lists.map((l) => (
            <Row key={l.id} title={<>{l.name}<ConsoleChip>{l.kind}</ConsoleChip><ConsoleChip>{l.items.length} entries</ConsoleChip></>}
              meta={l.items.slice(0, 6).join(', ') + (l.items.length > 6 ? ' …' : '')}
              actions={canEdit ? <><ConsoleBtn onClick={() => edit(l)}>Edit</ConsoleBtn><ConsoleBtn variant="danger" disabled={busy} onClick={() => remove('list', l.id, l.name)}>Delete</ConsoleBtn></> : null} />
          ))}
        </ul>
      ) : <ConsoleEmpty title="No lists yet" />}
    </DeskPanel>
  );
}

export function OrgSettings({ desk, canEdit, busy, call, notify, origin }: PanelProps & { origin: string }) {
  const start = desk.settings.config;
  const [c, setC] = useState<OrgConfig>(start);
  const [slug, setSlug] = useState(desk.settings.slug);
  const [t, setT] = useState({ blockedEmails: start.blockedEmails.join(', '), blockedDomains: start.blockedDomains.join(', '), blockedIps: start.blockedIps.join(', ') });
  const set = <K extends keyof OrgConfig>(k: K, v: OrgConfig[K]) => setC((prev) => ({ ...prev, [k]: v }));
  const text = (k: 'notifyEmail' | 'webhookUrl' | 'brandColor' | 'brandLogo' | 'loginMessage' | 'supportUrl', label: string, placeholder?: string, hint?: string) => (
    <DeskField label={label} hint={hint}><input className={deskInput} value={c[k]} placeholder={placeholder} onChange={(e) => set(k, e.target.value)} /></DeskField>
  );
  const submit = async (extra: Record<string, unknown> = {}) => {
    const { webhookSecret: _s, ...rest } = c;
    const r = await call('save_org', { slug, config: { ...rest, blockedEmails: list(t.blockedEmails), blockedDomains: list(t.blockedDomains), blockedIps: list(t.blockedIps) }, ...extra });
    if (r) notify('Saved.');
  };
  const exportConfig = async () => {
    const r = await call('export_config', {});
    if (!r) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(r.export, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zero-trust-config.json';
    a.click();
    URL.revokeObjectURL(url);
  };
  const importConfig = async (file: File) => {
    let data: unknown;
    try {
      data = JSON.parse(await file.text());
    } catch {
      notify('That file is not valid JSON.');
      return;
    }
    if (!window.confirm('Import this configuration? Imported applications start disabled.')) return;
    const r = await call('import_config', { data });
    if (r) {
      const skipped = (r.skipped as string[]) || [];
      notify(`Imported ${r.imported} items.${skipped.length ? ` Skipped: ${skipped.slice(0, 3).join('; ')}` : ''}`);
    }
  };
  return (
    <div className="space-y-4">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <fieldset disabled={!canEdit} className="space-y-4">
          <DeskPanel title="Organisation protection" hint="Applied to every application before its policies.">
            <div className="space-y-3">
              <Toggle label="Emergency lockdown: refuse all access" checked={c.lockdown} onChange={(v) => set('lockdown', v)} />
              <div className="grid gap-3 sm:grid-cols-3">
                <DeskField label="Blocked emails"><textarea className={deskInput} rows={2} value={t.blockedEmails} onChange={(e) => setT({ ...t, blockedEmails: e.target.value })} /></DeskField>
                <DeskField label="Blocked email domains"><textarea className={deskInput} rows={2} value={t.blockedDomains} onChange={(e) => setT({ ...t, blockedDomains: e.target.value })} /></DeskField>
                <DeskField label="Blocked IP ranges"><textarea className={deskInput} rows={2} value={t.blockedIps} onChange={(e) => setT({ ...t, blockedIps: e.target.value })} /></DeskField>
              </div>
              {desk.lists.length ? <Multi ordered={false} label="Blocked lists" options={desk.lists} value={c.blockedLists} onChange={(v) => set('blockedLists', v)} empty="" /> : null}
              <div className="grid gap-3 sm:grid-cols-3">
                <Num label="Lock out after failed sign-ins" hint="Per IP address. 0 turns it off." max={1000} value={c.lockoutThreshold} onChange={(v) => set('lockoutThreshold', v)} />
                <Num label="Lockout window (minutes)" min={1} max={1440} value={c.lockoutMinutes} onChange={(v) => set('lockoutMinutes', v)} />
                <DeskField label="New devices">
                  <select className={deskInput} value={c.deviceApproval} onChange={(e) => set('deviceApproval', e.target.value as OrgConfig['deviceApproval'])}>
                    <option value="manual">Wait for approval</option>
                    <option value="auto">Approve automatically</option>
                  </select>
                </DeskField>
              </div>
            </div>
          </DeskPanel>
          <DeskPanel title="Notifications and log streaming">
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                {text('notifyEmail', 'Notification email', 'Account owner email')}
                {text('webhookUrl', 'Webhook URL', 'https://logs.example.com/ingest', 'Each event is signed with HMAC-SHA256 in X-VH-Signature.')}
              </div>
              <div className="flex flex-wrap gap-4">
                <Toggle label="Email me about access requests" checked={c.notifyRequests} onChange={(v) => set('notifyRequests', v)} />
                <Toggle label="Email me about new devices" checked={c.notifyNewDevice} onChange={(v) => set('notifyNewDevice', v)} />
              </div>
              {c.webhookUrl ? <Multi ordered={false} label="Events to stream" options={EVENT_KINDS.map((k) => ({ id: k, name: k }))} value={c.webhookKinds} onChange={(v) => set('webhookKinds', v)} empty="" /> : null}
              {start.webhookUrl && canEdit ? (
                <div className="flex flex-wrap gap-2">
                  <ConsoleBtn disabled={busy} onClick={async () => { const r = await call('test_webhook', {}); if (r) notify('Test event delivered.'); }}>Send test event</ConsoleBtn>
                  <ConsoleBtn disabled={busy} onClick={() => void submit({ rotateWebhook: true })}>Rotate signing secret</ConsoleBtn>
                </div>
              ) : null}
            </div>
          </DeskPanel>
          <DeskPanel title="Sign-in page and app launcher">
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <DeskField label="Launcher address" hint="Letters, numbers, and hyphens."><input className={deskInput} value={slug} placeholder="acme" onChange={(e) => setSlug(e.target.value.toLowerCase())} /></DeskField>
                {text('brandColor', 'Brand colour', '#0ea5e9')}
                {text('brandLogo', 'Logo URL', 'https://example.com/logo.png')}
                {text('supportUrl', 'Help link', 'https://example.com/help')}
              </div>
              {text('loginMessage', 'Message on the sign-in page')}
              <Toggle label="Enable the app launcher and shared sign-in across applications" checked={c.launcher} onChange={(v) => set('launcher', v)} />
              {desk.settings.slug && start.launcher ? <DeskCode label="Share this launcher with your team" value={`${origin}/access-login/apps?team=${desk.settings.slug}`} /> : null}
            </div>
          </DeskPanel>
          {canEdit ? <ConsoleBtn type="submit" variant="primary" disabled={busy}>Save organisation settings</ConsoleBtn> : null}
        </fieldset>
      </form>
      <DeskPanel title="Keys and configuration">
        <div className="flex flex-wrap items-center gap-2">
          <ConsoleBtn disabled={busy} onClick={() => void exportConfig()}>Export configuration</ConsoleBtn>
          {canEdit ? (
            <label className="console-btn cursor-pointer">
              Import configuration
              <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importConfig(f); }} />
            </label>
          ) : null}
          {canEdit ? <ConsoleBtn disabled={busy} onClick={() => window.confirm('Rotate the identity signing key?') && void call('rotate_signing_key', {}).then((r) => r && notify('Signing key rotated.'))}>Rotate signing key</ConsoleBtn> : null}
          {desk.signingKey ? <span className="text-[11px] text-text-muted-v4">Key {desk.signingKey.kid} · created {when(desk.signingKey.createdAt)}</span> : null}
        </div>
      </DeskPanel>
    </div>
  );
}
