'use client'

import { useCallback, useEffect, useState } from 'react'
import { Building2, UserPlus } from 'lucide-react'
import { PanelCard } from '@/components/ui/panel-card'
import { useDeskSync } from '@/hooks/use-desk-sync'
import { deskCommsById } from '@/lib/portal/desk-comms'
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner'
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

const DESK_WORKFLOW_ID = 'members';

const MEMBERS_PLAN = deskCommsById('members')

type Membership = {
  id: string
  role: string
  org_id: string
  organizations?: { id: string; name: string; slug: string; billing_email?: string }
}

type OrgMember = {
  id: string
  org_id: string
  user_id: string
  role: string
  status: string
  invited_email?: string | null
}

const ROLES = ['owner', 'operator', 'billing', 'viewer'] as const

export default function OrganizationPage() {
  const [memberships, setMemberships] = useState<Membership[]>([])
  const [pendingInvites, setPendingInvites] = useState<Membership[]>([])
  const [name, setName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteOrgId, setInviteOrgId] = useState('')
  const [inviteRole, setInviteRole] = useState<string>('viewer')
  const [budgetOrgId, setBudgetOrgId] = useState('')
  const [budgetInr, setBudgetInr] = useState('50000')
  const [budgetThreshold, setBudgetThreshold] = useState('80')
  const [budgetSoftBlock, setBudgetSoftBlock] = useState(false)
  const [renameOrgId, setRenameOrgId] = useState('')
  const [renameName, setRenameName] = useState('')
  const [budgetUsage, setBudgetUsage] = useState<{
    percent?: number
    usedPaise?: number
    limitPaise?: number
  } | null>(null)
  const [rosterOrgId, setRosterOrgId] = useState('')
  const [members, setMembers] = useState<OrgMember[]>([])
  const [msg, setMsg] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    const res = await fetch('/api/portal/organizations', { cache: 'no-store' })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      setMemberships([])
      setPendingInvites([])
      setMembers([])
      setMsg(json?.error?.message || json?.error || 'Organizations could not be loaded')
      setLoading(false)
      return
    }
    const list = json?.data?.memberships || json?.memberships || []
    const pending = json?.data?.pendingInvites || json?.pendingInvites || []
    setMemberships(list)
    setPendingInvites(pending)
    if (list.length === 0) {
      setMembers([])
      setRosterOrgId('')
    } else if (!rosterOrgId && list[0]?.org_id) {
      void loadMembers(list[0].org_id)
    } else if (rosterOrgId) {
      void loadMembers(rosterOrgId)
    }
    setLoading(false)
  }, [rosterOrgId])

  const { live } = useDeskSync({
    path: '/portal/organization',
    onRemoteChange: () => void load(true),
  })

  useEffect(() => {
    void load()
  }, [load])

  async function loadMembers(orgId: string) {
    setRosterOrgId(orgId)
    const res = await fetch('/api/portal/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'list_members', org_id: orgId }),
    })
    const json = await res.json().catch(() => ({}))
    if (res.ok) {
      setMembers(json?.data?.members || [])
    } else {
      setMembers([])
      setMsg(json?.error?.message || json?.error || 'Failed to load members')
    }
  }

  async function createOrg(e: React.FormEvent) {
    e.preventDefault()
    const res = await fetch('/api/portal/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create', name }),
    })
    const json = await res.json().catch(() => ({}))
    setMsg(res.ok ? 'Agency account created' : json?.error?.message || json?.error || 'Failed')
    if (res.ok) {
      setName('')
      void load()
    }
  }

  async function saveBudget(e: React.FormEvent) {
    e.preventDefault()
    const res = await fetch('/api/portal/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'set_budget',
        org_id: budgetOrgId,
        monthly_limit_inr: Number(budgetInr),
        alert_threshold_percent: Number(budgetThreshold),
        soft_block: budgetSoftBlock,
      }),
    })
    const json = await res.json().catch(() => ({}))
    setMsg(res.ok ? 'Monthly usage budget saved' : json?.error?.message || json?.error || 'Budget save failed')
    if (res.ok) {
      setBudgetUsage(json?.data?.usage || json?.usage || null)
    }
  }

  async function loadBudget(orgId: string) {
    setBudgetOrgId(orgId)
    const res = await fetch('/api/portal/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'get_budget', org_id: orgId }),
    })
    const json = await res.json().catch(() => ({}))
    const budget = json?.data?.budget || json?.budget
    const usage = json?.data?.usage || json?.usage
    if (budget?.monthly_limit_paise) {
      setBudgetInr(String(Math.round(Number(budget.monthly_limit_paise) / 100)))
      setBudgetThreshold(String(budget.alert_threshold_percent || 80))
      setBudgetSoftBlock(Boolean(budget.soft_block))
    }
    setBudgetUsage(usage || null)
  }

  async function invite(e: React.FormEvent) {
    e.preventDefault()
    const res = await fetch('/api/portal/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'invite',
        org_id: inviteOrgId,
        email: inviteEmail,
        role: inviteRole,
      }),
    })
    const json = await res.json().catch(() => ({}))
    setMsg(res.ok ? 'Invite sent. The teammate must accept before seats open.' : json?.error?.message || json?.error || 'Invite failed')
    if (res.ok) {
      setInviteEmail('')
      void load()
      if (inviteOrgId) void loadMembers(inviteOrgId)
    }
  }

  async function changeRole(memberId: string, role: string) {
    setBusy(`role:${memberId}`)
    const res = await fetch('/api/portal/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_member_role',
        org_id: rosterOrgId,
        member_id: memberId,
        role,
      }),
    })
    const json = await res.json().catch(() => ({}))
    setBusy('')
    setMsg(res.ok ? 'Role updated' : json?.error?.message || json?.error || 'Role update failed')
    if (res.ok) void loadMembers(rosterOrgId)
  }

  async function removeMember(memberId: string) {
    if (!confirm('Remove this member from the organization?')) return
    setBusy(`rm:${memberId}`)
    const res = await fetch('/api/portal/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'remove_member',
        org_id: rosterOrgId,
        member_id: memberId,
      }),
    })
    const json = await res.json().catch(() => ({}))
    setBusy('')
    setMsg(res.ok ? 'Member removed' : json?.error?.message || json?.error || 'Remove failed')
    if (res.ok) {
      void load()
      void loadMembers(rosterOrgId)
    }
  }

  const canManageRoster = memberships.some(
    (m) => m.org_id === rosterOrgId && m.role === 'owner'
  )

  return (
    <div className="v4-page space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text-primary-v4 flex items-center gap-2">
          <Building2 className="h-6 w-6 text-signal" /> Agency / Organization
        </h1>
        <p className="text-xs text-text-secondary-v4 mt-1">
          Shared billing seats under one company. Staff admin rights are never granted from org roles.
          {MEMBERS_PLAN?.honesty ? ` ${MEMBERS_PLAN.honesty}` : ''}
          {' '}Live sync {live ? 'connected' : 'reconnecting'}.
        </p>
      </div>

      <ProviderStatusBanner
        connected={!loading}
        provider="Organizations"
        detail="Memberships load from the organizations API. Staff rights are never granted from org roles."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Memberships" value={loading ? null : memberships.length} />
        <HonestMeter label="Pending invites" value={loading ? null : pendingInvites.length} />
        <HonestMeter label="Roster" value={loading ? null : members.length} />
      </div>

      {msg ? <p className="text-sm text-signal">{msg}</p> : null}

      {pendingInvites.length > 0 ? (
        <PanelCard className="p-5 space-y-3">
          <h2 className="text-sm font-bold">Pending invites</h2>
          <ul className="space-y-2">
            {pendingInvites.map((inviteRow) => (
              <li key={inviteRow.id} className="flex flex-wrap items-center justify-between gap-2 text-sm border border-hairline rounded-lg px-3 py-2">
                <span>
                  {inviteRow.organizations?.name || inviteRow.org_id} · {inviteRow.role}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="text-xs underline"
                    onClick={async () => {
                      const res = await fetch('/api/portal/organizations', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'accept_invite', org_id: inviteRow.org_id }),
                      })
                      const json = await res.json().catch(() => ({}))
                      setMsg(res.ok ? 'Invite accepted' : json?.error?.message || json?.error || 'Accept failed')
                      if (res.ok) void load()
                    }}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="text-xs text-red-400 underline"
                    onClick={async () => {
                      const res = await fetch('/api/portal/organizations', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'decline_invite', org_id: inviteRow.org_id }),
                      })
                      const json = await res.json().catch(() => ({}))
                      setMsg(res.ok ? 'Invite declined' : json?.error?.message || json?.error || 'Decline failed')
                      if (res.ok) void load()
                    }}
                  >
                    Decline
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </PanelCard>
      ) : null}

      <div className="grid lg:grid-cols-2 gap-4">
        <PanelCard className="p-5 space-y-3">
          <h2 className="text-sm font-bold">Create agency account</h2>
          <form onSubmit={createOrg} className="space-y-2">
            <input
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Company name"
              className="w-full rounded-md border border-hairline bg-ink-surface px-3 py-2 text-sm"
            />
            <button type="submit" className="v4-btn-primary rounded-btn text-xs px-4 py-2">
              Create organization
            </button>
          </form>
        </PanelCard>

        <PanelCard className="p-5 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <UserPlus className="h-4 w-4" /> Invite teammate
          </h2>
          <form onSubmit={invite} className="space-y-2">
            <select
              required
              value={inviteOrgId}
              onChange={(e) => setInviteOrgId(e.target.value)}
              className="w-full rounded-md border border-hairline bg-ink-surface px-3 py-2 text-sm"
            >
              <option value="">Select organization</option>
              {memberships
                .filter((m) => m.role === 'owner' || m.role === 'billing' || m.role === 'operator')
                .map((m) => (
                  <option key={m.org_id} value={m.org_id}>
                    {m.organizations?.name || m.org_id}
                  </option>
                ))}
            </select>
            <input
              required
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Teammate email. They can sign up later and accept the invite."
              className="w-full rounded-md border border-hairline bg-ink-surface px-3 py-2 text-sm"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="w-full rounded-md border border-hairline bg-ink-surface px-3 py-2 text-sm"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <button type="submit" className="v4-btn-secondary rounded-btn text-xs px-4 py-2">
              Send invite
            </button>
          </form>
        </PanelCard>
      </div>

      <PanelCard className="p-5 space-y-3">
        <h2 className="text-sm font-bold">Monthly usage budget</h2>
        <p className="text-xs text-text-secondary-v4">
          Alert owners when metered usage crosses the threshold. Soft-block of creates is optional and
          enforced separately where category entitlements apply.
        </p>
        <form onSubmit={saveBudget} className="grid sm:grid-cols-3 gap-2">
          <select
            required
            value={budgetOrgId}
            onChange={(e) => void loadBudget(e.target.value)}
            className="rounded-md border border-hairline bg-ink-surface px-3 py-2 text-sm"
          >
            <option value="">Select organization</option>
            {memberships
              .filter((m) => m.role === 'owner' || m.role === 'operator' || m.role === 'billing')
              .map((m) => (
                <option key={m.org_id} value={m.org_id}>
                  {m.organizations?.name || m.org_id}
                </option>
              ))}
          </select>
          <input
            required
            type="number"
            min={1000}
            value={budgetInr}
            onChange={(e) => setBudgetInr(e.target.value)}
            placeholder="Limit ₹ / month"
            className="rounded-md border border-hairline bg-ink-surface px-3 py-2 text-sm"
          />
          <input
            required
            type="number"
            min={1}
            max={100}
            value={budgetThreshold}
            onChange={(e) => setBudgetThreshold(e.target.value)}
            placeholder="Alert %"
            className="rounded-md border border-hairline bg-ink-surface px-3 py-2 text-sm"
          />
          <label className="sm:col-span-3 flex items-center gap-2 text-xs text-text-secondary-v4">
            <input
              type="checkbox"
              checked={budgetSoftBlock}
              onChange={(e) => setBudgetSoftBlock(e.target.checked)}
            />
            Soft-block new creates after this month’s metered usage reaches the limit
          </label>
          <button type="submit" className="v4-btn-primary rounded-btn text-xs px-4 py-2 sm:col-span-3 w-fit">
            Save budget
          </button>
        </form>
        {budgetUsage ? (
          <p className="text-xs text-text-secondary-v4">
            This month: ₹{Math.round(Number(budgetUsage.usedPaise || 0) / 100).toLocaleString('en-IN')} / ₹
            {Math.round(Number(budgetUsage.limitPaise || 0) / 100).toLocaleString('en-IN')} (
            {Number(budgetUsage.percent || 0)}%)
          </p>
        ) : null}
      </PanelCard>

      <PanelCard className="p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold">Member roster</h2>
          <select
            value={rosterOrgId}
            onChange={(e) => void loadMembers(e.target.value)}
            className="rounded-md border border-hairline bg-ink-surface px-3 py-1.5 text-xs"
          >
            <option value="">Select organization</option>
            {memberships.map((m) => (
              <option key={m.org_id} value={m.org_id}>
                {m.organizations?.name || m.org_id}
              </option>
            ))}
          </select>
        </div>
        {!rosterOrgId ? (
          <p className="text-xs text-text-muted-v4">Select an organization to list members.</p>
        ) : members.length === 0 ? (
          <p className="text-xs text-text-muted-v4">No active members.</p>
        ) : (
          <ul className="space-y-2">
            {members.map((m) => (
              <li
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 text-sm border border-hairline rounded-lg px-3 py-2"
              >
                <span className="font-mono text-xs">
                  {m.invited_email || (m.user_id ? `${m.user_id.slice(0, 8)}…` : 'Pending invite')}
                  {m.status === 'pending' ? ' · pending' : ''}
                </span>
                {canManageRoster ? (
                  <div className="flex items-center gap-2">
                    <select
                      value={m.role}
                      disabled={Boolean(busy) || m.status === 'pending'}
                      onChange={(e) => void changeRole(m.id, e.target.value)}
                      className="rounded border border-hairline bg-ink-surface px-2 py-1 text-xs"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() => void removeMember(m.id)}
                      className="text-xs text-red-400 underline disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <span className="text-[10px] uppercase tracking-wider text-signal">{m.role}</span>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-[10px] text-text-muted-v4">
          Role changes and removals require owner. Last owner cannot be demoted or removed.
        </p>
      </PanelCard>

      {renameOrgId ? (
        <PanelCard className="p-5 space-y-2">
          <h2 className="text-sm font-bold">Rename organization</h2>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={async (e) => {
              e.preventDefault()
              const res = await fetch('/api/portal/organizations', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'rename', org_id: renameOrgId, name: renameName }),
              })
              const json = await res.json().catch(() => ({}))
              setMsg(res.ok ? 'Organization renamed' : json?.error?.message || json?.error || 'Rename failed')
              if (res.ok) {
                setRenameOrgId('')
                void load()
              }
            }}
          >
            <input
              required
              minLength={2}
              value={renameName}
              onChange={(e) => setRenameName(e.target.value)}
              className="rounded-md border border-hairline bg-ink-surface px-3 py-2 text-sm"
            />
            <button type="submit" className="v4-btn-primary rounded-btn text-xs px-4 py-2">
              Save name
            </button>
          </form>
        </PanelCard>
      ) : null}

      <PanelCard className="p-5">
        <h2 className="text-sm font-bold mb-3">Your memberships</h2>
        {loading ? (
          <p className="text-xs text-text-muted-v4">Loading…</p>
        ) : memberships.length === 0 ? (
          <p className="text-xs text-text-secondary-v4">No organization yet — create one above.</p>
        ) : (
          <ul className="space-y-2">
            {memberships.map((m) => (
              <li
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 text-sm border border-hairline rounded-lg px-3 py-2"
              >
                <span>{m.organizations?.name || m.org_id}</span>
                <span className="text-[10px] uppercase tracking-wider text-signal">{m.role}</span>
                <div className="flex flex-wrap gap-2">
                  {m.role === 'owner' ? (
                    <>
                      <button
                        type="button"
                        className="text-xs underline"
                        onClick={() => {
                          setRenameOrgId(m.org_id)
                          setRenameName(m.organizations?.name || '')
                        }}
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        className="text-xs text-red-400 underline"
                        onClick={async () => {
                          const res = await fetch('/api/portal/organizations', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ action: 'archive', org_id: m.org_id }),
                          })
                          const json = await res.json().catch(() => ({}))
                          setMsg(res.ok ? 'Organization archived' : json?.error?.message || json?.error || 'Archive failed')
                          if (res.ok) void load()
                        }}
                      >
                        Archive
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="text-xs underline"
                      onClick={async () => {
                        const res = await fetch('/api/portal/organizations', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ action: 'leave', org_id: m.org_id }),
                        })
                        const json = await res.json().catch(() => ({}))
                        setMsg(res.ok ? 'Left organization' : json?.error?.message || json?.error || 'Leave failed')
                        if (res.ok) void load()
                      }}
                    >
                      Leave
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </PanelCard>
    </div>
  )
}
