'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Globe } from 'lucide-react';

interface DnsRecord {
  id: string;
  type: string;
  name: string;
  content: string;
  ttl?: number;
}

function messageFrom(body: { error?: { message?: string } | string }, fallback: string) {
  if (!body) return fallback;
  if (typeof body.error === 'string') return body.error;
  return body.error?.message || fallback;
}

export function DnsTab({ showToast }: { showToast: (type: 'success' | 'error', msg: string) => void }) {
  const [records, setRecords] = useState<DnsRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [type, setType] = useState('A');
  const [name, setName] = useState('');
  const [content, setContent] = useState('');

  const load = async () => {
    try {
      const res = await fetch('/api/cloud/dns');
      const body = await res.json();
      const payload = body.data || body;
      setRecords(Array.isArray(payload.records) ? payload.records : []);
    } catch {
      setRecords([]);
    } finally {
      setLoaded(true);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const addRecord = async (event: FormEvent) => {
    event.preventDefault();
    if (!content.trim()) return;
    const res = await fetch('/api/cloud/dns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_record',
        record: { type, name: name.trim() || '@', content: content.trim(), ttl: 300, proxied: false },
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast('error', messageFrom(body, 'The record was not saved.'));
      return;
    }
    showToast('success', 'Record request finished. It is live only when PowerDNS accepted it.');
    setName('');
    setContent('');
    load();
  };

  const purge = async () => {
    const res = await fetch('/api/cloud/dns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'purge_cache', zone: name || 'all', type: 'Everything', target: 'all' }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast('error', messageFrom(body, 'Cache was not purged. PowerDNS is not configured.'));
      return;
    }
    showToast('success', 'PowerDNS accepted the rectify request. Latency was not measured.');
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-border/50">
        <h1 className="text-xl font-semibold tracking-tight">DNS</h1>
        <p className="text-[13px] text-muted-foreground mt-1">
          Carrier latency, uptime, and anycast peer tables are not published. Records below come from the account database.
        </p>
      </div>

      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center gap-2 mb-2">
          <Globe className="h-4 w-4" />
          <h2 className="text-sm font-semibold">Saved records</h2>
        </div>
        {loaded && records.length === 0 && (
          <p className="text-sm text-muted-foreground">No DNS records are saved for this account.</p>
        )}
        <ul className="mt-3 space-y-2">
          {records.map((record) => (
            <li key={record.id} className="rounded-lg border border-border px-3 py-2 text-sm font-mono">
              {record.type} {record.name} {record.content}
            </li>
          ))}
        </ul>
        <form onSubmit={addRecord} className="mt-4 grid gap-2 sm:grid-cols-4">
          <select value={type} onChange={(event) => setType(event.target.value)} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm">
            {['A', 'AAAA', 'CNAME', 'TXT', 'MX'].map((item) => <option key={item}>{item}</option>)}
          </select>
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Name" className="rounded-md border border-border bg-background px-2 py-1.5 text-sm" />
          <input value={content} onChange={(event) => setContent(event.target.value)} placeholder="Content" className="rounded-md border border-border bg-background px-2 py-1.5 text-sm sm:col-span-2" />
          <button type="submit" className="rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background">Save record</button>
          <button type="button" onClick={purge} className="rounded-md border border-border px-3 py-1.5 text-xs font-medium">
            Rectify via PowerDNS
          </button>
        </form>
      </section>
    </div>
  );
}
