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
    mail_provider?: string;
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
    mail_provider: 'auto',
  });
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'err'>('ok');
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const res = await adminFetch('get-platform-connectivity');
    const json = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      setMsgTone('err');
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
        mail_provider: controls.mail_provider || 'auto',
      });
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    const port = Number(form.smtp_port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      setMsgTone('err');
      setMsg('SMTP port must be a number between 1 and 65535');
      return;
    }
    if (form.smtp_from && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.smtp_from.trim())) {
      setMsgTone('err');
      setMsg('From email must be a valid address');
      return;
    }
    if (form.guacamole_public_url && !/^https?:\/\//i.test(form.guacamole_public_url.trim())) {
      setMsgTone('err');
      setMsg('Console URL must start with http(s)');
      return;
    }
    const res = await adminFetch('save-platform-controls', form);
    const json = await res.json().catch(() => ({}));
    setMsgTone(res.ok ? 'ok' : 'err');
    setMsg(res.ok ? 'Saved. App mail and console links use these values. Signup mail still uses SMTP on the auth service.' : (json as { error?: string }).error || 'Save failed');
    if (res.ok) load();
  }

  useEffect(() => { load(); }, []);

  async function reloadSchema() {
    if (!window.confirm('Reload the PostgREST schema cache now?')) return;
    setMsg('');
    const res = await adminFetch('repair-postgrest');
    const json = await res.json().catch(() => ({}));
    const ok = res.ok && (json as { ok?: boolean }).ok !== false;
    setMsgTone(ok ? 'ok' : 'err');
    setMsg(ok ? 'PostgREST schema reload requested.' : ((json as { error?: string }).error || 'Schema reload did not complete.'));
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
      {msg && <p className={`text-sm ${msgTone === 'err' ? 'text-red-400' : 'text-emerald-400'}`}>{msg}</p>}
      {loading && !status && <p className="text-sm text-muted-foreground">Loading…</p>}
      {!loading && !status && (
        <button type="button" className="underline text-sm" onClick={() => void load()}>Retry</button>
      )}
      {status && (
        <>
          <form onSubmit={save} className="rounded border border-border p-4 space-y-3 text-sm">
            <h2 className="font-semibold">Editable controls</h2>
            <p className="text-muted-foreground">Blank password keeps the saved one. Console path stays /guacamole on lab.elsxglobal.com.</p>
            <label className="block">
              Mail provider
              <select className="mt-1 w-full rounded border border-border bg-background px-3 py-2" value={(form.mail_provider || 'auto').toLowerCase()} onChange={(e) => setForm({ ...form, mail_provider: e.target.value })}>
                <option value="auto">auto — SMTP, then Postal, then Resend</option>
                <option value="smtp">smtp — SMTP only</option>
                <option value="postal">postal — Postal only</option>
                <option value="resend">resend — Resend only</option>
              </select>
            </label>
            <p className="text-muted-foreground">MAIL_PROVIDER=smtp, postal, resend, or auto. Auto is the only mode that falls back between configured transports.</p>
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
