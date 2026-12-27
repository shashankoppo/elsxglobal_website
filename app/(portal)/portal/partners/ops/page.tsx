'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { kindsForProgram, type PartnerOpsItem } from '@/lib/partners/ops';
import { PARTNER_PROGRAMS, type PartnerProgramId } from '@/lib/partners/programs';
import { partnerDeskStatusCopy } from '@/lib/partners/profile';

type DeskRow = {
  id: string;
  program: string;
  company_name: string;
  status: string;
  review_note: string | null;
  deskOpen: boolean;
};

function deskHref(program: PartnerProgramId): string {
  if (program === 'infra') return '/portal/partners/infra';
  if (program === 'delivery') return '/portal/partners/delivery';
  return '/reseller/';
}

export default function PartnerOpsPage() {
  const [desks, setDesks] = useState<DeskRow[]>([]);
  const [items, setItems] = useState<PartnerOpsItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [program, setProgram] = useState<PartnerProgramId>('infra');
  const [kind, setKind] = useState('capacity_update');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [region, setRegion] = useState('');
  const [query, setQuery] = useState('');
  const [programTouched, setProgramTouched] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/portal/partner-ops');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setLoadError((json as { error?: string }).error || 'Unable to load operations desk');
      return;
    }
    setLoadError(null);
    const data = (json as { data?: { desks?: DeskRow[]; items?: PartnerOpsItem[]; openPrograms?: PartnerProgramId[] } }).data;
    setDesks(data?.desks || []);
    setItems(data?.items || []);
    const firstOpen = data?.openPrograms?.[0];
    if (firstOpen && !programTouched) setProgram(firstOpen);
  }, [programTouched]);

  useEffect(() => {
    void load();
  }, [load]);

  const latestByProgram = useMemo(() => {
    const map = new Map<string, DeskRow>();
    for (const row of desks) {
      if (!map.has(row.program)) map.set(row.program, row);
    }
    return map;
  }, [desks]);

  const openPrograms = useMemo(
    () => new Set(desks.filter((d) => d.deskOpen).map((d) => d.program)),
    [desks]
  );
  const kinds = kindsForProgram(program);
  const visible = items.filter((item) => {
    const hay = `${item.title} ${item.body} ${item.program} ${item.kind} ${item.status}`.toLowerCase();
    return hay.includes(query.trim().toLowerCase());
  });

  useEffect(() => {
    if (!kinds.includes(kind as (typeof kinds)[number])) {
      setKind(kinds[0]);
    }
  }, [kind, kinds]);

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

  async function saveEdit(id: string) {
    setBusy(true);
    const res = await fetch('/api/portal/partner-ops', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, title: editTitle, body: editBody }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Update failed');
      return;
    }
    setEditingId('');
    await load();
  }

  async function removeItem(id: string) {
    setBusy(true);
    const res = await fetch('/api/portal/partner-ops', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Delete failed');
      return;
    }
    await load();
  }

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold">Partner operations</h1>
        <p className="text-sm text-muted-foreground mt-2">
          Each program has its own desk after staff review. Approval does not attach a public node
          catalog or start unsupervised delivery.
        </p>
        <p className="text-xs text-muted-foreground mt-2 space-x-2">
          <Link href="/portal/partners" className="text-signal underline">
            Programs
          </Link>
          <span>·</span>
          <Link href="/portal/partners/infra" className="text-signal underline">
            Infrastructure desk
          </Link>
          <span>·</span>
          <Link href="/portal/partners/delivery" className="text-signal underline">
            Delivery desk
          </Link>
          <span>·</span>
          <Link href="/portal/partners/settings" className="text-signal underline">
            Settings
          </Link>
          <span>·</span>
          <Link href="/reseller/" className="text-signal underline">
            Reseller office
          </Link>
        </p>
      </div>

      {loadError && <p className="text-sm text-red-400">{loadError}</p>}
      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}

      <section className="grid gap-3 sm:grid-cols-3">
        {PARTNER_PROGRAMS.map((p) => {
          const row = latestByProgram.get(p.id);
          const open = Boolean(row?.deskOpen);
          return (
            <article key={p.id} className="rounded border border-border p-4 space-y-2">
              <h2 className="text-sm font-semibold">{p.name}</h2>
              <p className="text-xs text-muted-foreground">
                {partnerDeskStatusCopy({
                  program: p.id,
                  applied: Boolean(row),
                  status: row?.status,
                  deskOpen: open,
                })}
              </p>
              {open ? (
                <Link href={deskHref(p.id)} className="text-xs text-signal underline">
                  Open {p.name.toLowerCase()}
                </Link>
              ) : (
                <Link href="/portal/partners" className="text-xs text-signal underline">
                  {row ? 'View application' : 'Apply'}
                </Link>
              )}
            </article>
          );
        })}
      </section>

      <form onSubmit={submit} className="rounded border border-border p-4 space-y-3">
        <h2 className="text-sm font-semibold">Open a work item</h2>
        <div className="grid gap-2 sm:grid-cols-3">
          <select
            value={program}
            onChange={(e) => {
              setProgramTouched(true);
              setProgram(e.target.value as PartnerProgramId);
            }}
            className="rounded border border-border bg-background px-3 py-2 text-sm"
          >
            {PARTNER_PROGRAMS.map((p) => (
              <option key={p.id} value={p.id} disabled={!openPrograms.has(p.id)}>
                {p.name}
              </option>
            ))}
          </select>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            className="rounded border border-border bg-background px-3 py-2 text-sm"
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
          />
        </div>
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title"
          className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <textarea
          required
          minLength={12}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="What staff need to review, deliver, or escalate"
          rows={4}
          className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={busy || !openPrograms.has(program)}
          className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
        >
          Submit to staff
        </button>
      </form>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Your work items</h2>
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
                <div className="flex flex-wrap justify-between gap-2">
                  <strong className="text-sm">{item.title}</strong>
                  <span className="font-mono text-xs uppercase">{item.status}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {item.program} · {String(item.kind).replace(/_/g, ' ')}
                  {item.region ? ` · ${item.region}` : ''}
                </p>
                {editingId === item.id ? (
                  <div className="space-y-2">
                    <input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
                    />
                    <textarea
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      rows={3}
                      className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={busy} onClick={() => void saveEdit(item.id)} className="text-xs rounded border border-border px-2 py-1">
                        Save
                      </button>
                      <button type="button" disabled={busy} onClick={() => setEditingId('')} className="text-xs rounded border border-border px-2 py-1">
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm">{item.body}</p>
                )}
                {item.staff_note && <p className="text-xs text-muted-foreground">Staff note: {item.staff_note}</p>}
                <div className="flex flex-wrap gap-2">
                  {editingId !== item.id && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setEditingId(item.id);
                        setEditTitle(item.title);
                        setEditBody(item.body);
                      }}
                      className="text-xs rounded border border-border px-2 py-1"
                    >
                      Edit
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void removeItem(item.id)}
                    className="text-xs rounded border border-border px-2 py-1"
                  >
                    Delete
                  </button>
                  {item.status !== 'waiting' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void setStatus(item.id, 'waiting')}
                      className="text-xs rounded border border-border px-2 py-1"
                    >
                      Mark waiting
                    </button>
                  )}
                  {item.status !== 'closed' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void setStatus(item.id, 'closed')}
                      className="text-xs rounded border border-border px-2 py-1"
                    >
                      Close
                    </button>
                  )}
                  {item.status === 'closed' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void setStatus(item.id, 'open')}
                      className="text-xs rounded border border-border px-2 py-1"
                    >
                      Reopen
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
