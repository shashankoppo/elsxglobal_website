'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useCallback, useEffect, useState } from 'react';

type Stage = { id: string; title: string; happens: string; staffDo: string; href?: string };
type Journey = { id: string; title: string; summary: string; stages: Stage[] };
type Position = { journeyId: string; stageId: string; detail: string };
type EventRow = { id: string; stage: string; actor: string; note: string | null; created_at: string };
type DirectoryRow = {
  id: string;
  email: string;
  created_at: string | null;
  last_sign_in_at: string | null;
  orders: number;
  active_services: number;
};

export default function AdminLifecyclePage() {
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const [email, setEmail] = useState('');
  const [userId, setUserId] = useState('');
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [directory, setDirectory] = useState<DirectoryRow[]>([]);
  const [can, setCan] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState('');
  const [stage, setStage] = useState('support_handoff');
  const [loadingDir, setLoadingDir] = useState(true);

  const loadDirectory = useCallback(async () => {
    setLoadingDir(true);
    const res = await fetch('/api/admin/lifecycle');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(json.error || 'Could not load recent accounts');
      setDirectory([]);
    } else {
      setDirectory(json.directory || []);
      if (!journeys.length && json.journeys) setJourneys(json.journeys);
    }
    setLoadingDir(false);
  }, [journeys.length]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  async function applyLookup(query: string) {
    setMsg('');
    const res = await fetch(`/api/admin/lifecycle?q=${encodeURIComponent(query.trim())}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(json.error || 'Lookup failed');
      setJourneys([]);
      setPositions([]);
      setEvents([]);
      setUserId('');
      setEmail('');
      return;
    }
    setEmail(json.email || '');
    setUserId(json.userId || '');
    setJourneys(json.journeys || []);
    setPositions(json.positions || []);
    setEvents(json.events || []);
    setCan(json.canRecord || {});
    setQ(json.email || query);
  }

  async function lookup(e: React.FormEvent) {
    e.preventDefault();
    await applyLookup(q);
  }

  async function record(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/lifecycle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, stage, note }),
    });
    const json = await res.json().catch(() => ({}));
    setMsg(json.message || json.error || 'Save failed');
    if (res.ok) {
      setNote('');
      await applyLookup(userId);
    }
  }

  const deskLifecycle = useAutoDesk(directory, 'lifecycle', { source: directory });
  const deskLifecycleEvents = useAutoDesk(events, 'lifecycle-events', { source: events, local: true });
  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Customer lifecycle</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Browse recent accounts or look up one email. Purchase, reseller, partner, support, and offboarding stages
          show together. Recording a note does not terminate a service.
        </p>
      </div>

      <form onSubmit={lookup} className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Email or user id"
          className="flex-1 rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <button type="submit" className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black">
          Look up
        </button>
      </form>
      {msg && <p className="text-sm">{msg}</p>}

      {!userId && (
        <section className="rounded border border-border overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border/60">
            <h2 className="text-sm font-semibold">Recent accounts</h2>
            <button
              type="button"
              onClick={() => void loadDirectory()}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Refresh
            </button>
          </div>
          {loadingDir ? (
            <p className="p-4 text-sm text-muted-foreground">Loading…</p>
          ) : directory.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No auth.users rows found yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <AutoToolbar desk={deskLifecycle} />
              <table className="w-full text-left text-[12px]">
                <thead>
                  <tr className="border-b border-border/50 text-[10px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-4 py-2 font-medium">Email</th>
                    <th className="px-4 py-2 font-medium">Joined</th>
                    <th className="px-4 py-2 font-medium text-right">Orders</th>
                    <th className="px-4 py-2 font-medium text-right">Active</th>
                    <th className="px-4 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody>
                  {deskLifecycle.visible.map((row) => (
                    <tr key={row.id} className="border-b border-border/30 last:border-0">
                      <td className="px-4 py-2.5 font-medium">{row.email || '—'}</td>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        {row.created_at ? new Date(row.created_at).toLocaleDateString() : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">{row.orders}</td>
                      <td className="px-4 py-2.5 text-right">{row.active_services}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          className="text-signal underline"
                          onClick={() => void applyLookup(row.id)}
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <DeskPager desk={deskLifecycle} />
            </div>
          )}
        </section>
      )}

      {userId && (
        <p className="text-xs font-mono">
          {email} · {userId}{' '}
          <button
            type="button"
            className="ml-2 text-muted-foreground underline"
            onClick={() => {
              setUserId('');
              setEmail('');
              setPositions([]);
              setEvents([]);
              void loadDirectory();
            }}
          >
            Back to directory
          </button>
        </p>
      )}

      {journeys.map((journey) => {
        const position = positions.find((p) => p.journeyId === journey.id);
        const current = journey.stages.find((s) => s.id === position?.stageId);
        return (
          <section key={journey.id} className="rounded border border-border p-4 space-y-1">
            <h2 className="text-sm font-semibold">
              {journey.title} · {current?.title || 'Unknown'}
            </h2>
            <p className="text-sm">{position?.detail}</p>
            <p className="text-xs text-muted-foreground">{current?.happens}</p>
            <p className="text-xs text-muted-foreground">Staff: {current?.staffDo}</p>
          </section>
        );
      })}

      {userId && (
        <form onSubmit={record} className="rounded border border-border p-4 space-y-2">
          <h2 className="text-sm font-semibold">Staff note</h2>
          <select
            value={stage}
            onChange={(e) => setStage(e.target.value)}
            className="rounded border border-border bg-background px-3 py-2 text-sm"
          >
            <option value="support_handoff" disabled={!can.support_handoff}>
              Support handoff
            </option>
            <option value="offboard_confirmed" disabled={!can.offboard_confirmed}>
              Confirm offboard request
            </option>
            <option value="offboard_closed" disabled={!can.offboard_closed}>
              Mark offboarding closed
            </option>
          </select>
          <textarea
            required
            minLength={8}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What you checked and what remains"
            className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
          />
          <button type="submit" className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black">
            Save note
          </button>
        </form>
      )}

      {events.length > 0 && (
        <section className="space-y-1">
          <h2 className="text-sm font-semibold">Notes</h2>
          <AutoToolbar desk={deskLifecycleEvents}><a href="/admin/logs/?source=lifecycle&range=all" className="text-[12px] text-primary hover:underline">Full history in Logs</a></AutoToolbar>
          {deskLifecycleEvents.visible.map((event) => (
            <p key={event.id} className="text-xs font-mono">
              {event.created_at} · {event.actor} · {event.stage} · {event.note || ''}
            </p>
          ))}
          <DeskPager desk={deskLifecycleEvents} />
        </section>
      )}
    </div>
  );
}
