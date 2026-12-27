'use client';

import { useState } from 'react';
import { adminFetch } from './admin-fetch';

type Hit = { id: string; email?: string | null };

export function AdminUserPicker({
  value,
  onChange,
  placeholder = 'Find customer by email or UUID',
}: {
  value: string;
  onChange: (userId: string, email?: string | null) => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [msg, setMsg] = useState('');

  async function search(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setMsg('');
    const res = await adminFetch('global-search', { query: q });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setHits([]);
      setMsg((json as { error?: string }).error || 'Search failed');
      return;
    }
    const users = ((json as { users?: Hit[] }).users || []).filter((row) => row.id);
    setHits(users);
    if (users.length === 1) onChange(users[0].id, users[0].email);
    if (!users.length) setMsg('No matching portal user');
  }

  return (
    <div className="space-y-2">
      <form onSubmit={(e) => void search(e)} className="flex flex-wrap gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className="min-w-[16rem] flex-1 rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <button type="submit" className="rounded border border-border px-3 py-2 text-sm">
          Search
        </button>
      </form>
      {value ? <p className="font-mono text-[11px] text-muted-foreground">Selected {value}</p> : null}
      {msg ? <p className="text-xs text-muted-foreground">{msg}</p> : null}
      {hits.length > 1 ? (
        <ul className="divide-y divide-border rounded border border-border text-xs">
          {hits.map((hit) => (
            <li key={hit.id}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left hover:bg-muted/40"
                onClick={() => onChange(hit.id, hit.email)}
              >
                {hit.email || 'no email'} · {hit.id}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
