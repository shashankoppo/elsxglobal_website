'use client';

import { useState } from 'react';

type Stage = { id: string; title: string; happens: string; staffDo: string; href?: string };
type Journey = { id: string; title: string; summary: string; stages: Stage[] };
type Position = { journeyId: string; stageId: string; detail: string };
type EventRow = { id: string; stage: string; actor: string; note: string | null; created_at: string };

export default function AdminLifecyclePage() {
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const [email, setEmail] = useState('');
  const [userId, setUserId] = useState('');
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [can, setCan] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState('');
  const [stage, setStage] = useState('support_handoff');

  async function lookup(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    const res = await fetch(`/api/admin/lifecycle?q=${encodeURIComponent(q.trim())}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(json.error || 'Lookup failed');
      setJourneys([]);
      return;
    }
    setEmail(json.email || '');
    setUserId(json.userId || '');
    setJourneys(json.journeys || []);
    setPositions(json.positions || []);
    setEvents(json.events || []);
    setCan(json.canRecord || {});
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
      const again = await fetch(`/api/admin/lifecycle?q=${encodeURIComponent(userId)}`);
      const body = await again.json().catch(() => ({}));
      if (again.ok) setEvents(body.events || []);
    }
  }

  return (
    <div className="p-6 max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Customer lifecycle</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Look up one account and see purchase, reseller, partner, support, and offboarding together. Recording a note does not terminate a service.
        </p>
      </div>
      <form onSubmit={lookup} className="flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Email or user id" className="flex-1 rounded border border-border bg-background px-3 py-2 text-sm" />
        <button type="submit" className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black">Look up</button>
      </form>
      {msg && <p className="text-sm">{msg}</p>}
      {userId && (
        <p className="text-xs font-mono">{email} · {userId}</p>
      )}
      {journeys.map((journey) => {
        const position = positions.find((p) => p.journeyId === journey.id);
        const current = journey.stages.find((s) => s.id === position?.stageId);
        return (
          <section key={journey.id} className="rounded border border-border p-4 space-y-1">
            <h2 className="text-sm font-semibold">{journey.title} · {current?.title || 'Unknown'}</h2>
            <p className="text-sm">{position?.detail}</p>
            <p className="text-xs text-muted-foreground">{current?.happens}</p>
            <p className="text-xs text-muted-foreground">Staff: {current?.staffDo}</p>
          </section>
        );
      })}
      {userId && (
        <form onSubmit={record} className="rounded border border-border p-4 space-y-2">
          <h2 className="text-sm font-semibold">Staff note</h2>
          <select value={stage} onChange={(e) => setStage(e.target.value)} className="rounded border border-border bg-background px-3 py-2 text-sm">
            <option value="support_handoff" disabled={!can.support_handoff}>Support handoff</option>
            <option value="offboard_confirmed" disabled={!can.offboard_confirmed}>Confirm offboard request</option>
            <option value="offboard_closed" disabled={!can.offboard_closed}>Mark offboarding closed</option>
          </select>
          <textarea required minLength={8} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What you checked and what remains" className="w-full rounded border border-border bg-background px-3 py-2 text-sm" />
          <button type="submit" className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black">Save note</button>
        </form>
      )}
      {events.length > 0 && (
        <section className="space-y-1">
          <h2 className="text-sm font-semibold">Notes</h2>
          {events.map((event) => (
            <p key={event.id} className="text-xs font-mono">{event.created_at} · {event.actor} · {event.stage} · {event.note || ''}</p>
          ))}
        </section>
      )}
    </div>
  );
}
