'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Database, Plus, Search, X } from 'lucide-react';

interface DatabaseRow {
  id: string;
  name: string;
  status: string;
  host: string;
  region: string;
}

export default function DatabaseManagementPage() {
  const [databases, setDatabases] = useState<DatabaseRow[]>([]);
  const [selectedDb, setSelectedDb] = useState<DatabaseRow | null>(null);
  const [search, setSearch] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newDbName, setNewDbName] = useState('');
  const [notice, setNotice] = useState('No query runner is attached. Results are not published.');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const res = await fetch('/api/cloud/managed-db');
    const body = await res.json().catch(() => ({}));
    const payload = body.data || body;
    const list = Array.isArray(payload.projects) ? payload.projects : [];
    setDatabases(list.map((row: { id: string; name: string; status: string; dbHost?: string; region?: string }) => ({
      id: row.id,
      name: row.name,
      status: row.status,
      host: row.dbHost || 'Host not returned',
      region: row.region || 'Not published',
    })));
  };

  useEffect(() => {
    load().catch(() => setDatabases([]));
  }, []);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (!newDbName.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/cloud/managed-db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newDbName.trim(), region: 'ap-south-1', plan: 'pro' }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message = typeof body.error === 'string' ? body.error : body.error?.message;
        setNotice(message || 'The database was not created.');
        return;
      }
      setShowCreateModal(false);
      setNewDbName('');
      setNotice('If the provider accepted the request, the record is listed. Metrics are not published.');
      await load();
    } finally {
      setBusy(false);
    }
  };

  const filtered = databases.filter((db) => db.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-hairline">
        <div>
          <h1 className="text-2xl font-bold text-text-primary-v4 flex items-center gap-2.5">
            <Database className="h-6 w-6 text-signal" /> Managed databases
          </h1>
          <p className="text-xs text-text-secondary-v4 mt-1">
            A row appears after the provider records it. Replica counts and query timings are not published.
          </p>
        </div>
        <button onClick={() => setShowCreateModal(true)} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-btn v4-btn-primary text-xs font-semibold">
          <Plus className="h-4 w-4" /> Request database
        </button>
      </div>

      <div className="relative max-w-sm">
        <Search className="h-3.5 w-3.5 text-text-muted-v4 absolute left-3 top-1/2 -translate-y-1/2" />
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search databases" className="w-full bg-ink-surface-2 border border-hairline rounded-xl pl-9 pr-3 py-2 text-xs" />
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-text-muted-v4">No databases are recorded for this account.</p>
      ) : (
        <ul className="space-y-2">
          {filtered.map((db) => (
            <li key={db.id}>
              <button type="button" onClick={() => setSelectedDb(db)} className="w-full text-left p-4 rounded-2xl border border-hairline bg-ink-surface">
                <span className="font-mono text-sm text-text-primary-v4">{db.name}</span>
                <span className="block text-xs text-text-muted-v4 mt-1">{db.status} · {db.host} · {db.region}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="rounded-2xl border border-hairline p-4 text-sm text-text-secondary-v4">
        {selectedDb ? `${selectedDb.name}: ${notice}` : notice}
        <p className="mt-2 text-xs">SQL from this screen is not executed.</p>
      </div>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form onSubmit={handleCreate} className="max-w-md w-full rounded-3xl border border-hairline bg-ink-surface p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-text-primary-v4">Request a database</h2>
              <button type="button" onClick={() => setShowCreateModal(false)} aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <p className="text-xs text-text-muted-v4">The provider must accept the project. A failed request is not added to the list.</p>
            <input required value={newDbName} onChange={(event) => setNewDbName(event.target.value)} placeholder="Database name" className="w-full rounded-xl border border-hairline bg-ink px-3 py-2 text-sm" />
            <div className="flex justify-end gap-2">
              <Link href="/vaulthost/pricing" className="px-3 py-2 text-xs text-signal">View plans</Link>
              <button disabled={busy} className="rounded-btn v4-btn-primary px-3 py-2 text-xs font-semibold" type="submit">{busy ? 'Requesting…' : 'Request'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
