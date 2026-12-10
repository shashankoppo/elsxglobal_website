'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';

type Status = {
  email?: { smtpHostSet?: boolean; smtpHost?: string | null; smtpPort?: string; sender?: string | null; passwordSet?: boolean };
  rest?: { status?: string; latencyMs?: number; internalUrlUsesGateway?: boolean };
  console?: { configured?: boolean; publicUrl?: string };
  controls?: {
    smtp_host?: string;
    smtp_port?: number;
    smtp_user?: string;
    smtp_from?: string;
    smtp_sender_name?: string;
    guacamole_public_url?: string;
    smtp_pass_configured?: boolean;
  };
  completeInCoolify?: string[];
};

export default function PlatformSettingsPage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [form, setForm] = useState({
    smtp_host: '',
    smtp_port: '587',
    smtp_user: '',
    smtp_pass: '',
    smtp_from: '',
    smtp_sender_name: 'ELSxGlobal',
    guacamole_public_url: 'https://lab.elsxglobal.com/guacamole',
  });
  const [msg, setMsg] = useState('');

  async function load() {
    const res = await adminFetch('get-platform-connectivity');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Could not read platform status');
      return;
    }
    setStatus(json);
    const controls = (json as Status).controls;
    if (controls) {
      setForm({
        smtp_host: controls.smtp_host || '',
        smtp_port: String(controls.smtp_port || 587),
        smtp_user: controls.smtp_user || '',
        smtp_pass: '',
        smtp_from: controls.smtp_from || '',
        smtp_sender_name: controls.smtp_sender_name || 'ELSxGlobal',
        guacamole_public_url: controls.guacamole_public_url || 'https://lab.elsxglobal.com/guacamole',
      });
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    const res = await adminFetch('save-platform-controls', form);
    const json = await res.json().catch(() => ({}));
    setMsg(res.ok ? 'Saved. App mail and console links use these values. Signup mail still uses SMTP on the auth service.' : (json as { error?: string }).error || 'Save failed');
    if (res.ok) load();
  }

  useEffect(() => { load(); }, []);

  async function reloadSchema() {
    setMsg('');
    const res = await adminFetch('repair-postgrest');
    const json = await res.json().catch(() => ({}));
    setMsg(res.ok && (json as { ok?: boolean }).ok !== false ? 'PostgREST schema reload requested.' : 'Schema reload did not complete.');
    load();
  }

  return (
    <div className="p-6 max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Email, API, and console</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Secrets stay in Coolify. This page shows whether they are present and where to finish them. The browser console is https://lab.elsxglobal.com/guacamole.
        </p>
      </div>
      {msg && <p className="text-sm">{msg}</p>}
      {!status && <p className="text-sm text-muted-foreground">Loading…</p>}
      {status && (
        <>
          <form onSubmit={save} className="rounded border border-border p-4 space-y-3 text-sm">
            <h2 className="font-semibold">Editable controls</h2>
            <p className="text-muted-foreground">Blank password keeps the saved one. Console path stays /guacamole on lab.elsxglobal.com.</p>
            <input className="w-full rounded border border-border bg-background px-3 py-2" placeholder="SMTP host" value={form.smtp_host} onChange={(e) => setForm({ ...form, smtp_host: e.target.value })} />
            <input className="w-full rounded border border-border bg-background px-3 py-2" placeholder="SMTP port" value={form.smtp_port} onChange={(e) => setForm({ ...form, smtp_port: e.target.value })} />
            <input className="w-full rounded border border-border bg-background px-3 py-2" placeholder="SMTP user" value={form.smtp_user} onChange={(e) => setForm({ ...form, smtp_user: e.target.value })} />
            <input className="w-full rounded border border-border bg-background px-3 py-2" placeholder={status.controls?.smtp_pass_configured ? 'Password saved — enter only to replace' : 'SMTP password'} type="password" value={form.smtp_pass} onChange={(e) => setForm({ ...form, smtp_pass: e.target.value })} />
            <input className="w-full rounded border border-border bg-background px-3 py-2" placeholder="From email" value={form.smtp_from} onChange={(e) => setForm({ ...form, smtp_from: e.target.value })} />
            <input className="w-full rounded border border-border bg-background px-3 py-2" placeholder="Sender name" value={form.smtp_sender_name} onChange={(e) => setForm({ ...form, smtp_sender_name: e.target.value })} />
            <input className="w-full rounded border border-border bg-background px-3 py-2" placeholder="Console URL" value={form.guacamole_public_url} onChange={(e) => setForm({ ...form, guacamole_public_url: e.target.value })} />
            <button type="submit" className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black">Save controls</button>
          </form>
          <section className="rounded border border-border p-4 space-y-1 text-sm">
            <h2 className="font-semibold">Email (GoTrue and app SMTP)</h2>
            <p>Host: {status.email?.smtpHostSet ? status.email.smtpHost : 'not set'}</p>
            <p>Port: {status.email?.smtpPort}</p>
            <p>Sender: {status.email?.sender || 'not set'}</p>
            <p>Password: {status.email?.passwordSet ? 'set' : 'missing'}</p>
            <p className="text-muted-foreground">Signup and password-reset mail leave only when host, user, and password are set on both the auth service and the app service, then the stack is redeployed.</p>
          </section>
          <section className="rounded border border-border p-4 space-y-2 text-sm">
            <h2 className="font-semibold">REST (PostgREST)</h2>
            <p>Status: {status.rest?.status}{typeof status.rest?.latencyMs === 'number' && status.rest.latencyMs >= 0 ? ` · ${status.rest.latencyMs} ms` : ''}</p>
            <p>Internal gateway: {status.rest?.internalUrlUsesGateway ? 'yes' : 'no — server URL is still the public site'}</p>
            <button type="button" onClick={reloadSchema} className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black">Reload API schema</button>
          </section>
          <section className="rounded border border-border p-4 space-y-1 text-sm">
            <h2 className="font-semibold">Server console</h2>
            <p>{status.console?.publicUrl}</p>
          </section>
          <section className="rounded border border-border p-4 text-sm">
            <h2 className="font-semibold mb-2">Finish in Coolify environment</h2>
            <ul className="font-mono text-xs space-y-1">
              {(status.completeInCoolify || []).map((item) => <li key={item}>{item}</li>)}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
