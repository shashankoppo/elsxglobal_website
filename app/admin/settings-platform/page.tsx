'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';

type Status = {
  email?: { smtpHostSet?: boolean; smtpHost?: string | null; smtpPort?: string; sender?: string | null; passwordSet?: boolean };
  rest?: { status?: string; latencyMs?: number; internalUrlUsesGateway?: boolean };
  console?: { configured?: boolean; publicUrl?: string };
  completeInCoolify?: string[];
};

export default function PlatformSettingsPage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [msg, setMsg] = useState('');

  async function load() {
    const res = await adminFetch('get-platform-connectivity');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Could not read platform status');
      return;
    }
    setStatus(json);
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
