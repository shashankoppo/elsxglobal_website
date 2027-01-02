'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useCallback, useEffect, useMemo, useState } from 'react';

type Sop = {
  id: string;
  slug: string;
  title: string;
  category: string;
  audience: string;
  risk_tier: number;
  status: string;
  summary: string;
  kb_slug: string | null;
  connector_id: string | null;
  source: string;
  updated_at: string;
  steps?: Array<{
    step_order: number;
    title: string;
    body: string;
    action_hint: string | null;
    is_human_gate: boolean;
  }>;
  formats?: Array<{ format_key: string; label: string; mime: string; template_body: string }>;
};

export default function AdminSopsPage() {
  const [sops, setSops] = useState<Sop[]>([]);
  const [selected, setSelected] = useState<Sop | null>(null);
  const [filter, setFilter] = useState({ category: 'all', audience: 'all', q: '' });
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState({
    slug: '',
    title: '',
    category: 'ops',
    audience: 'staff',
    riskTier: 1,
    status: 'draft',
    summary: '',
    kbSlug: '',
    stepsText: '1. Title | Body text',
  });

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/platform/sops?status=all&audience=all&steps=1');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setSops([]);
      setMsg(json.error?.message || json.error || 'SOPs could not be loaded');
      setLoading(false);
      return;
    }
    setMsg('');
    const rows = json.data?.sops || json.sops || [];
    setSops(rows);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    return sops.filter((s) => {
      if (filter.category !== 'all' && s.category !== filter.category) return false;
      if (filter.audience !== 'all' && s.audience !== filter.audience) return false;
      if (filter.q) {
        const q = filter.q.toLowerCase();
        if (![s.title, s.slug, s.summary, s.category].join(' ').toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [sops, filter]);

  async function syncRegistry() {
    if (!window.confirm('Sync SOP registry seeds into the database?')) return;
    setMsg('');
    const res = await fetch('/api/platform/sops', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'sync_registry' }),
    });
    const json = await res.json();
    if (res.ok) {
      setMsg(`Synced ${json.data?.upserted ?? json.upserted ?? 0} registry SOPs`);
      load();
    } else {
      setMsg(json.error?.message || json.error || 'Sync failed');
    }
  }

  async function saveDraft(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    const steps = draft.stepsText
      .split('\n')
      .map((line, i) => {
        const [titlePart, ...rest] = line.split('|');
        const title = titlePart.replace(/^\d+\.\s*/, '').trim();
        const body = rest.join('|').trim() || title;
        return { order: i + 1, title: title || `Step ${i + 1}`, body, isHumanGate: /human|approve|staff/i.test(body) };
      })
      .filter((s) => s.title.length > 0);

    const res = await fetch('/api/platform/sops', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'upsert',
        slug: draft.slug,
        title: draft.title,
        category: draft.category,
        audience: draft.audience,
        riskTier: draft.riskTier,
        status: draft.status,
        summary: draft.summary,
        kbSlug: draft.kbSlug || null,
        steps,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setMsg('SOP saved');
      load();
    } else {
      setMsg(json.error?.message || json.error || 'Save failed');
    }
  }

  const deskSops = useAutoDesk(filtered, 'sops', { source: sops });
  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text-primary-v4">SOPs & runbooks</h1>
          <p className="text-xs text-text-secondary-v4 mt-1 max-w-2xl">
            Modular, API-first operating procedures synchronized with KB slugs, connector ids, and Action Gateway risk
            tiers. Registry seeds are SSOT; admin upserts are source=admin.
          </p>
        </div>
        <button
          type="button"
          onClick={syncRegistry}
          className="rounded bg-signal px-3 py-1.5 text-xs font-semibold text-black"
        >
          Sync registry → DB
        </button>
      </div>

      {msg && <p className="text-sm text-text-muted-v4">{msg}</p>}

      <div className="flex flex-wrap gap-2">
        <input
          value={filter.q}
          onChange={(e) => setFilter((f) => ({ ...f, q: e.target.value }))}
          placeholder="Search SOPs"
          className="rounded border border-hairline bg-ink px-3 py-1.5 text-xs"
        />
        <select
          value={filter.category}
          onChange={(e) => setFilter((f) => ({ ...f, category: e.target.value }))}
          className="rounded border border-hairline bg-ink px-2 py-1.5 text-xs"
        >
          <option value="all">All categories</option>
          {['ops', 'security', 'billing', 'reseller', 'fulfillment', 'incident', 'ai', 'connector', 'compliance'].map(
            (c) => (
              <option key={c} value={c}>
                {c}
              </option>
            )
          )}
        </select>
        <select
          value={filter.audience}
          onChange={(e) => setFilter((f) => ({ ...f, audience: e.target.value }))}
          className="rounded border border-hairline bg-ink px-2 py-1.5 text-xs"
        >
          <option value="all">All audiences</option>
          {['staff', 'reseller', 'customer', 'partner', 'public'].map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-lg border border-hairline overflow-x-auto">
          <AutoToolbar desk={deskSops} noSearch />
          <table className="w-full text-left text-xs">
            <thead className="bg-ink-surface text-text-muted-v4 border-b border-hairline">
              <tr>
                <th className="px-3 py-2">Title</th>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Audience</th>
                <th className="px-3 py-2">Tier</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">KB / Connector</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {loading && (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-text-muted-v4">
                    Loading…
                  </td>
                </tr>
              )}
              {deskSops.visible.map((s) => (
                <tr
                  key={s.id}
                  className={`cursor-pointer hover:bg-ink-surface/50 ${selected?.id === s.id ? 'bg-ink-surface/70' : ''}`}
                  onClick={() => setSelected(s)}
                >
                  <td className="px-3 py-2">
                    <div className="font-semibold text-text-primary-v4">{s.title}</div>
                    <div className="font-mono text-[10px] text-text-muted-v4">{s.slug}</div>
                  </td>
                  <td className="px-3 py-2 font-mono">{s.category}</td>
                  <td className="px-3 py-2">{s.audience}</td>
                  <td className="px-3 py-2">{s.risk_tier}</td>
                  <td className="px-3 py-2">{s.status}</td>
                  <td className="px-3 py-2 text-[10px] text-text-muted-v4">
                    {s.kb_slug || '—'} / {s.connector_id || '—'}
                  </td>
                </tr>
              ))}
              {!loading && !filtered.length && (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-text-muted-v4">
                    No SOPs. Click Sync registry → DB.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <DeskPager desk={deskSops} />
        </div>

        <div className="space-y-4">
          {selected ? (
            <div className="rounded-lg border border-hairline p-4 space-y-3 text-xs">
              <h2 className="text-sm font-semibold text-text-primary-v4">{selected.title}</h2>
              <p className="text-text-secondary-v4">{selected.summary}</p>
              <p className="text-text-muted-v4">
                source {selected.source} · updated {String(selected.updated_at || '').slice(0, 19)}
              </p>
              <ol className="space-y-2 list-decimal pl-4">
                {(selected.steps || []).map((st) => (
                  <li key={st.step_order}>
                    <span className="font-medium text-text-primary-v4">{st.title}</span>
                    {st.is_human_gate && <span className="ml-2 text-amber-400">[HUMAN]</span>}
                    <p className="text-text-muted-v4 mt-0.5">{st.body}</p>
                    {st.action_hint && <p className="font-mono text-[10px] text-signal">{st.action_hint}</p>}
                  </li>
                ))}
              </ol>
              {(selected.formats || []).length > 0 && (
                <div>
                  <p className="font-medium mb-1">Formats</p>
                  <ul className="space-y-1">
                    {selected.formats!.map((f) => (
                      <li key={f.format_key} className="font-mono text-[10px]">
                        {f.label} ({f.format_key}) · {f.mime}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {selected.kb_slug && (
                <a className="text-signal" href={`/vaulthost/kb/${selected.kb_slug}`} target="_blank" rel="noreferrer">
                  Open KB →
                </a>
              )}
            </div>
          ) : (
            <p className="text-xs text-text-muted-v4">Select a row to inspect steps and formats.</p>
          )}

          <form onSubmit={saveDraft} className="rounded-lg border border-hairline p-4 space-y-2 text-xs">
            <h3 className="text-sm font-semibold text-text-primary-v4">Create / update SOP</h3>
            <input
              required
              placeholder="slug (sop-my-procedure)"
              className="w-full rounded border border-hairline bg-ink px-2 py-1.5"
              value={draft.slug}
              onChange={(e) => setDraft((d) => ({ ...d, slug: e.target.value }))}
            />
            <input
              required
              placeholder="Title"
              className="w-full rounded border border-hairline bg-ink px-2 py-1.5"
              value={draft.title}
              onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
            />
            <textarea
              placeholder="Summary"
              className="w-full rounded border border-hairline bg-ink px-2 py-1.5 min-h-[60px]"
              value={draft.summary}
              onChange={(e) => setDraft((d) => ({ ...d, summary: e.target.value }))}
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={draft.category}
                onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))}
                className="rounded border border-hairline bg-ink px-2 py-1.5"
              >
                {['ops', 'security', 'billing', 'reseller', 'fulfillment', 'incident', 'ai', 'connector', 'compliance'].map(
                  (c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  )
                )}
              </select>
              <select
                value={draft.audience}
                onChange={(e) => setDraft((d) => ({ ...d, audience: e.target.value }))}
                className="rounded border border-hairline bg-ink px-2 py-1.5"
              >
                {['staff', 'reseller', 'customer', 'partner', 'public'].map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
              <select
                value={draft.riskTier}
                onChange={(e) => setDraft((d) => ({ ...d, riskTier: Number(e.target.value) }))}
                className="rounded border border-hairline bg-ink px-2 py-1.5"
              >
                {[0, 1, 2, 3].map((t) => (
                  <option key={t} value={t}>
                    Tier {t}
                  </option>
                ))}
              </select>
              <select
                value={draft.status}
                onChange={(e) => setDraft((d) => ({ ...d, status: e.target.value }))}
                className="rounded border border-hairline bg-ink px-2 py-1.5"
              >
                {['draft', 'published', 'retired'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <input
              placeholder="kb slug (optional)"
              className="w-full rounded border border-hairline bg-ink px-2 py-1.5"
              value={draft.kbSlug}
              onChange={(e) => setDraft((d) => ({ ...d, kbSlug: e.target.value }))}
            />
            <textarea
              className="w-full rounded border border-hairline bg-ink px-2 py-1.5 min-h-[100px] font-mono"
              value={draft.stepsText}
              onChange={(e) => setDraft((d) => ({ ...d, stepsText: e.target.value }))}
              placeholder={'1. Title | Body\n2. Next | Details'}
            />
            <button type="submit" className="rounded bg-signal px-3 py-1.5 text-xs font-semibold text-black">
              Save SOP
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
