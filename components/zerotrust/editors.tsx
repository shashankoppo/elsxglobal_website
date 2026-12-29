'use client';

import { useState } from 'react';
import { ConsoleBtn } from '@/components/console/ConsoleKit';
import { DeskField, DeskModal, deskInput } from '@/components/console/DeskKit';
import { list, type Decision, type GatewayRule, type Group, type Policy } from '@/lib/zerotrust/policy';
import type { ZtApp, ZtDesk } from '@/lib/zerotrust/store';

type Save = (action: string, payload: Record<string, unknown>) => Promise<boolean>;

export const DECISION_LABEL: Record<Decision, string> = {
  allow: 'Allow',
  deny: 'Deny',
  bypass: 'Bypass',
  service: 'Service auth',
};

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

function Multi({ label, options, value, onChange, empty }: { label: string; options: Array<{ id: string; name: string }>; value: string[]; onChange: (v: string[]) => void; empty: string }) {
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
                {on ? `${value.indexOf(o.id) + 1}. ` : ''}{o.name}
              </button>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-text-primary-v4">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  );
}

type EditorProps = { desk: ZtDesk; save: Save; busy: boolean; error: string; onClose: () => void };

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
  const web = f.kind === 'web' || f.kind === 'api';
  return (
    <Shell title={app ? `Edit ${app.name}` : 'Add application'} onClose={onClose} busy={busy} error={error} onSubmit={() => save('save_app', { ...f, id: app?.id })}>
      <div className="grid gap-3 sm:grid-cols-2">
        <DeskField label="Name"><input className={deskInput} required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Internal dashboard" /></DeskField>
        <DeskField label="Type">
          <select className={deskInput} value={f.kind} onChange={(e) => {
            const kind = e.target.value as ZtApp['kind'];
            const originUrl = kind === 'ssh' ? 'tcp://127.0.0.1:22' : kind === 'tcp' ? 'tcp://127.0.0.1:5432' : f.originUrl.startsWith('tcp') ? 'http://127.0.0.1:3000' : f.originUrl;
            setF({ ...f, kind, originUrl });
          }}>
            <option value="web">Web application</option>
            <option value="api">API</option>
            <option value="ssh">SSH</option>
            <option value="tcp">TCP service</option>
          </select>
        </DeskField>
        {web ? (
          <DeskField label="Public URL" hint="The address people open in a browser.">
            <input className={deskInput} required value={f.publicUrl} onChange={(e) => setF({ ...f, publicUrl: e.target.value })} placeholder="https://app.example.com" />
          </DeskField>
        ) : null}
        <DeskField label="Origin" hint="Where the service listens on your server.">
          <input className={deskInput} required value={f.originUrl} onChange={(e) => setF({ ...f, originUrl: e.target.value })} />
        </DeskField>
        {web ? (
          <DeskField label="Protected path" hint="Use / to protect the whole site.">
            <input className={deskInput} value={f.pathPrefix} onChange={(e) => setF({ ...f, pathPrefix: e.target.value })} />
          </DeskField>
        ) : null}
        <DeskField label="Session length (minutes)">
          <input className={deskInput} type="number" min={5} max={43200} value={f.sessionMinutes} onChange={(e) => setF({ ...f, sessionMinutes: Number(e.target.value) })} />
        </DeskField>
      </div>
      <Multi label="Policies" options={desk.policies.map((p) => ({ id: p.id, name: `${p.name} · ${DECISION_LABEL[p.decision]}` }))} value={f.policyIds} onChange={(policyIds) => setF({ ...f, policyIds })} empty="Create a policy first. Without one, nobody can get in." />
      <div className="flex flex-wrap gap-4">
        <Toggle label="Enabled" checked={f.enabled} onChange={(enabled) => setF({ ...f, enabled })} />
        <Toggle label="Show in launcher" checked={f.launcher} onChange={(launcher) => setF({ ...f, launcher })} />
      </div>
    </Shell>
  );
}

