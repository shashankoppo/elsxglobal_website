'use client'

import { useEffect, useState } from 'react'
import { Building2, UserPlus } from 'lucide-react'
import { PanelCard } from '@/components/ui/panel-card'

type Membership = {
  id: string
  role: string
  org_id: string
  organizations?: { id: string; name: string; slug: string; billing_email?: string }
}

export default function OrganizationPage() {
  const [memberships, setMemberships] = useState<Membership[]>([])
  const [name, setName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteOrgId, setInviteOrgId] = useState('')
  const [budgetOrgId, setBudgetOrgId] = useState('')
  const [budgetInr, setBudgetInr] = useState('50000')
  const [budgetThreshold, setBudgetThreshold] = useState('80')
  const [budgetUsage, setBudgetUsage] = useState<{
    percent?: number
    usedPaise?: number
    limitPaise?: number
  } | null>(null)
  const [msg, setMsg] = useState('')
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    const res = await fetch('/api/portal/organizations')
    const json = await res.json().catch(() => ({}))
    setMemberships(json?.data?.memberships || json?.memberships || [])
    setLoading(false)
  }

  useEffect(() => {
    void load()
  }, [])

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
        role: 'viewer',
      }),
    })
    const json = await res.json().catch(() => ({}))
    setMsg(res.ok ? 'Member invited' : json?.error?.message || json?.error || 'Invite failed')
    if (res.ok) {
      setInviteEmail('')
      void load()
    }
  }

  return (
    <div className="v4-page space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text-primary-v4 flex items-center gap-2">
          <Building2 className="h-6 w-6 text-signal" /> Agency / Organization
        </h1>
        <p className="text-xs text-text-secondary-v4 mt-1">
          Shared billing seats under one company. Staff admin rights are never granted from org roles.
        </p>
      </div>

      {msg ? <p className="text-sm text-signal">{msg}</p> : null}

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
              placeholder="Teammate email (must already have a portal login)"
              className="w-full rounded-md border border-hairline bg-ink-surface px-3 py-2 text-sm"
            />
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
                className="flex items-center justify-between text-sm border border-hairline rounded-lg px-3 py-2"
              >
                <span>{m.organizations?.name || m.org_id}</span>
                <span className="text-[10px] uppercase tracking-wider text-signal">{m.role}</span>
              </li>
            ))}
          </ul>
        )}
      </PanelCard>
    </div>
  )
}
