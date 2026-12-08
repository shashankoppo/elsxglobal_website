'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type Stage = {
  id: string;
  title: string;
  owner: string;
  happens: string;
  youDo: string;
  staffDo: string;
  href?: string;
};
type Journey = { id: string; title: string; summary: string; stages: Stage[] };
type Position = { journeyId: string; stageId: string; detail: string };
type EventRow = { id: string; journey: string; stage: string; actor: string; note: string | null; created_at: string };

export default function LifecyclePage() {
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [sending, setSending] = useState(false);

  async function load() {
    const res = await fetch('/api/portal/lifecycle');
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Could not load your account journey');
      return;
    }
    setEmail(json.email || '');
    setJourneys(json.journeys || []);
    setPositions(json.positions || []);
    setEvents(json.events || []);
  }

  useEffect(() => { load(); }, []);

  async function requestOffboard(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setMsg('');
    const res = await fetch('/api/portal/lifecycle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'request_offboard', note }),
    });
    const json = await res.json().catch(() => ({}));
    setMsg(json.message || json.error || 'Request failed');
    setSending(false);
    if (res.ok) {
      setNote('');
      load();
    }
  }

  if (error) return <p className="text-sm text-red-400">{error}</p>;
  if (!journeys.length) return <p className="text-sm text-muted-foreground">Loading your account journey…</p>;

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Account journey</h1>
        <p className="text-sm text-muted-foreground mt-2">
          {email}. Each track is where this account actually is. A highlighted step is current. Later steps are what happens next, and none of them delete a server on their own.
        </p>
      </div>
      {journeys.map((journey) => {
        const position = positions.find((p) => p.journeyId === journey.id);
        return (
          <section key={journey.id} className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold">{journey.title}</h2>
              <p className="text-sm text-muted-foreground">{journey.summary}</p>
              {position && <p className="text-sm mt-1">{position.detail}</p>}
            </div>
            <ol className="space-y-3">
              {journey.stages.map((stage, index) => {
                const current = position?.stageId === stage.id;
                return (
                  <li key={stage.id} className={`rounded border p-4 space-y-1 ${current ? 'border-signal' : 'border-border'}`}>
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-sm font-semibold">{index + 1}. {stage.title}</h3>
                      <span className="text-xs text-muted-foreground">{current ? 'Current' : stage.owner}</span>
                    </div>
                    <p className="text-sm">{stage.happens}</p>
                    <p className="text-xs text-muted-foreground">You: {stage.youDo}</p>
                    <p className="text-xs text-muted-foreground">Staff: {stage.staffDo}</p>
                    {stage.href && <Link href={stage.href} className="text-xs text-signal">{stage.href}</Link>}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
      <form onSubmit={requestOffboard} className="rounded border border-border p-4 space-y-3">
        <h2 className="text-sm font-semibold">Request offboarding</h2>
        <p className="text-xs text-muted-foreground">
          This stores a request on your account. The service keeps running until staff terminates it. Invoices stay available.
        </p>
        <textarea
          required
          minLength={10}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Which service should end, and the last day you need it"
          className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <button type="submit" disabled={sending} className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black">
          {sending ? 'Saving…' : 'Submit offboard request'}
        </button>
        {msg && <p className="text-sm">{msg}</p>}
      </form>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Recorded notes</h2>
        {events.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
        {events.map((event) => (
          <p key={event.id} className="text-xs font-mono">
            {event.created_at} · {event.actor} · {event.stage} · {event.note || ''}
          </p>
        ))}
      </section>
    </div>
  );
}
