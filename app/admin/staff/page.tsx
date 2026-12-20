'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { useAdmin } from '../layout-client';

type AdminRow = {
  id: string;
  user_id: string;
  email: string;
  role: string;
  is_active: boolean;
  created_at: string;
};

const ROLES = ['admin', 'billing_admin', 'support_admin', 'ops_admin', 'readonly_admin'] as const;

export default function AdminStaffPage() {
  const context = useAdmin();
  const [rows, setRows] = useState<AdminRow[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [form, setForm] = useState({ email: '', userId: '', role: 'support_admin' });

  const load = useCallback(async () => {
    setBusy('load');
    const res = await adminFetch('list-admins', {});
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Failed to load staff');
      return;
    }
    setRows(((json as { data?: AdminRow[] }).data || []) as AdminRow[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function assign(e: React.FormEvent) {
    e.preventDefault();
    setBusy('assign');
    setMsg('');
    const res = await adminFetch('set-admin-role', {
      email: form.email || undefined,
      userId: form.userId || undefined,
      role: form.role,
    });
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Assign failed (master admin required)');
      return;
    }
    setMsg(`Assigned ${form.role}`);
    setForm({ email: '', userId: '', role: form.role });
    await load();
  }

  async function revoke(userId: string) {
    setBusy(`rev:${userId}`);
    setMsg('');
    const res = await adminFetch('revoke-admin', { userId });
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Revoke failed');
      return;
    }
    setMsg('Admin role revoked');
    await load();
  }

  if (!context) return null;

  return (
    <div className="p-6 max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Staff roster</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Assign / revoke staff roles via GoTrue <code>app_metadata</code> (D-05). Master admin only for mutations.
          Roles: admin, billing_admin, support_admin, ops_admin, readonly_admin.
        </p>
      </div>

      <form onSubmit={assign} className="rounded-xl border border-border p-4 grid sm:grid-cols-2 gap-2">
        <input
          className="rounded border px-3 py-2 text-sm bg-background"
          placeholder="Email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />
        <input
          className="rounded border px-3 py-2 text-sm bg-background font-mono"
          placeholder="User UUID (optional if email resolves)"
          value={form.userId}
          onChange={(e) => setForm({ ...form, userId: e.target.value })}
        />
        <select
          className="rounded border px-3 py-2 text-sm bg-background"
          value={form.role}
          onChange={(e) => setForm({ ...form, role: e.target.value })}
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={Boolean(busy)}
          className="rounded bg-signal text-black px-3 py-2 text-sm font-semibold disabled:opacity-50"
        >
          {busy === 'assign' ? '…' : 'Assign role'}
        </button>
      </form>

      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}

      <div className="rounded-xl border border-border overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-muted/30 text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2">Active</th>
              <th className="px-3 py-2">User</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="px-3 py-2">{r.email}</td>
                <td className="px-3 py-2 font-mono">{r.role}</td>
                <td className="px-3 py-2">{r.is_active ? 'yes' : 'no'}</td>
                <td className="px-3 py-2 font-mono">{r.user_id?.slice(0, 8)}…</td>
                <td className="px-3 py-2">
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => void revoke(r.user_id)}
                    className="text-red-500 underline disabled:opacity-50"
                  >
                    Revoke
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-muted-foreground">
                  No staff rows yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
