'use client';

import { useEffect, useState } from 'react';

type Seat = { id: string; user_id: string; role: string; created_at: string };

export default function CompanySeatsPage() {
  const [seats, setSeats] = useState<Seat[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('viewer');
  const [msg, setMsg] = useState('');

  async function load() {
    const res = await fetch('/api/portal/company');
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error || 'Could not load seats');
      return;
    }
    setSeats(json.seats || []);
  }

  useEffect(() => { load(); }, []);

  async function addSeat(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/portal/company', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, role }),
    });
    const json = await res.json().catch(() => ({}));
    setMsg(json.message || json.error || 'Could not save the seat');
    if (res.ok) {
      setEmail('');
      load();
    }
  }

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-2xl font-semibold">Company seats</h1>
      <p className="text-sm text-muted-foreground">
        Add a person who already has a portal login. They share this account. They do not get a second invoice.
      </p>
      <form onSubmit={addSeat} className="flex flex-wrap gap-2">
        <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Their portal email" className="rounded border border-border bg-background px-3 py-2 text-sm" />
        <select value={role} onChange={(e) => setRole(e.target.value)} className="rounded border border-border bg-background px-3 py-2 text-sm">
          <option value="viewer">viewer</option>
          <option value="billing">billing</option>
          <option value="operator">operator</option>
        </select>
        <button className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black" type="submit">Add seat</button>
      </form>
      {msg && <p className="text-sm">{msg}</p>}
      {seats.map((seat) => (
        <p key={seat.id} className="text-xs font-mono">{seat.user_id} · {seat.role}</p>
      ))}
      {seats.length === 0 && <p className="text-sm text-muted-foreground">No extra seats.</p>}
    </div>
  );
}