export function PolicyEditor({ policy, desk, save, busy, error, onClose }: EditorProps & { policy: Policy | null }) {
  const r = policy?.rules;
  const [f, setF] = useState({
    name: policy?.name || '',
    decision: policy?.decision || ('allow' as Decision),
    emails: r?.emails.join(', ') || '',
    domains: r?.domains.join(', ') || '',
    groups: r?.groups || [],
    ips: r?.ips.join(', ') || '',
    serviceTokens: r?.serviceTokens || [],
    excludeEmails: r?.excludeEmails.join(', ') || '',
    requireMfa: r?.requireMfa || false,
    everyone: r?.everyone || false,
    useHours: Boolean(r?.hours),
    start: r?.hours?.start ?? 3,
    end: r?.hours?.end ?? 14,
  });
  const people = f.decision === 'allow' || f.decision === 'deny';
  const submit = () => save('save_policy', {
    id: policy?.id,
    name: f.name,
    decision: f.decision,
    rules: {
      emails: people ? list(f.emails) : [],
      domains: people ? list(f.domains) : [],
      groups: people ? f.groups : [],
      ips: list(f.ips),
      serviceTokens: f.decision === 'service' ? f.serviceTokens : [],
      excludeEmails: people ? list(f.excludeEmails) : [],
      requireMfa: f.decision === 'allow' && f.requireMfa,
      everyone: people && f.everyone,
      hours: f.useHours ? { start: f.start, end: f.end } : null,
    },
  });
  return (
    <Shell title={policy ? `Edit ${policy.name}` : 'Add policy'} onClose={onClose} busy={busy} error={error} onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <DeskField label="Name"><input className={deskInput} required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Engineering team" /></DeskField>
        <DeskField label="Decision">
          <select className={deskInput} value={f.decision} onChange={(e) => setF({ ...f, decision: e.target.value as Decision })}>
            {(Object.keys(DECISION_LABEL) as Decision[]).map((d) => <option key={d} value={d}>{DECISION_LABEL[d]}</option>)}
          </select>
        </DeskField>
      </div>
      {people ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <DeskField label="Emails"><textarea className={deskInput} rows={2} value={f.emails} onChange={(e) => setF({ ...f, emails: e.target.value })} placeholder="ana@example.com" /></DeskField>
            <DeskField label="Email domains"><textarea className={deskInput} rows={2} value={f.domains} onChange={(e) => setF({ ...f, domains: e.target.value })} placeholder="example.com" /></DeskField>
          </div>
          <Multi label="Groups" options={desk.groups} value={f.groups} onChange={(groups) => setF({ ...f, groups })} empty="No groups yet." />
          <DeskField label="Except these emails"><input className={deskInput} value={f.excludeEmails} onChange={(e) => setF({ ...f, excludeEmails: e.target.value })} /></DeskField>
          <Toggle label="Everyone who verifies an email address" checked={f.everyone} onChange={(everyone) => setF({ ...f, everyone })} />
        </>
      ) : null}
      {f.decision === 'service' ? (
        <Multi label="Service tokens" options={desk.tokens.filter((t) => !t.revoked)} value={f.serviceTokens} onChange={(serviceTokens) => setF({ ...f, serviceTokens })} empty="Create a service token first." />
      ) : null}
      <DeskField label={f.decision === 'bypass' ? 'IP addresses or ranges' : 'Only from these IP addresses or ranges (optional)'} hint="IPv4 ranges such as 203.0.113.0/24, or single IPv6 addresses.">
        <input className={deskInput} value={f.ips} onChange={(e) => setF({ ...f, ips: e.target.value })} />
      </DeskField>
      {f.decision === 'allow' ? <Toggle label="Require account sign-in with two-factor authentication" checked={f.requireMfa} onChange={(requireMfa) => setF({ ...f, requireMfa })} /> : null}
      <Toggle label="Limit to certain hours (UTC)" checked={f.useHours} onChange={(useHours) => setF({ ...f, useHours })} />
      {f.useHours ? (
        <div className="grid grid-cols-2 gap-3">
          <DeskField label="From hour"><input className={deskInput} type="number" min={0} max={23} value={f.start} onChange={(e) => setF({ ...f, start: Number(e.target.value) })} /></DeskField>
          <DeskField label="Until hour"><input className={deskInput} type="number" min={1} max={24} value={f.end} onChange={(e) => setF({ ...f, end: Number(e.target.value) })} /></DeskField>
        </div>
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
  });
  return (
    <Shell title={rule ? `Edit ${rule.name}` : 'Add traffic rule'} onClose={onClose} busy={busy} error={error}
      onSubmit={() => save('save_rule', { ...f, id: rule?.id, appId: f.appId || null, match: { ips: list(f.ips), paths: list(f.paths), methods: list(f.methods), userAgents: list(f.userAgents) } })}>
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
        <DeskField label="User agent contains"><input className={deskInput} value={f.userAgents} onChange={(e) => setF({ ...f, userAgents: e.target.value })} placeholder="sqlmap" /></DeskField>
        <DeskField label="Action">
          <select className={deskInput} value={f.ruleAction} onChange={(e) => setF({ ...f, ruleAction: e.target.value as GatewayRule['action'] })}>
            <option value="block">Block</option>
            <option value="rate_limit">Rate limit per IP</option>
            <option value="allow">Skip remaining rules</option>
          </select>
        </DeskField>
        {f.ruleAction === 'rate_limit' ? (
          <DeskField label="Requests per minute"><input className={deskInput} type="number" min={1} value={f.limitPerMinute} onChange={(e) => setF({ ...f, limitPerMinute: Number(e.target.value) })} /></DeskField>
        ) : null}
        <DeskField label="Priority" hint="Lower numbers run first."><input className={deskInput} type="number" min={1} value={f.priority} onChange={(e) => setF({ ...f, priority: Number(e.target.value) })} /></DeskField>
      </div>
      <Toggle label="Enabled" checked={f.enabled} onChange={(enabled) => setF({ ...f, enabled })} />
    </Shell>
  );
}

export function TokenEditor({ save, busy, error, onClose }: EditorProps) {
  const [f, setF] = useState({ name: '', days: 365 });
  return (
    <Shell title="Create service token" onClose={onClose} busy={busy} error={error} onSubmit={() => save('create_token', f)}>
      <DeskField label="Name"><input className={deskInput} required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="CI pipeline" /></DeskField>
      <DeskField label="Expires after">
        <select className={deskInput} value={f.days} onChange={(e) => setF({ ...f, days: Number(e.target.value) })}>
          <option value={30}>30 days</option>
          <option value={90}>90 days</option>
          <option value={365}>1 year</option>
          <option value={0}>Never</option>
        </select>
      </DeskField>
    </Shell>
  );
}
