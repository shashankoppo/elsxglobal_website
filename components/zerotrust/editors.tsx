'use client';

import { useState } from 'react';
import { ConsoleBtn } from '@/components/console/ConsoleKit';
import { DeskCode, DeskField, DeskModal, deskInput } from '@/components/console/DeskKit';
import { DLP_KINDS, IDP_PROVIDERS, parseAppConfig, type AppConfig } from '@/lib/zerotrust/config';
import { list, OS_NAMES, parseRules, type Decision, type GatewayRule, type Group, type LoginMethod, type Policy, type ZtList } from '@/lib/zerotrust/policy';
import type { ZtApp, ZtDesk, ZtIdp } from '@/lib/zerotrust/store';

type Save = (action: string, payload: Record<string, unknown>) => Promise<boolean>;

export const DECISION_LABEL: Record<Decision, string> = {
  allow: 'Allow',
  deny: 'Deny',
  bypass: 'Bypass',
  service: 'Service auth',
};

export const KIND_LABEL: Record<ZtApp['kind'], string> = {
  web: 'Web application',
  api: 'API',
  ssh: 'SSH',
  tcp: 'TCP service',
  saas: 'SaaS single sign-on',
  bookmark: 'Bookmark',
};

const DLP_LABEL: Record<string, string> = { card: 'Payment cards', private_key: 'Private keys', cloud_key: 'Cloud and API keys', aadhaar: 'Aadhaar numbers', pan: 'PAN numbers' };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const opts = (values: readonly string[], labels: Record<string, string> = {}) => values.map((id) => ({ id, name: labels[id] || id }));

function Shell({ title, onClose, onSubmit, busy, error, children }: { title: string; onClose: () => void; onSubmit: () => Promise<boolean>; busy: boolean; error: string; children: React.ReactNode }) {
  return (
    <DeskModal title={title} onClose={onClose} wide>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await onSubmit()) onClose();
        }}
      >
        {children}
        {error ? <p role="alert" className="text-xs text-red-300">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <ConsoleBtn onClick={onClose}>Cancel</ConsoleBtn>
          <ConsoleBtn type="submit" variant="primary" disabled={busy}>Save</ConsoleBtn>
        </div>
      </form>
    </DeskModal>
  );
}

