'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { AdminUserPicker } from '../components/AdminUserPicker';
import { useAdmin } from '../layout-client';
import { PAM_SCOPED_ACTIONS } from '@/lib/iam/catalog';

type Binding = { id?: string; user_id: string; entity_type: string; entity_id: string; role: string };
type Grant = { id: string; user_id: string; action: string; status: string; expires_at: string | null; reason: string };

function OrgPanel({ onDone, canWrite }: { onDone: (msg: string) => void; canWrite: boolean }) {
  const [orgs, setOrgs] = useState<{ id: string; name: string; slug: string }[]>([]);
  const [name, setName] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [invite, setInvite] = useState({ org_id: '', email: '', role: 'viewer' });

  async function loadOrgs() {
    const res = await adminFetch('list-organizations');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      onDone((json as { error?: string }).error || 'Organizations could not be loaded');
      setOrgs([]);
      return;
    }
    setOrgs((json as { organizations?: { id: string; name: string; slug: string }[] }).organizations || []);
  }

  useEffect(() => { loadOrgs(); }, []);

  const deskOrgs = useAutoDesk(orgs, 'orgs', { source: orgs });
  return (
    <div className="grid gap-4 sm:grid-cols-2 rounded border border-border p-4">
      {canWrite ? (
      <>
      <form
        className="space-y-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ownerId) { onDone('Search and select an owner first'); return; }
          const res = await adminFetch('create-organization', { name, owner_user_id: ownerId });
          const json = await res.json().catch(() => ({}));
          onDone(res.ok ? 'Organization created' : (json as { error?: string }).error || 'Create failed');
          if (res.ok) { setName(''); loadOrgs(); }
        }}
      >
        <h2 className="text-sm font-semibold">Agency organizations</h2>
        <input required placeholder="Company name" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded border border-border bg-background px-3 py-2 text-sm" />
        <AdminUserPicker value={ownerId} onChange={(id) => setOwnerId(id)} placeholder="Owner email or UUID" />
        <button className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black" type="submit">Create org</button>
      </form>
      <form
        className="space-y-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const res = await adminFetch('invite-org-member', invite);
          const json = await res.json().catch(() => ({}));
          onDone(res.ok ? 'Member invited' : (json as { error?: string }).error || 'Invite failed');
        }}
      >
        <h2 className="text-sm font-semibold">Invite org member</h2>
        <select required value={invite.org_id} onChange={(e) => setInvite({ ...invite, org_id: e.target.value })} className="w-full rounded border border-border bg-background px-3 py-2 text-sm">
          <option value="">Select org</option>
          {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <input required type="email" placeholder="Member email" value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} className="w-full rounded border border-border bg-background px-3 py-2 text-sm" />
        <select value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value })} className="w-full rounded border border-border bg-background px-3 py-2 text-sm">
          <option value="owner">owner</option>
          <option value="operator">operator</option>
          <option value="billing">billing</option>
          <option value="viewer">viewer</option>
        </select>
        <button className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black" type="submit">Invite</button>
      </form>
      </>
      ) : (
        <p className="sm:col-span-2 text-sm text-muted-foreground">Organization writes require a master admin. Scoped staff can read the roster.</p>
      )}
      <div className="sm:col-span-2 space-y-1">
        <AutoToolbar desk={deskOrgs} />
        {deskOrgs.visible.map((o) => (
          <p key={o.id} className="text-xs">{o.name} · {o.slug}</p>
        ))}
        <DeskPager desk={deskOrgs} />
        {orgs.length === 0 && <p className="text-sm text-muted-foreground">No organizations yet.</p>}
      </div>
    </div>
  );
}

