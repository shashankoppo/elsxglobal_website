'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
const ROLE_HELP: Record<(typeof ROLES)[number], string> = {
  owner: 'Create seats, change roles, rename, and archive. Staff admin is never granted.',
  operator: 'Invite teammates and operate shared desks. Cannot change roles.',
  billing: 'Invite teammates and view billing seats. Cannot change roles.',
  viewer: 'Read organization seats. Cannot invite or change roles.',
};

type Membership = {
  id: string;
  role: string;
  org_id: string;
  organizations?: { id: string; name: string; slug?: string };
};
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
  const [renameName, setRenameName] = useState('');
  const [budgetInr, setBudgetInr] = useState('50000');
  const [budgetThreshold, setBudgetThreshold] = useState('80');
  const [budgetSoftBlock, setBudgetSoftBlock] = useState(false);
  const [budgetUsage, setBudgetUsage] = useState<{ percent?: number; usedPaise?: number; limitPaise?: number } | null>(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('viewer');
  const [search, setSearch] = useState('');
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [membersLoading, setMembersLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const orgIdRef = useRef(orgId);
  const loadInFlight = useRef(false);
  const loadedOnce = useRef(false);
  orgIdRef.current = orgId;

  const loadMembers = useCallback(async (id: string) => {
    if (!id) {
      setMembers([]);
      return;
    }
    setMembersLoading(true);
    const res = await fetch('/api/portal/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'list_members', org_id: id }),
    });
    const json = await res.json().catch(() => null);
    setMembersLoading(false);
    if (!res.ok) {
      setMembers([]);
      setError(apiErrorMessage(json, 'Members could not be loaded.'));
      return;
    }
    setMembers(Array.isArray(json?.data?.members) ? json.data.members : []);
  }, []);

  const load = useCallback(async (quiet = false) => {
    if (loadInFlight.current && quiet) return;
    loadInFlight.current = true;
    if (!quiet || !loadedOnce.current) setLoading(true);
    try {
      const res = await fetch('/api/portal/organizations', { cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (res.ok) {
        const list = (json?.data?.memberships || json?.memberships || []) as Membership[];
        const pending = (json?.data?.pendingInvites || json?.pendingInvites || []) as Membership[];
        setConnected(true);
        setError(null);
        setMemberships(list);
        setInvites(pending);
        const currentId = orgIdRef.current;
        const nextOrg = list.some((row) => row.org_id === currentId) ? currentId : list[0]?.org_id || '';
        setOrgId(nextOrg);
        const selected = list.find((row) => row.org_id === nextOrg);
        setRenameName(selected?.organizations?.name || '');
        if (nextOrg) {
          await loadMembers(nextOrg);
          await loadBudget(nextOrg);
        } else {
          setMembers([]);
          setBudgetUsage(null);
        }
        loadedOnce.current = true;
        return;
      }
      setConnected(false);
      setMemberships([]);
      setInvites([]);
      setMembers([]);
      setError(apiErrorMessage(json, res.status === 401 ? 'Sign in to list organizations.' : 'Organizations could not be loaded.'));
    } finally {
      loadInFlight.current = false;
      setLoading(false);
    }
  }, [loadMembers]);

  const { live } = useDeskSync({ path: '/portal/organization', onRemoteChange: () => void load(true) });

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
  if (leaf && !leaves.some((item) => item.id === leaf) && !['records', 'events'].includes(leaf)) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on this desk." />;
  }

  const current = memberships.find((row) => row.org_id === orgId);
  const canInvite = Boolean(current && (current.role === 'owner' || current.role === 'operator' || current.role === 'billing'));
  const canManage = current?.role === 'owner';
  const canBudget = Boolean(current && (current.role === 'owner' || current.role === 'operator' || current.role === 'billing'));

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

  async function createOrg(event?: React.FormEvent) {
    event?.preventDefault();
    if (!orgName.trim()) return;
    const ok = await post({ action: 'create', name: orgName.trim() }, 'The organization was not created.');
    if (ok) {
      setOrgName('');
      setNotice('Organization created. You are the owner seat.');
      await load();
    }
  }

  async function loadBudget(id: string) {
    if (!id) {
      setBudgetUsage(null);
      return;
    }
    const res = await fetch('/api/portal/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'get_budget', org_id: id }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setBudgetUsage(null);
      return;
    }
    const budget = json?.data?.budget || json?.budget;
    const usage = json?.data?.usage || json?.usage;
    if (budget?.monthly_limit_paise) {
      setBudgetInr(String(Math.round(Number(budget.monthly_limit_paise) / 100)));
      setBudgetThreshold(String(budget.alert_threshold_percent || 80));
      setBudgetSoftBlock(Boolean(budget.soft_block));
    }
    setBudgetUsage(usage || null);
  }

  async function saveBudget(event: React.FormEvent) {
    event.preventDefault();
    if (!orgId) return;
    const ok = await post(
      {
        action: 'set_budget',
        org_id: orgId,
        monthly_limit_inr: Number(budgetInr),
        alert_threshold_percent: Number(budgetThreshold),
        soft_block: budgetSoftBlock,
      },
      'The usage budget was not saved.',
    );
    if (ok) {
      setNotice('Monthly usage budget saved.');
      await loadBudget(orgId);
    }
  }

  async function invite(event?: React.FormEvent) {
    event?.preventDefault();
    if (!orgId || !email.trim()) return;
    const ok = await post({ action: 'invite', org_id: orgId, email: email.trim(), role }, 'The invite was not sent.');
    if (ok) {
      setEmail('');
      setNotice('Invite sent. The teammate must accept before the seat opens.');
      await loadMembers(orgId);
    }
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Organization members"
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
        detail={connected ? 'Memberships load from the organizations API. Staff admin stays on app_metadata.' : 'Organizations API is unavailable. The desk shows the organizations API error.'}
      />
      <div className="grid gap-2 sm:grid-cols-4">
        <HonestMeter label="Organizations" value={loading ? null : memberships.length} />
        <HonestMeter label="Members" value={loading ? null : members.length} />
        <HonestMeter label="Pending invites" value={loading ? null : invites.length} />
        <HonestMeter label="Your role" value={loading ? null : current?.role || 'none'} />
      </div>
      <p className="text-xs text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'}.</p>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {notice ? <p className="text-sm text-good">{notice}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading members…</p> : null}

      {!loading && invites.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Invites waiting for you</h2>
          {invites.map((row) => (
            <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-hairline p-3 text-sm">
              <span>
                {row.organizations?.name || row.org_id} · {row.role}
              </span>
              <div className="flex gap-2">
                <ConsoleBtn
                  disabled={busy}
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
                  disabled={busy}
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
          ))}
        </section>
      ) : null}

      {!loading ? (
        <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter members">
          <select
            className={inputClass}
            value={orgId}
            onChange={(event) => {
              const next = event.target.value;
              setOrgId(next);
              const selected = memberships.find((row) => row.org_id === next);
              setRenameName(selected?.organizations?.name || '');
              void loadMembers(next);
              void loadBudget(next);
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
      ) : null}

      {(activeLeaf === 'overview' || activeLeaf === 'records' || activeLeaf === 'roster') && !loading ? (
        <div className="space-y-3">
          <form className="flex flex-wrap gap-2" onSubmit={(event) => void invite(event)}>
            <input className={inputClass} type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="teammate@example.com" disabled={!canInvite} />
            <select className={inputClass} value={role} onChange={(event) => setRole(event.target.value)} disabled={!canInvite}>
              {ROLES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <ConsoleBtn variant="primary" type="submit" disabled={busy || !email.trim() || !orgId || !canInvite}>
              Invite
            </ConsoleBtn>
          </form>
          {!orgId ? (
            <ConsoleEmpty title="No organization selected" hint="Create an organization on Settings, then invite a teammate. Empty stays empty." />
          ) : membersLoading ? (
            <p className="text-sm text-text-muted-v4">Loading roster…</p>
          ) : filteredMembers.length === 0 ? (
            <ConsoleEmpty title="No members loaded" hint="Empty stays empty until a seat or pending invite exists on this organization." />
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
                        {canManage && row.status !== 'pending' ? (
                          <select
                            className={inputClass}
                            value={row.role}
                            disabled={busy}
                            onChange={(event) =>
                              void post(
                                { action: 'update_member_role', org_id: orgId, member_id: row.id, role: event.target.value },
                                'The role was not updated.',
                              ).then((ok) => {
                                if (ok) {
                                  setNotice('Role updated. Staff admin was not granted.');
                                  void loadMembers(orgId);
                                }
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
                                if (ok) {
                                  setNotice('Member removed.');
                                  void loadMembers(orgId);
                                }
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
          <p className="text-xs text-text-muted-v4">Role changes and removals require owner. The last owner cannot be demoted or removed.</p>
        </div>
      ) : null}

      {(activeLeaf === 'events' || activeLeaf === 'invites') && !loading ? (
        invites.length === 0 && members.filter((row) => row.status === 'pending').length === 0 ? (
          <ConsoleEmpty title="No pending invites" hint="Empty stays empty until an organization invite is waiting." />
        ) : (
          <div className="space-y-2">
            {members
              .filter((row) => row.status === 'pending')
              .map((row) => (
                <div key={row.id} className="rounded border border-hairline p-3 text-sm">
                  Pending seat · {row.invited_email || row.user_id || row.id} · {row.role}
                </div>
              ))}
          </div>
        )
      ) : null}

      {activeLeaf === 'settings' && !loading ? (
        <div className="space-y-4">
          <form className="max-w-md space-y-2 rounded border border-hairline p-3" onSubmit={(event) => void createOrg(event)}>
            <h2 className="text-sm font-semibold">Create organization</h2>
            <label className="grid gap-1 text-xs text-text-muted-v4">
              Organization name
              <input className={inputClass} value={orgName} onChange={(event) => setOrgName(event.target.value)} minLength={2} required />
            </label>
            <ConsoleBtn variant="primary" type="submit" disabled={busy || !orgName.trim()}>
              Create organization
            </ConsoleBtn>
          </form>

          {canManage && orgId ? (
            <form
              className="max-w-md space-y-2 rounded border border-hairline p-3"
              onSubmit={(event) => {
                event.preventDefault();
                void post({ action: 'rename', org_id: orgId, name: renameName.trim() }, 'The organization was not renamed.').then((ok) => {
                  if (ok) {
                    setNotice('Organization renamed.');
                    void load();
                  }
                });
              }}
            >
              <h2 className="text-sm font-semibold">Rename organization</h2>
              <input className={inputClass} value={renameName} onChange={(event) => setRenameName(event.target.value)} minLength={2} required />
              <ConsoleBtn variant="primary" type="submit" disabled={busy || renameName.trim().length < 2}>
                Save name
              </ConsoleBtn>
            </form>
          ) : null}

          {canBudget && orgId ? (
            <form className="max-w-lg space-y-2 rounded border border-hairline p-3" onSubmit={(event) => void saveBudget(event)}>
              <h2 className="text-sm font-semibold">Monthly usage budget</h2>
              <p className="text-xs text-text-muted-v4">
                Alert owners when metered usage crosses the threshold. Soft-block of creates is optional.
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                <input className={inputClass} type="number" min={1000} value={budgetInr} onChange={(event) => setBudgetInr(event.target.value)} required />
                <input className={inputClass} type="number" min={1} max={100} value={budgetThreshold} onChange={(event) => setBudgetThreshold(event.target.value)} required />
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={budgetSoftBlock} onChange={(event) => setBudgetSoftBlock(event.target.checked)} />
                  Soft-block creates
                </label>
              </div>
              <ConsoleBtn variant="primary" type="submit" disabled={busy}>
                Save budget
              </ConsoleBtn>
              {budgetUsage ? (
                <p className="text-xs text-text-muted-v4">
                  This month: ₹{Math.round(Number(budgetUsage.usedPaise || 0) / 100).toLocaleString('en-IN')} / ₹
                  {Math.round(Number(budgetUsage.limitPaise || 0) / 100).toLocaleString('en-IN')} ({Number(budgetUsage.percent || 0)}%)
                </p>
              ) : (
                <p className="text-xs text-text-muted-v4">No budget usage is stored until a budget is saved.</p>
              )}
            </form>
          ) : null}

          <section className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Role</th>
                  <th className="p-2">What it can do</th>
                </tr>
              </thead>
              <tbody>
                {ROLES.map((item) => (
                  <tr key={item} className="border-t border-hairline">
                    <td className="p-2">{item}</td>
                    <td className="p-2">{ROLE_HELP[item]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {memberships.length === 0 ? (
            <ConsoleEmpty title="No memberships" hint="Create an organization above. Empty stays empty until a seat exists." />
          ) : (
            <ul className="space-y-2">
              {memberships.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-hairline px-3 py-2 text-sm">
                  <span>
                    {row.organizations?.name || row.org_id} · {row.role}
                  </span>
                  {row.role === 'owner' ? (
                    <ConsoleBtn
                      variant="danger"
                      disabled={busy}
                      onClick={() =>
                        void post({ action: 'archive', org_id: row.org_id }, 'The organization was not archived.').then((ok) => {
                          if (ok) {
                            setNotice('Organization archived.');
                            void load();
                          }
                        })
                      }
                    >
                      Archive
                    </ConsoleBtn>
                  ) : (
                    <ConsoleBtn
                      disabled={busy}
                      onClick={() =>
                        void post({ action: 'leave', org_id: row.org_id }, 'You could not leave that organization.').then((ok) => {
                          if (ok) {
                            setNotice('Left organization.');
                            void load();
                          }
                        })
                      }
                    >
                      Leave
                    </ConsoleBtn>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

export default MembersConsole;