export function Multi({ label, options, value, onChange, empty, ordered = true }: { label: string; options: Array<{ id: string; name: string }>; value: string[]; onChange: (v: string[]) => void; empty: string; ordered?: boolean }) {
  return (
    <fieldset className="text-xs text-text-primary-v4">
      <legend className="font-medium">{label}</legend>
      {options.length === 0 ? <p className="mt-1 text-[11px] text-text-muted-v4">{empty}</p> : (
        <div className="mt-1 flex flex-wrap gap-2">
          {options.map((o) => {
            const on = value.includes(o.id);
            return (
              <button key={o.id} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((v) => v !== o.id) : [...value, o.id])}
                className={`rounded-full border px-3 py-1 text-[11px] ${on ? 'border-signal text-signal' : 'border-hairline text-text-secondary-v4'}`}>
                {on && ordered ? `${value.indexOf(o.id) + 1}. ` : ''}{o.name}
              </button>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-text-primary-v4">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  );
}

function Section({ title, children, open }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="rounded-lg border border-hairline bg-ink-surface-2/40 p-3">
      <summary className="cursor-pointer text-xs font-semibold text-text-primary-v4">{title}</summary>
      <div className="mt-3 space-y-3">{children}</div>
    </details>
  );
}

function Text({ label, value, onChange, hint, placeholder, area, required }: { label: string; value: string; onChange: (v: string) => void; hint?: string; placeholder?: string; area?: boolean; required?: boolean }) {
  return (
    <DeskField label={label} hint={hint}>
      {area
        ? <textarea className={deskInput} rows={2} required={required} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        : <input className={deskInput} required={required} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}
    </DeskField>
  );
}

export function Num({ label, value, onChange, min = 0, max, hint }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; hint?: string }) {
  return (
    <DeskField label={label} hint={hint}>
      <input className={deskInput} type="number" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </DeskField>
  );
}

export type EditorProps = { desk: ZtDesk; save: Save; busy: boolean; error: string; onClose: () => void };

export function AppEditor({ app, desk, save, busy, error, onClose }: EditorProps & { app: ZtApp | null }) {
  const [f, setF] = useState({
    name: app?.name || '',
    kind: app?.kind || 'web',
    publicUrl: app?.publicUrl || '',
    originUrl: app?.originUrl || 'http://127.0.0.1:3000',
    pathPrefix: app?.pathPrefix || '/',
    policyIds: app?.policyIds || [],
    sessionMinutes: app?.sessionMinutes || desk.settings.sessionMinutes,
    enabled: app?.enabled ?? true,
    launcher: app?.launcher ?? true,
  });
  const [c, setC] = useState<AppConfig>(app?.config || parseAppConfig({}));
  const [t, setT] = useState({
    publicPaths: c.publicPaths.join(', '),
    corsOrigins: c.corsOrigins.join(', '),
    redirectUris: c.redirectUris.join('\n'),
    requestHeaders: Object.entries(c.requestHeaders).map(([k, v]) => `${k}: ${v}`).join('\n'),
  });
  const set = <K extends keyof AppConfig>(k: K, v: AppConfig[K]) => setC((prev) => ({ ...prev, [k]: v }));
  const web = f.kind === 'web' || f.kind === 'api';
  const linked = f.kind === 'saas' || f.kind === 'bookmark';
  const submit = () => save('save_app', {
    ...f,
    id: app?.id,
    config: { ...c, publicPaths: list(t.publicPaths), corsOrigins: list(t.corsOrigins), redirectUris: list(t.redirectUris), requestHeaders: t.requestHeaders },
  });
  return (
    <Shell title={app ? `Edit ${app.name}` : 'Add application'} onClose={onClose} busy={busy} error={error} onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Text label="Name" required value={f.name} onChange={(name) => setF({ ...f, name })} placeholder="Internal dashboard" />
        <DeskField label="Type">
          <select className={deskInput} value={f.kind} onChange={(e) => {
            const kind = e.target.value as ZtApp['kind'];
            const originUrl = kind === 'ssh' ? 'tcp://127.0.0.1:22' : kind === 'tcp' ? 'tcp://127.0.0.1:5432' : f.originUrl.startsWith('tcp') || !f.originUrl ? 'http://127.0.0.1:3000' : f.originUrl;
            setF({ ...f, kind, originUrl });
          }}>
            {(Object.keys(KIND_LABEL) as ZtApp['kind'][]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select>
        </DeskField>
        {web || linked ? (
          <Text label={f.kind === 'saas' ? 'Launch URL (optional)' : f.kind === 'bookmark' ? 'Link' : 'Public URL'} required={f.kind !== 'saas'}
            hint={f.kind === 'saas' ? 'Where the launcher sends people to start sign-in.' : 'The address people open in a browser.'}
            value={f.publicUrl} onChange={(publicUrl) => setF({ ...f, publicUrl })} placeholder="https://app.example.com" />
        ) : null}
        {!linked ? <Text label="Origin" required hint="Where the service listens on your server." value={f.originUrl} onChange={(originUrl) => setF({ ...f, originUrl })} /> : null}
        {web ? <Text label="Protected path" hint="Use / to protect the whole site." value={f.pathPrefix} onChange={(pathPrefix) => setF({ ...f, pathPrefix })} /> : null}
        {f.kind !== 'bookmark' ? <Num label="Session length (minutes)" min={5} max={43200} value={f.sessionMinutes} onChange={(sessionMinutes) => setF({ ...f, sessionMinutes })} /> : null}
        <Text label="Description" value={c.description} onChange={(v) => set('description', v)} placeholder="Shown on the sign-in page and launcher" />
        <Text label="Launcher category" value={c.category} onChange={(v) => set('category', v)} placeholder="Engineering" />
      </div>
      {f.kind === 'saas' ? (
        <Text area required label="Redirect URIs" hint="Copy the callback URL from the application's OpenID Connect settings. One per line." value={t.redirectUris} onChange={(redirectUris) => setT({ ...t, redirectUris })} placeholder="https://saas.example.com/oauth/callback" />
      ) : null}
      <Multi label="Policies" options={desk.policies.map((p) => ({ id: p.id, name: `${p.name} · ${DECISION_LABEL[p.decision]}` }))} value={f.policyIds} onChange={(policyIds) => setF({ ...f, policyIds })} empty="Create a policy first. Without one, nobody can get in." />
      <div className="flex flex-wrap gap-4">
        <Toggle label="Enabled" checked={f.enabled} onChange={(enabled) => setF({ ...f, enabled })} />
        <Toggle label="Show in launcher" checked={f.launcher} onChange={(launcher) => setF({ ...f, launcher })} />
      </div>
      {f.kind !== 'bookmark' ? (
        <Section title="Sign-in and sessions">
          <Multi ordered={false} label="Identity providers" options={desk.idps} value={c.idpIds} onChange={(v) => set('idpIds', v)} empty="Add an identity provider under Identity to offer single sign-on." />
          {desk.idps.length ? <p className="text-[11px] text-text-muted-v4">Leave all unselected to offer every enabled provider.</p> : null}
          <div className="flex flex-wrap gap-4">
            <Toggle label="Email code" checked={c.allowOtp} onChange={(v) => set('allowOtp', v)} />
            <Toggle label="VaultHost account" checked={c.allowPortal} onChange={(v) => set('allowPortal', v)} />
            <Toggle label="Go straight to the only identity provider" checked={c.autoRedirect} onChange={(v) => set('autoRedirect', v)} />
          </div>
          {f.kind !== 'saas' ? (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <Num label="Idle timeout (minutes)" hint="0 turns it off." max={43200} value={c.idleMinutes} onChange={(v) => set('idleMinutes', v)} />
                <Num label="Sessions per person" hint="0 means unlimited." max={100} value={c.maxSessions} onChange={(v) => set('maxSessions', v)} />
                {web ? (
                  <DeskField label="Cookie SameSite">
                    <select className={deskInput} value={c.sameSite} onChange={(e) => set('sameSite', e.target.value as AppConfig['sameSite'])}>
                      <option value="Lax">Lax</option>
                      <option value="Strict">Strict</option>
                    </select>
                  </DeskField>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-4">
                <Toggle label="Bind session to IP address" checked={c.bindIp} onChange={(v) => set('bindIp', v)} />
                {web ? <Toggle label="Bind session to browser" checked={c.bindAgent} onChange={(v) => set('bindAgent', v)} /> : null}
              </div>
            </>
          ) : null}
        </Section>
      ) : null}
      {web ? (
        <>
          <Section title="Threat and data protection">
            <div className="grid gap-3 sm:grid-cols-2">
              <DeskField label="Web application firewall" hint="Checks request URLs for common attack patterns.">
                <select className={deskInput} value={c.waf} onChange={(e) => set('waf', e.target.value as AppConfig['waf'])}>
                  <option value="off">Off</option>
                  <option value="log">Log only</option>
                  <option value="block">Block</option>
                </select>
              </DeskField>
              <DeskField label="Data loss prevention" hint="Scans text responses leaving the application.">
                <select className={deskInput} value={c.dlp} onChange={(e) => set('dlp', e.target.value as AppConfig['dlp'])}>
                  <option value="off">Off</option>
                  <option value="log">Log only</option>
                  <option value="redact">Redact</option>
                  <option value="block">Withhold response</option>
                </select>
              </DeskField>
            </div>
            {c.dlp !== 'off' ? <Multi ordered={false} label="Sensitive data" options={opts(DLP_KINDS, DLP_LABEL)} value={c.dlpKinds} onChange={(v) => set('dlpKinds', v)} empty="" /> : null}
            <div className="flex flex-wrap gap-4">
              <Toggle label="Add browser security headers" checked={c.securityHeaders} onChange={(v) => set('securityHeaders', v)} />
              <Toggle label="Log page views and changes" checked={c.accessLog} onChange={(v) => set('accessLog', v)} />
            </div>
          </Section>
          <Section title="Routing and headers">
            <div className="grid gap-3 sm:grid-cols-2">
              <Text label="Public paths" hint="Reachable without signing in." value={t.publicPaths} onChange={(publicPaths) => setT({ ...t, publicPaths })} placeholder="/health, /webhooks" />
              <Text label="Allowed CORS origins" value={t.corsOrigins} onChange={(corsOrigins) => setT({ ...t, corsOrigins })} placeholder="https://app.example.com" />
              <Text label="Origin host header" value={c.hostHeader} onChange={(v) => set('hostHeader', v)} placeholder="internal.example.com" />
              <Num label="Max request body (MB)" hint="0 means unlimited." max={10240} value={c.maxBodyMb} onChange={(v) => set('maxBodyMb', v)} />
              <Num label="Origin timeout (seconds)" hint="0 means no limit." max={3600} value={c.timeoutSeconds} onChange={(v) => set('timeoutSeconds', v)} />
            </div>
            <Text area label="Headers sent to origin" hint="One Name: value per line." value={t.requestHeaders} onChange={(requestHeaders) => setT({ ...t, requestHeaders })} />
          </Section>
          <Section title="Maintenance">
            <Toggle label="Show a maintenance page" checked={c.maintenance} onChange={(v) => set('maintenance', v)} />
            <Text label="Maintenance message" value={c.maintenanceMessage} onChange={(v) => set('maintenanceMessage', v)} />
          </Section>
        </>
      ) : null}
    </Shell>
  );
}

function toLocalInput(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function PolicyEditor({ policy, desk, save, busy, error, onClose }: EditorProps & { policy: Policy | null }) {
  const r = policy?.rules || parseRules({ timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' });
  const [name, setName] = useState(policy?.name || '');
  const [decision, setDecision] = useState<Decision>(policy?.decision || 'allow');
  const [f, setF] = useState(r);
  const textKeys = ['emails', 'domains', 'ips', 'excludeEmails', 'excludeDomains', 'excludeIps', 'idpGroups', 'requireIdpGroups', 'countries', 'excludeCountries'] as const;
  const [t, setT] = useState(() => Object.fromEntries(textKeys.map((k) => [k, r[k].join(', ')])) as Record<(typeof textKeys)[number], string>);
  const [useHours, setUseHours] = useState(Boolean(r.hours));
  const [hours, setHours] = useState(r.hours || { start: 9, end: 18 });
  const [expires, setExpires] = useState(toLocalInput(r.expiresAt));
  const set = <K extends keyof typeof r>(k: K, v: (typeof r)[K]) => setF((prev) => ({ ...prev, [k]: v }));
  const field = (k: (typeof textKeys)[number], label: string, placeholder?: string, hint?: string) => (
    <Text label={label} hint={hint} placeholder={placeholder} value={t[k]} onChange={(v) => setT({ ...t, [k]: v })} />
  );
  const people = decision === 'allow' || decision === 'deny';
  const allow = decision === 'allow';
  const peopleLists = desk.lists.filter((l) => l.kind !== 'ip');
  const ipLists = desk.lists.filter((l) => l.kind === 'ip');
  const submit = () => {
    const parsed = Object.fromEntries(textKeys.map((k) => [k, list(t[k])])) as Record<(typeof textKeys)[number], string[]>;
    const base = {
      ips: parsed.ips,
      ipLists: f.ipLists,
      excludeIps: parsed.excludeIps,
      excludeLists: f.excludeLists,
      countries: parsed.countries,
      excludeCountries: parsed.excludeCountries,
      hours: useHours ? hours : null,
      days: f.days,
      timezone: f.timezone,
      expiresAt: expires ? new Date(expires).toISOString() : null,
    };
    const who = people ? {
      emails: parsed.emails, domains: parsed.domains, groups: f.groups, includeLists: f.includeLists, idpGroups: parsed.idpGroups,
      excludeEmails: parsed.excludeEmails, excludeDomains: parsed.excludeDomains, excludeGroups: f.excludeGroups, everyone: f.everyone,
    } : {};
    const strict = allow ? {
      requireMfa: f.requireMfa, requireGroups: f.requireGroups, requireIdpGroups: parsed.requireIdpGroups, methods: f.methods,
      requireDevice: f.requireDevice, os: f.os, approval: f.approval, approvalMinutes: f.approvalMinutes, justification: f.justification, sessionMinutes: f.sessionMinutes,
    } : {};
    return save('save_policy', { id: policy?.id, name, decision, rules: { ...base, ...who, ...strict, serviceTokens: decision === 'service' ? f.serviceTokens : [] } });
  };
  return (
    <Shell title={policy ? `Edit ${policy.name}` : 'Add policy'} onClose={onClose} busy={busy} error={error} onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Text label="Name" required value={name} onChange={setName} placeholder="Engineering team" />
        <DeskField label="Decision">
          <select className={deskInput} value={decision} onChange={(e) => setDecision(e.target.value as Decision)}>
            {(Object.keys(DECISION_LABEL) as Decision[]).map((d) => <option key={d} value={d}>{DECISION_LABEL[d]}</option>)}
          </select>
        </DeskField>
      </div>
      {people ? (
        <Section title="Include: any of these" open>
          <div className="grid gap-3 sm:grid-cols-2">
            {field('emails', 'Emails', 'ana@example.com')}
            {field('domains', 'Email domains', 'example.com')}
          </div>
          <Multi ordered={false} label="Groups" options={desk.groups} value={f.groups} onChange={(v) => set('groups', v)} empty="No groups yet." />
          {peopleLists.length ? <Multi ordered={false} label="Lists" options={peopleLists} value={f.includeLists} onChange={(v) => set('includeLists', v)} empty="" /> : null}
          {field('idpGroups', 'Identity provider groups', 'engineering', 'Group names or IDs sent by your single sign-on provider.')}
          <Toggle label="Everyone who verifies an email address" checked={f.everyone} onChange={(v) => set('everyone', v)} />
        </Section>
      ) : null}
      {decision === 'service' ? (
        <Multi ordered={false} label="Service tokens" options={desk.tokens.filter((x) => !x.revoked)} value={f.serviceTokens} onChange={(v) => set('serviceTokens', v)} empty="Create a service token first." />
      ) : null}
      <Section title="Network and location" open={decision === 'bypass' || decision === 'deny'}>
        {field('ips', decision === 'bypass' ? 'IP addresses or ranges' : 'Only from these IP addresses or ranges', '203.0.113.0/24', 'IPv4 and IPv6 addresses or CIDR ranges.')}
        {ipLists.length ? <Multi ordered={false} label="IP lists" options={ipLists} value={f.ipLists} onChange={(v) => set('ipLists', v)} empty="" /> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          {field('countries', 'Only these countries', 'IN, AE', 'Two-letter codes. Unknown locations do not match.')}
          {field('excludeCountries', 'Except these countries', 'KP')}
        </div>
      </Section>
      {allow ? (
        <Section title="Require: all of these">
          <div className="flex flex-wrap gap-4">
            <Toggle label="Multi-factor authentication" checked={f.requireMfa} onChange={(v) => set('requireMfa', v)} />
            <Toggle label="Approved device" checked={f.requireDevice} onChange={(v) => set('requireDevice', v)} />
          </div>
          <Multi ordered={false} label="Sign-in methods" options={opts(['otp', 'portal', 'sso'], { otp: 'Email code', portal: 'VaultHost account', sso: 'Single sign-on' })} value={f.methods} onChange={(v) => set('methods', v as LoginMethod[])} empty="" />
          <Multi ordered={false} label="Must also belong to groups" options={desk.groups} value={f.requireGroups} onChange={(v) => set('requireGroups', v)} empty="No groups yet." />
          {field('requireIdpGroups', 'Must also have identity provider groups', 'on-call')}
          <Multi ordered={false} label="Operating systems (as reported by the browser)" options={opts(OS_NAMES, { windows: 'Windows', macos: 'macOS', linux: 'Linux', ios: 'iOS', android: 'Android', chromeos: 'ChromeOS' })} value={f.os} onChange={(v) => set('os', v)} empty="" />
        </Section>
      ) : null}
      <Section title="Exclude">
        {people ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {field('excludeEmails', 'Emails')}
              {field('excludeDomains', 'Email domains')}
            </div>
            <Multi ordered={false} label="Groups" options={desk.groups} value={f.excludeGroups} onChange={(v) => set('excludeGroups', v)} empty="No groups yet." />
          </>
        ) : null}
        {field('excludeIps', 'IP addresses or ranges')}
        {desk.lists.length ? <Multi ordered={false} label="Lists" options={desk.lists} value={f.excludeLists} onChange={(v) => set('excludeLists', v)} empty="" /> : null}
      </Section>
      <Section title="Schedule and expiry">
        <Multi ordered={false} label="Days" options={DAYS.map((d, i) => ({ id: String(i), name: d }))} value={f.days.map(String)} onChange={(v) => set('days', v.map(Number))} empty="" />
        <Toggle label="Limit to certain hours" checked={useHours} onChange={setUseHours} />
        <div className="grid gap-3 sm:grid-cols-3">
          {useHours ? <Num label="From hour" max={23} value={hours.start} onChange={(start) => setHours({ ...hours, start })} /> : null}
          {useHours ? <Num label="Until hour" min={1} max={24} value={hours.end} onChange={(end) => setHours({ ...hours, end })} /> : null}
          <Text label="Time zone" value={f.timezone} onChange={(v) => set('timezone', v)} placeholder="Asia/Kolkata" />
        </div>
        <DeskField label="Policy expires" hint="Leave empty to keep it active.">
          <input className={deskInput} type="datetime-local" value={expires} onChange={(e) => setExpires(e.target.value)} />
        </DeskField>
      </Section>
      {allow ? (
        <Section title="Approval and session">
          <div className="flex flex-wrap gap-4">
            <Toggle label="Require approval before access" checked={f.approval} onChange={(v) => set('approval', v)} />
            <Toggle label="Ask for a reason at sign-in" checked={f.justification} onChange={(v) => set('justification', v)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {f.approval ? <Num label="Approved access lasts (minutes)" min={5} max={43200} value={f.approvalMinutes} onChange={(v) => set('approvalMinutes', v)} /> : null}
            <Num label="Session length for this policy (minutes)" hint="0 uses the application's setting." max={43200} value={f.sessionMinutes} onChange={(v) => set('sessionMinutes', v)} />
          </div>
        </Section>
      ) : null}
    </Shell>
  );
}

export function GroupEditor({ group, save, busy, error, onClose }: EditorProps & { group: Group | null }) {
  const [f, setF] = useState({ name: group?.name || '', emails: group?.emails.join('\n') || '', domains: group?.domains.join(', ') || '' });
  return (
    <Shell title={group ? `Edit ${group.name}` : 'Add group'} onClose={onClose} busy={busy} error={error} onSubmit={() => save('save_group', { id: group?.id, name: f.name, emails: list(f.emails), domains: list(f.domains) })}>
      <DeskField label="Name"><input className={deskInput} required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></DeskField>
      <DeskField label="Members" hint="One email per line or separated by commas."><textarea className={deskInput} rows={5} value={f.emails} onChange={(e) => setF({ ...f, emails: e.target.value })} /></DeskField>
      <DeskField label="Email domains"><input className={deskInput} value={f.domains} onChange={(e) => setF({ ...f, domains: e.target.value })} /></DeskField>
    </Shell>
  );
}

export function ListEditor({ item, save, busy, error, onClose }: EditorProps & { item: ZtList | null }) {
  const [f, setF] = useState({ name: item?.name || '', kind: item?.kind || ('ip' as ZtList['kind']), items: item?.items.join('\n') || '' });
  return (
    <Shell title={item ? `Edit ${item.name}` : 'Add list'} onClose={onClose} busy={busy} error={error} onSubmit={() => save('save_list', { id: item?.id, name: f.name, kind: f.kind, items: list(f.items, 1001) })}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Text label="Name" required value={f.name} onChange={(name) => setF({ ...f, name })} placeholder="Office networks" />
        <DeskField label="Type">
          <select className={deskInput} disabled={Boolean(item)} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as ZtList['kind'] })}>
            <option value="ip">IP addresses</option>
            <option value="email">Emails</option>
            <option value="domain">Email domains</option>
          </select>
        </DeskField>
      </div>
      <DeskField label="Entries" hint="Up to 1,000 entries, one per line or separated by commas.">
        <textarea className={`${deskInput} font-mono`} rows={8} required value={f.items} onChange={(e) => setF({ ...f, items: e.target.value })} />
      </DeskField>
      <input type="file" accept=".csv,.txt" aria-label="Load entries from a file" className="text-xs text-text-secondary-v4" onChange={async (e) => {
        const file = e.target.files?.[0];
        if (file) setF({ ...f, items: (await file.text()).slice(0, 200_000) });
      }} />
    </Shell>
  );
}

export function IdpEditor({ idp, save, busy, error, onClose, callback }: EditorProps & { idp: ZtIdp | null; callback: string }) {
  const [f, setF] = useState({
    name: idp?.name || 'Google Workspace',
    provider: idp?.provider || 'google',
    issuer: idp?.issuer || IDP_PROVIDERS[0].issuer,
    clientId: idp?.clientId || '',
    clientSecret: '',
    groupsClaim: idp?.groupsClaim || 'groups',
    trustEmail: idp?.trustEmail || false,
    enabled: idp?.enabled ?? true,
  });
  const preset = IDP_PROVIDERS.find((p) => p.id === f.provider) || IDP_PROVIDERS[IDP_PROVIDERS.length - 1];
  return (
    <Shell title={idp ? `Edit ${idp.name}` : 'Add identity provider'} onClose={onClose} busy={busy} error={error} onSubmit={() => save('save_idp', { ...f, id: idp?.id })}>
      <div className="grid gap-3 sm:grid-cols-2">
        <DeskField label="Provider" hint={preset.hint}>
          <select className={deskInput} value={f.provider} onChange={(e) => {
            const next = IDP_PROVIDERS.find((p) => p.id === e.target.value)!;
            setF({ ...f, provider: next.id, issuer: next.issuer, name: idp ? f.name : next.label });
          }}>
            {IDP_PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </DeskField>
        <Text label="Button label" required value={f.name} onChange={(name) => setF({ ...f, name })} />
      </div>
      <DeskCode label="Redirect URI to register with the provider" value={callback} />
      {f.provider !== 'github' ? <Text label="Issuer URL" required value={f.issuer} onChange={(issuer) => setF({ ...f, issuer })} placeholder="https://sso.example.com" /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Text label="Client ID" required value={f.clientId} onChange={(clientId) => setF({ ...f, clientId })} />
        <DeskField label="Client secret" hint={idp ? 'Leave empty to keep the current secret.' : 'Stored encrypted.'}>
          <input className={deskInput} type="password" autoComplete="new-password" required={!idp} value={f.clientSecret} onChange={(e) => setF({ ...f, clientSecret: e.target.value })} />
        </DeskField>
        {f.provider !== 'github' ? <Text label="Groups claim" value={f.groupsClaim} onChange={(groupsClaim) => setF({ ...f, groupsClaim })} /> : null}
      </div>
      {f.provider !== 'github' ? <Toggle label="Trust email addresses this provider does not mark as verified" checked={f.trustEmail} onChange={(trustEmail) => setF({ ...f, trustEmail })} /> : null}
      <Toggle label="Enabled" checked={f.enabled} onChange={(enabled) => setF({ ...f, enabled })} />
    </Shell>
  );
}

export function UsersEditor({ desk, save, busy, error, onClose }: EditorProps) {
  const [emails, setEmails] = useState('');
  const [groupId, setGroupId] = useState('');
  return (
    <Shell title="Add people" onClose={onClose} busy={busy} error={error} onSubmit={() => save('add_users', { emails: list(emails), groupId: groupId || undefined })}>
      <DeskField label="Email addresses" hint="One per line or separated by commas."><textarea className={deskInput} rows={5} required value={emails} onChange={(e) => setEmails(e.target.value)} /></DeskField>
      <DeskField label="Add to group" hint="Access comes from groups and policies.">
        <select className={deskInput} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
          <option value="">No group</option>
          {desk.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </DeskField>
    </Shell>
  );
}

export function RuleEditor({ rule, desk, save, busy, error, onClose }: EditorProps & { rule: GatewayRule | null }) {
  const [f, setF] = useState({
    name: rule?.name || '',
    appId: rule?.appId || '',
    priority: rule?.priority ?? 100,
    ruleAction: rule?.action || ('block' as GatewayRule['action']),
    limitPerMinute: rule?.limitPerMinute ?? 60,
    enabled: rule?.enabled ?? true,
    ips: rule?.match.ips.join(', ') || '',
    paths: rule?.match.paths.join(', ') || '',
    methods: rule?.match.methods.join(', ') || '',
    userAgents: rule?.match.userAgents.join(', ') || '',
    countries: rule?.match.countries.join(', ') || '',
    ipLists: rule?.match.ipLists || [],
  });
  const ipLists = desk.lists.filter((l) => l.kind === 'ip');
  return (
    <Shell title={rule ? `Edit ${rule.name}` : 'Add traffic rule'} onClose={onClose} busy={busy} error={error}
      onSubmit={() => save('save_rule', { ...f, id: rule?.id, appId: f.appId || null, match: { ips: list(f.ips), paths: list(f.paths), methods: list(f.methods), userAgents: list(f.userAgents), countries: list(f.countries), ipLists: f.ipLists } })}>
      <div className="grid gap-3 sm:grid-cols-2">
        <DeskField label="Name"><input className={deskInput} required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></DeskField>
        <DeskField label="Applies to">
          <select className={deskInput} value={f.appId} onChange={(e) => setF({ ...f, appId: e.target.value })}>
            <option value="">All applications</option>
            {desk.apps.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </DeskField>
        <DeskField label="IP ranges"><input className={deskInput} value={f.ips} onChange={(e) => setF({ ...f, ips: e.target.value })} /></DeskField>
        <DeskField label="Path prefixes"><input className={deskInput} value={f.paths} onChange={(e) => setF({ ...f, paths: e.target.value })} placeholder="/admin, /wp-login.php" /></DeskField>
        <DeskField label="Methods"><input className={deskInput} value={f.methods} onChange={(e) => setF({ ...f, methods: e.target.value })} placeholder="POST, DELETE" /></DeskField>
        <DeskField label="User agent contains"><input className={deskInput} value={f.userAgents} onChange={(e) => setF({ ...f, userAgents: e.target.value })} placeholder="scanner" /></DeskField>
        <DeskField label="Countries" hint="Needs the gateway to run with --country-header."><input className={deskInput} value={f.countries} onChange={(e) => setF({ ...f, countries: e.target.value })} placeholder="IN, US" /></DeskField>
        <DeskField label="Action">
          <select className={deskInput} value={f.ruleAction} onChange={(e) => setF({ ...f, ruleAction: e.target.value as GatewayRule['action'] })}>
            <option value="block">Block</option>
            <option value="rate_limit">Rate limit per IP</option>
            <option value="log">Log only</option>
            <option value="allow">Skip remaining rules and firewall</option>
          </select>
        </DeskField>
        {f.ruleAction === 'rate_limit' ? (
          <DeskField label="Requests per minute"><input className={deskInput} type="number" min={1} value={f.limitPerMinute} onChange={(e) => setF({ ...f, limitPerMinute: Number(e.target.value) })} /></DeskField>
        ) : null}
        <DeskField label="Priority" hint="Lower numbers run first."><input className={deskInput} type="number" min={1} value={f.priority} onChange={(e) => setF({ ...f, priority: Number(e.target.value) })} /></DeskField>
      </div>
      {ipLists.length ? <Multi ordered={false} label="IP lists" options={ipLists} value={f.ipLists} onChange={(v) => setF({ ...f, ipLists: v })} empty="" /> : null}
      <Toggle label="Enabled" checked={f.enabled} onChange={(enabled) => setF({ ...f, enabled })} />
    </Shell>
  );
}

export function TokenEditor({ save, busy, error, onClose }: EditorProps) {
  const [f, setF] = useState({ name: '', days: 365, allowedIps: '' });
  return (
    <Shell title="Create service token" onClose={onClose} busy={busy} error={error} onSubmit={() => save('create_token', { ...f, allowedIps: list(f.allowedIps) })}>
      <DeskField label="Name"><input className={deskInput} required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="CI pipeline" /></DeskField>
      <DeskField label="Expires after">
        <select className={deskInput} value={f.days} onChange={(e) => setF({ ...f, days: Number(e.target.value) })}>
          <option value={7}>7 days</option>
          <option value={30}>30 days</option>
          <option value={90}>90 days</option>
          <option value={365}>1 year</option>
          <option value={0}>Never</option>
        </select>
      </DeskField>
      <Text label="Only from these IP addresses (optional)" value={f.allowedIps} onChange={(allowedIps) => setF({ ...f, allowedIps })} placeholder="203.0.113.10" />
    </Shell>
  );
}