export default function AdminIamPage() {
  const adminCtx = useAdmin();
  const canWrite = adminCtx?.admin?.role === 'master';
  const [bindings, setBindings] = useState<Binding[]>([]);
  const [grants, setGrants] = useState<Grant[]>([]);
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({ user_id: '', entity_type: 'customer', entity_id: '', role: 'viewer' });
  const [pam, setPam] = useState({ user_id: '', pam_action: 'refund-order', reason: '' });
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  async function load(q = query) {
    setLoading(true);
    const res = await adminFetch('iam-list', { q });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Load failed');
      setLoading(false);
      return;
    }
    setBindings((json as { bindings?: Binding[] }).bindings || []);
    setGrants((json as { grants?: Grant[] }).grants || []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function bind(e: React.FormEvent) {
    e.preventDefault();
    const res = await adminFetch('iam-bind', form);
    const json = await res.json().catch(() => ({}));
    setMsg(res.ok ? 'Binding saved' : (json as { error?: string }).error || 'Bind failed');
    if (res.ok) load();
  }

  async function issue(e: React.FormEvent) {
    e.preventDefault();
    const res = await adminFetch('pam-issue', pam);
    const json = await res.json().catch(() => ({}));
    setMsg(res.ok ? `Grant active until ${(json as { expires_at?: string }).expires_at}` : (json as { error?: string }).error || 'Grant failed');
    if (res.ok) load();
  }

  const deskIamBindings = useAutoDesk(bindings, 'iam-bindings', { source: bindings, local: true });
  const deskPamGrants = useAutoDesk(grants, 'pam-grants', { source: grants, local: true });
  return (
    <div className="p-6 max-w-4xl space-y-8">
      <div>
        <h1 className="text-xl font-semibold">Identity and privileged access</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Bind people to a customer, partner, reseller, organization, or service. Issue a 60-minute grant before a scoped admin runs a destructive action. Master admins keep standing privilege and every grant is audited.
        </p>
      </div>
      {msg && <p className="text-sm">{msg}</p>}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void load(query);
        }}
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search user, entity, role, or grant"
          className="w-full max-w-md rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <button type="submit" className="rounded border border-border px-3 py-2 text-sm">Search</button>
      </form>
      {loading ? <p className="text-sm text-muted-foreground">Loading identity records…</p> : null}
      {!loading && bindings.length === 0 ? <p className="text-sm text-muted-foreground">No entity bindings yet.</p> : null}
      <OrgPanel canWrite={canWrite} onDone={(m) => { setMsg(m); load(); }} />
      {canWrite ? (
      <form onSubmit={bind} className="grid gap-2 sm:grid-cols-2 rounded border border-border p-4">
        <h2 className="sm:col-span-2 text-sm font-semibold">Entity binding</h2>
        <AdminUserPicker value={form.user_id} onChange={(id) => setForm({ ...form, user_id: id })} placeholder="User email or UUID" />
        {form.entity_type === 'customer' ? (
          <AdminUserPicker value={form.entity_id} onChange={(id) => setForm({ ...form, entity_id: id })} placeholder="Customer email or UUID" />
        ) : (
          <input required placeholder="Entity id" value={form.entity_id} onChange={(e) => setForm({ ...form, entity_id: e.target.value })} className="rounded border border-border bg-background px-3 py-2 text-sm" />
        )}
        <select value={form.entity_type} onChange={(e) => setForm({ ...form, entity_type: e.target.value })} className="rounded border border-border bg-background px-3 py-2 text-sm">
          <option value="customer">customer</option>
          <option value="partner">partner</option>
          <option value="reseller">reseller</option>
          <option value="organization">organization</option>
          <option value="service">service</option>
        </select>
        <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="rounded border border-border bg-background px-3 py-2 text-sm">
          <option value="owner">owner</option>
          <option value="operator">operator</option>
          <option value="billing">billing</option>
          <option value="viewer">viewer</option>
        </select>
        <button className="sm:col-span-2 w-fit rounded bg-signal px-3 py-2 text-sm font-semibold text-black" type="submit">Save binding</button>
      </form>
      ) : (
        <p className="text-sm text-muted-foreground">Only a master admin can bind people or issue PAM grants. Request a grant from master before a scoped destructive action.</p>
      )}
      {canWrite ? (
      <form onSubmit={issue} className="grid gap-2 sm:grid-cols-2 rounded border border-border p-4">
        <h2 className="sm:col-span-2 text-sm font-semibold">PAM grant (60 minutes)</h2>
        <AdminUserPicker value={pam.user_id} onChange={(id) => setPam({ ...pam, user_id: id })} placeholder="Staff email or UUID" />
        <select value={pam.pam_action} onChange={(e) => setPam({ ...pam, pam_action: e.target.value })} className="rounded border border-border bg-background px-3 py-2 text-sm">
          {PAM_SCOPED_ACTIONS.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>
        <input required minLength={8} placeholder="Reason" value={pam.reason} onChange={(e) => setPam({ ...pam, reason: e.target.value })} className="sm:col-span-2 rounded border border-border bg-background px-3 py-2 text-sm" />
        <button className="w-fit rounded bg-signal px-3 py-2 text-sm font-semibold text-black" type="submit">Issue grant</button>
      </form>
      ) : null}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Bindings</h2>
        <AutoToolbar desk={deskIamBindings} noSearch />
        {deskIamBindings.visible.map((b) => (
          <div key={`${b.user_id}-${b.entity_type}-${b.entity_id}-${b.role}`} className="flex items-center justify-between gap-3 text-xs font-mono">
            <span>{b.user_id} · {b.entity_type}:{b.entity_id} · {b.role}</span>
            {canWrite ? (
            <button
              type="button"
              className="rounded bg-red-500/20 px-2 py-1"
              onClick={async () => {
                if (!window.confirm(`Unbind ${b.user_id} from ${b.entity_type}:${b.entity_id}?`)) return;
                const res = await adminFetch('iam-bind', { ...b, unbind: true });
                const json = await res.json().catch(() => ({}));
                setMsg(res.ok ? 'Binding removed' : (json as { error?: string }).error || 'Unbind failed');
                if (res.ok) load();
              }}
            >
              Unbind
            </button>
            ) : null}
          </div>
        ))}
        <DeskPager desk={deskIamBindings} />
        {bindings.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Grants</h2>
        <AutoToolbar desk={deskPamGrants} />
        {deskPamGrants.visible.map((g) => (
          <div key={g.id} className="flex items-center justify-between gap-3 text-xs font-mono">
            <span>{g.user_id} · {g.action} · {g.status} · {g.expires_at || ''}</span>
            {canWrite && g.status === 'active' && (
              <button type="button" className="rounded bg-red-500/20 px-2 py-1" onClick={async () => {
                if (!window.confirm('Revoke this PAM grant?')) return;
                const res = await adminFetch('pam-revoke', { id: g.id });
                const json = await res.json().catch(() => ({}));
                setMsg(res.ok ? 'Grant revoked' : (json as { error?: string }).error || 'Revoke failed');
                if (res.ok) load();
              }}>Revoke</button>
            )}
          </div>
        ))}
        <DeskPager desk={deskPamGrants} />
      </section>
    </div>
  );
}
