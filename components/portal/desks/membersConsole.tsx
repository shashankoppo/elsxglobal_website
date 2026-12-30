'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { apiErrorMessage } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';

const KIND = 'members';
const inputClass = 'h-8 rounded border border-hairline bg-background px-2 text-sm';
const ROLES = ['owner', 'operator', 'billing', 'viewer'] as const;

type Membership = { id: string; role: string; org_id: string; organizations?: { id: string; name: string } };
type OrgMember = { id: string; user_id?: string; role: string; status: string; invited_email?: string | null };

export function MembersConsole({ leaf }: { leaf?: string }) {
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const activeLeaf = leaf || 'overview';
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [invites, setInvites] = useState<Membership[]>([]);
  const [members, setMembers] = useState<OrgMember[]>([]);
  const [orgId, setOrgId] = useState('');
  const [orgName, setOrgName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('viewer');
  const [search, setSearch] = useState('');
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadMembers = useCallback(async (id: string) => {
    if (!id) {
      setMembers([]);
      return;
    }
    const res = await fetch('/api/portal/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'list_members', org_id: id }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setMembers([]);
      setError(apiErrorMessage(json, 'Members could not be loaded.'));
      return;
    }
    setMembers(Array.isArray(json?.data?.members) ? json.data.members : []);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/portal/organizations', { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (res.ok) {
      const list = (json?.data?.memberships || json?.memberships || []) as Membership[];
      const pending = (json?.data?.pendingInvites || json?.pendingInvites || []) as Membership[];
      setConnected(true);
      setError(null);
      setMemberships(list);
      setInvites(pending);
      const nextOrg = orgId || list[0]?.org_id || '';
      setOrgId(nextOrg);
      if (nextOrg) await loadMembers(nextOrg);
      setLoading(false);
      return;
    }
    setConnected(false);
    setMemberships([]);
    setInvites([]);
    setMembers([]);
    setError(apiErrorMessage(json, 'Organizations could not be loaded.'));
    setLoading(false);
  }, [loadMembers, orgId]);

  const { live } = useDeskSync({ path: '/portal/organization', onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
    // Initial load only; org changes reload members separately.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter((row) => `${row.invited_email || ''} ${row.user_id || ''} ${row.role} ${row.status}`.toLowerCase().includes(q));
  }, [members, search]);

  if (!service) return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  if (leaf && !leaves.some((item) => item.id === leaf)) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on this desk." />;
  }

  const canManage = memberships.some((row) => row.org_id === orgId && row.role === 'owner');

  async function post(body: Record<string, unknown>, fallback?: string) {
    setBusy(true);
    setNotice(null);
    const res = await fetch('/api/portal/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, fallback || 'The organization action was not saved.'));
      return false;
    }
    setError(null);
    return true;
  }

  async function createOrg() {
    if (!orgName.trim()) return;
    const ok = await post({ action: 'create', name: orgName.trim() }, 'The organization was not created.');
    if (ok) {
      setOrgName('');
      setNotice('Organization created.');
      await load();
    }
  }

  async function invite() {
    if (!orgId || !email.trim()) return;
    const ok = await post({ action: 'invite', org_id: orgId, email: email.trim(), role }, 'The invite was not sent.');
    if (ok) {
      setEmail('');
      setNotice('Invite sent.');
      await loadMembers(orgId);
    }
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Members"
        description="Organization seats on this account. Staff rights are never granted from org roles."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/organization', label: 'Organization' },
        ]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <ProviderStatusBanner
        connected={connected}
        provider="Organizations"
        detail={connected ? 'Memberships load from the organizations API.' : 'Organizations API is unavailable. The desk shows the organizations API error.'}
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Organizations" value={loading ? null : memberships.length} />
        <HonestMeter label="Members" value={loading ? null : members.length} />
        <HonestMeter label="Pending invites" value={loading ? null : invites.length} />
      </div>
      <p className="text-xs text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'}.</p>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {notice ? <p className="text-sm text-good">{notice}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading members…</p> : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter members">
        <select
          className={inputClass}
          value={orgId}
          onChange={(event) => {
            setOrgId(event.target.value);
            void loadMembers(event.target.value);
          }}
        >
          <option value="">Select organization</option>
          {memberships.map((row) => (
            <option key={row.org_id} value={row.org_id}>
              {row.organizations?.name || row.org_id}
            </option>
          ))}
        </select>
      </ConsoleToolbar>

      {(activeLeaf === 'overview' || activeLeaf === 'records') && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input className={inputClass} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="teammate@example.com" />
            <select className={inputClass} value={role} onChange={(event) => setRole(event.target.value)}>
              {ROLES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <ConsoleBtn variant="primary" disabled={busy || !email.trim() || !orgId} onClick={() => void invite()}>
              Invite
            </ConsoleBtn>
          </div>
          {filteredMembers.length === 0 ? (
            <ConsoleEmpty title="No members loaded" hint="Select an organization to list seats. Invite a teammate to add a pending row." />
          ) : (
            <div className="overflow-x-auto rounded border border-hairline">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-text-muted-v4">
                  <tr>
                    <th className="p-2">Member</th>
                    <th className="p-2">Role</th>
                    <th className="p-2">Status</th>
                    <th className="p-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMembers.map((row) => (
                    <tr key={row.id} className="border-t border-hairline">
                      <td className="p-2">{row.invited_email || row.user_id || 'Pending invite'}</td>
                      <td className="p-2">
                        {canManage ? (
                          <select
                            className={inputClass}
                            value={row.role}
                            disabled={busy || row.status === 'pending'}
                            onChange={(event) =>
                              void post(
                                { action: 'update_member_role', org_id: orgId, member_id: row.id, role: event.target.value },
                                'The role was not updated.',
                              ).then((ok) => {
                                if (ok) void loadMembers(orgId);
                              })
                            }
                          >
                            {ROLES.map((item) => (
                              <option key={item} value={item}>
                                {item}
                              </option>
                            ))}
                          </select>
                        ) : (
                          row.role
                        )}
                      </td>
                      <td className="p-2">{row.status}</td>
                      <td className="p-2">
                        {canManage ? (
                          <ConsoleBtn
                            variant="danger"
                            disabled={busy}
                            onClick={() =>
                              void post({ action: 'remove_member', org_id: orgId, member_id: row.id }, 'The member was not removed.').then((ok) => {
                                if (ok) void loadMembers(orgId);
                              })
                            }
                          >
                            Remove
                          </ConsoleBtn>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeLeaf === 'events' ? (
        invites.length === 0 ? (
          <ConsoleEmpty title="No pending invites" hint="Empty stays empty until an organization invite is waiting." />
        ) : (
          invites.map((row) => (
            <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-hairline p-3 text-sm">
              <span>
                {row.organizations?.name || row.org_id} · {row.role}
              </span>
              <div className="flex gap-2">
                <ConsoleBtn
                  onClick={() =>
                    void post({ action: 'accept_invite', org_id: row.org_id }, 'The invite was not accepted.').then((ok) => {
                      if (ok) void load();
                    })
                  }
                >
                  Accept
                </ConsoleBtn>
                <ConsoleBtn
                  variant="danger"
                  onClick={() =>
                    void post({ action: 'decline_invite', org_id: row.org_id }, 'The invite was not declined.').then((ok) => {
                      if (ok) void load();
                    })
                  }
                >
                  Decline
                </ConsoleBtn>
              </div>
            </div>
          ))
        )
      ) : null}

      {activeLeaf === 'settings' ? (
        <div className="max-w-md space-y-2 rounded border border-hairline p-3">
          <label className="grid gap-1 text-xs text-text-muted-v4">
            Organization name
            <input className={inputClass} value={orgName} onChange={(event) => setOrgName(event.target.value)} />
          </label>
          <ConsoleBtn variant="primary" disabled={busy || !orgName.trim()} onClick={() => void createOrg()}>
            Create organization
          </ConsoleBtn>
        </div>
      ) : null}
    </div>
  );
}

export default MembersConsole;
