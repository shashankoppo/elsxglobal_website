'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { kindsForProgram, type PartnerOpsItem } from '@/lib/partners/ops';
import { programById, type PartnerProgramId } from '@/lib/partners/programs';
import { emptyPartnerProfile, partnerDeskStatusCopy, type PartnerProgramProfile } from '@/lib/partners/profile';

type DeskRow = {
  id: string;
  program: string;
  company_name: string;
  status: string;
  review_note: string | null;
  regions?: string | null;
  capacity_summary?: string | null;
  message?: string | null;
  deskOpen: boolean;
};

export function PartnerProgramDesk({ program }: { program: PartnerProgramId }) {
  const catalog = programById(program);
  const [desks, setDesks] = useState<DeskRow[]>([]);
  const [items, setItems] = useState<PartnerOpsItem[]>([]);
  const [profile, setProfile] = useState<PartnerProgramProfile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState(kindsForProgram(program)[0]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [region, setRegion] = useState('');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState('');

  const application = desks.find((row) => row.program === program) || null;
  const deskOpen = Boolean(application?.deskOpen);
  const kinds = kindsForProgram(program);

  const load = useCallback(async () => {
    const [opsRes, profileRes] = await Promise.all([
      fetch('/api/portal/partner-ops'),
      fetch(`/api/portal/partner-profile?program=${program}`),
    ]);
    const opsJson = await opsRes.json().catch(() => ({}));
    const profileJson = await profileRes.json().catch(() => ({}));
    if (!opsRes.ok) {
      setLoadError((opsJson as { error?: string }).error || 'Unable to load this desk');
      return;
    }
    setLoadError(null);
    const data = (opsJson as { data?: { desks?: DeskRow[]; items?: PartnerOpsItem[] } }).data;
    const nextDesks = data?.desks || [];
    setDesks(nextDesks);
    setItems((data?.items || []).filter((item) => item.program === program));
    const loaded = (profileJson as { data?: { profile?: PartnerProgramProfile } }).data?.profile;
    const application = nextDesks.find((row) => row.program === program);
    const fallback = emptyPartnerProfile('signed-in', program);
    if (application?.regions && !loaded?.regions) fallback.regions = application.regions;
    if (application?.capacity_summary && !loaded?.capacity_summary) {
      fallback.capacity_summary = application.capacity_summary;
    }
    if (!profileRes.ok && profileRes.status !== 404) {
      setProfile(null);
      setLoadError((profileJson as { error?: string }).error || 'Program profile could not be loaded');
      return;
    }
    setProfile(loaded || fallback);
    if (!profileRes.ok && profileRes.status !== 401) {
      setMsg((profileJson as { error?: string }).error || 'Profile desk is not ready yet');
    }
  }, [program]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => `${item.title} ${item.body} ${item.kind} ${item.status}`.toLowerCase().includes(q));
  }, [items, query]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setBusy(true);
    setMsg('');
    const res = await fetch('/api/portal/partner-profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...profile, program }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Profile was not saved');
      return;
    }
    setProfile((json as { data?: { profile?: PartnerProgramProfile } }).data?.profile || profile);
    setMsg('Program profile saved. This does not attach nodes or start unsupervised delivery.');
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    const res = await fetch('/api/portal/partner-ops', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ program, kind, title, body, region }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Could not open the work item');
      return;
    }
    setTitle('');
    setBody('');
    setRegion('');
    setMsg('Work item opened. Staff review it from Partners & resellers.');
    await load();
  }

  async function setStatus(id: string, status: string) {
    setBusy(true);
    const res = await fetch('/api/portal/partner-ops', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Update failed');
      return;
    }
    await load();
  }

  function field(
    key: keyof PartnerProgramProfile,
    label: string,
    multiline = false
  ) {
    if (!profile) return null;
    const value = String(profile[key] ?? '');
    return (
      <label className="block text-sm space-y-1">
        <span className="text-muted-foreground">{label}</span>
        {multiline ? (
          <textarea
            className="w-full rounded border border-border bg-background px-3 py-2"
            rows={3}
            value={value}
            disabled={!deskOpen}
            onChange={(e) => setProfile({ ...profile, [key]: e.target.value })}
          />
        ) : (
          <input
            className="w-full rounded border border-border bg-background px-3 py-2"
            value={value}
            disabled={!deskOpen}
            onChange={(e) => setProfile({ ...profile, [key]: e.target.value })}
          />
        )}
      </label>
    );
  }

  const selected = items.find((item) => item.id === selectedId) || null;

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold">{catalog?.name || 'Partner desk'}</h1>
        <p className="text-sm text-muted-foreground mt-2">{catalog?.summary}</p>
        <p className="text-xs text-muted-foreground mt-2 space-x-2">
          <Link href="/portal/partners" className="text-signal underline">
            Programs
          </Link>
          <span>·</span>
          <Link href="/portal/partners/ops" className="text-signal underline">
            Operations hub
          </Link>
          <span>·</span>
          <Link href="/portal/partners/settings" className="text-signal underline">
            Settings
          </Link>
          <span>·</span>
          <Link href="/portal/deal-room" className="text-signal underline">
            Deal rooms
          </Link>
        </p>
      </div>

      {loadError && <p className="text-sm text-red-400">{loadError}</p>}
      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}

      <section className="rounded border border-border p-4 space-y-2">
        <h2 className="text-sm font-semibold">Program status</h2>
        <p className="text-sm">
          {partnerDeskStatusCopy({
            program,
            applied: Boolean(application),
            status: application?.status,
            deskOpen,
          })}
        </p>
        {application && (
          <p className="text-xs text-muted-foreground">
            {application.company_name} · {application.status}
            {application.regions ? ` · ${application.regions}` : ''}
          </p>
        )}
        {application?.review_note && (
          <p className="text-xs text-muted-foreground">Staff note: {application.review_note}</p>
        )}
        {application?.capacity_summary && (
          <p className="text-sm text-muted-foreground">{application.capacity_summary}</p>
        )}
        {!application && (
          <Link href="/portal/partners" className="text-sm text-signal underline">
            Apply for this program
          </Link>
        )}
        {program === 'reseller' && deskOpen && (
          <Link href="/reseller/" className="text-sm text-signal underline">
            Open reseller office
          </Link>
        )}
      </section>

      <form onSubmit={saveProfile} className="rounded border border-border p-4 space-y-3">
        <h2 className="text-sm font-semibold">
          {program === 'infra' ? 'Capacity and operations profile' : program === 'delivery' ? 'Delivery profile' : 'Reseller operations profile'}
        </h2>
        <p className="text-xs text-muted-foreground">
          Staff read this profile with work items. Saving it does not list capacity on a public marketplace or send a payout.
        </p>
        {field('regions', 'Regions')}
        {program === 'infra' && field('capacity_summary', 'Documented capacity', true)}
        {program === 'infra' && field('facilities_note', 'Facilities / power / network notes', true)}
        {program === 'infra' && field('noc_contact', 'NOC contact')}
        {program === 'delivery' && field('named_leads', 'Named delivery leads')}
        {program === 'delivery' && field('security_contact', 'Security contact')}
        {program === 'delivery' && field('delivery_scope', 'Scoped delivery the firm can take', true)}
        {field('escalation_email', 'Escalation email')}
        {field('timezone', 'Timezone')}
        <button
          type="submit"
          disabled={busy || !deskOpen}
          className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
        >
          Save profile
        </button>
      </form>

      <form onSubmit={submit} className="rounded border border-border p-4 space-y-3">
        <h2 className="text-sm font-semibold">Open a work item</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as typeof kind)}
            className="rounded border border-border bg-background px-3 py-2 text-sm"
            disabled={!deskOpen}
          >
            {kinds.map((k) => (
              <option key={k} value={k}>
                {k.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          <input
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            placeholder="Region (optional)"
            className="rounded border border-border bg-background px-3 py-2 text-sm"
            disabled={!deskOpen}
          />
        </div>
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title"
          className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
          disabled={!deskOpen}
        />
        <textarea
          required
          minLength={12}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={
            program === 'infra'
              ? 'Capacity change, incident, or escalation staff need to review'
              : 'Scoped work, customer handoff, or escalation staff need to review'
          }
          rows={4}
          className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
          disabled={!deskOpen}
        />
        <button
          type="submit"
          disabled={busy || !deskOpen}
          className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
        >
          Submit to staff
        </button>
      </form>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Work items</h2>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search items"
            className="rounded border border-border bg-background px-3 py-1.5 text-sm"
          />
        </div>
        {visible.length === 0 ? (
          <p className="text-sm text-muted-foreground">No work items yet.</p>
        ) : (
          <ul className="space-y-2">
            {visible.map((item) => (
              <li key={item.id} className="rounded border border-border p-4 space-y-2">
                <button type="button" className="text-sm font-semibold underline" onClick={() => setSelectedId(item.id)}>
                  {item.title}
                </button>
                <p className="text-xs text-muted-foreground">
                  {String(item.kind).replace(/_/g, ' ')} · {item.status}
                  {item.region ? ` · ${item.region}` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
        {selected && (
          <div className="rounded border border-border p-4 space-y-2">
            <div className="flex justify-between gap-2">
              <h3 className="text-sm font-medium">{selected.title}</h3>
              <button type="button" className="text-xs underline" onClick={() => setSelectedId('')}>
                Close
              </button>
            </div>
            <p className="text-sm">{selected.body}</p>
            {selected.staff_note && <p className="text-xs text-muted-foreground">Staff note: {selected.staff_note}</p>}
            <div className="flex flex-wrap gap-2">
              {selected.status !== 'waiting' && (
                <button type="button" disabled={busy} onClick={() => void setStatus(selected.id, 'waiting')} className="text-xs rounded border border-border px-2 py-1">
                  Mark waiting
                </button>
              )}
              {selected.status !== 'closed' && (
                <button type="button" disabled={busy} onClick={() => void setStatus(selected.id, 'closed')} className="text-xs rounded border border-border px-2 py-1">
                  Close
                </button>
              )}
              {selected.status === 'closed' && (
                <button type="button" disabled={busy} onClick={() => void setStatus(selected.id, 'open')} className="text-xs rounded border border-border px-2 py-1">
                  Reopen
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
