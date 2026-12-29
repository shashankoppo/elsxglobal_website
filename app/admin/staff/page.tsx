'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { adminFetch } from '../components/admin-fetch';
import { useAdmin } from '../layout-client';
import { STAFF_ROLE_LABELS, STAFF_ROLE_SUMMARIES, staffRoleLabel } from '@/lib/admin/access';
import { normalizeAdminUsersRole, type AdminRole } from '@/lib/billing/adminPrivilege';
import { AdminUserPicker } from '../components/AdminUserPicker';

type AdminRow = {
  id: string;
  user_id: string;
  email: string;
  role: string;
  is_active: boolean;
  created_at: string;
};

const ROLES = ['admin', 'billing_admin', 'support_admin', 'ops_admin', 'readonly_admin'] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assignLabel(role: string): string {
  if (role === 'admin') return STAFF_ROLE_LABELS.master;
  const canonical = normalizeAdminUsersRole(role);
  return canonical === 'none' ? role : staffRoleLabel(canonical);
}

export default function AdminStaffPage() {
  const context = useAdmin();
  const [rows, setRows] = useState<AdminRow[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [query, setQuery] = useState('');
  const [form, setForm] = useState({ email: '', userId: '', role: 'support_admin' });
  const canAssign = context?.admin?.role === 'master';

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

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter(
      (row) =>
        row.email.toLowerCase().includes(needle) ||
        row.role.toLowerCase().includes(needle) ||
        row.user_id.toLowerCase().includes(needle)
    );
  }, [rows, query]);

  async function assign(e: React.FormEvent) {
    e.preventDefault();
    const email = form.email.trim();
    const userId = form.userId.trim();
    if (!email && !userId) {
      setMsg('Enter the account email. UUID is optional.');
      return;
    }
    if (userId && !UUID_RE.test(userId) && !email) {
      setMsg('That UUID is incomplete. Paste the full id from Users, or use the email.');
      return;
    }
    setBusy('assign');
    setMsg('');
    const res = await adminFetch('set-admin-role', {
      email: email || undefined,
      userId: UUID_RE.test(userId) ? userId : undefined,
      role: form.role,
    });
    const json = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Assign failed (master admin required)');
      return;
    }
    setMsg(`Assigned ${form.role} to ${email || userId}`);
    setForm({ email: '', userId: '', role: form.role });
    await load();
  }

  async function revoke(userId: string) {
    if (!window.confirm('Revoke this staff role? Privilege is removed from app_metadata.')) return;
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

  const deskStaff = useAutoDesk(filtered, 'staff', { source: rows });
  if (!context) return null;

  return (
    <div className="space-y-6">
      <div className="console-header">
        <div>
          <h1>Staff roster</h1>
          <p className="text-[13px] text-muted-foreground mt-1">
            Assign or revoke staff roles on existing accounts. Privilege is written to app_metadata. Open the access matrix for every desk each role can use.
          </p>
        </div>
        <Link href="/admin/access/" className="text-[12px] underline text-muted-foreground">
          Access matrix
        </Link>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {(['master', 'billing_admin', 'support_admin', 'ops_admin', 'readonly_admin'] as AdminRole[]).map((role) => (
          <div key={role} className="rounded-lg border border-border p-3">
            <div className="text-sm font-medium">{staffRoleLabel(role)}</div>
            <p className="text-[12px] text-muted-foreground mt-1">{STAFF_ROLE_SUMMARIES[role as Exclude<AdminRole, 'none'>]}</p>
          </div>
        ))}
      </div>

      {canAssign ? (
        <form onSubmit={assign} className="rounded-lg border border-border p-4 grid sm:grid-cols-2 gap-2">
          <div className="sm:col-span-2">
            <AdminUserPicker
              value={form.userId}
              onChange={(id, email) => setForm({ ...form, userId: id, email: email || form.email })}
              placeholder="Staff email or UUID"
            />
          </div>
          <input
            className="rounded-md border px-3 py-2 text-sm bg-background"
            placeholder="Account email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <select
            className="rounded-md border px-3 py-2 text-sm bg-background"
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value })}
          >
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {assignLabel(role)}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={Boolean(busy)}
            className="rounded-md bg-signal text-black px-3 py-2 text-sm font-semibold disabled:opacity-50"
          >
            {busy === 'assign' ? 'Assigning…' : 'Assign role'}
          </button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">Your role can read the roster. Assign and revoke require master.</p>
      )}

      {msg ? <p className="text-sm text-muted-foreground">{msg}</p> : null}

      <input
        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
        placeholder="Filter staff by email, role, or user id"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      <div className="rounded-lg border border-border overflow-x-auto">
        <AutoToolbar desk={deskStaff} noSearch />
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
            {deskStaff.visible.map((row) => (
              <tr key={row.id} className="border-t border-border">
                <td className="px-3 py-2">{row.email}</td>
                <td className="px-3 py-2">
                  <div>{assignLabel(row.role)}</div>
                  <div className="font-mono text-[10px] text-muted-foreground">{row.role}</div>
                </td>
                <td className="px-3 py-2">{row.is_active ? 'yes' : 'no'}</td>
                <td className="px-3 py-2 font-mono" title={row.user_id}>
                  {row.user_id || '—'}
                </td>
                <td className="px-3 py-2">
                  {canAssign ? (
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() => void revoke(row.user_id)}
                      className="text-red-500 underline disabled:opacity-50"
                    >
                      Revoke
                    </button>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            ))}
            {busy === 'load' ? (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-muted-foreground">Loading staff roster…</td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-muted-foreground">
                  {msg && /fail/i.test(msg) ? msg : 'No staff rows match. Assign a role to an existing account above.'}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
        <DeskPager desk={deskStaff} />
      </div>
    </div>
  );
}
