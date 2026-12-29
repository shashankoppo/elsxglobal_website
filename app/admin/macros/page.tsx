'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { useAdmin } from '../layout-client';

type Macro = {
  id: string;
  title: string;
  body: string;
  category: string | null;
  active: boolean;
};

export default function AdminMacrosPage() {
  const context = useAdmin();
  const [macros, setMacros] = useState<Macro[]>([]);
  const [query, setQuery] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const visible = macros.filter((m) => {
    const hay = `${m.title} ${m.body} ${m.category || ''} ${m.active ? 'active' : 'inactive'}`.toLowerCase();
    return hay.includes(query.trim().toLowerCase());
  });
  const [form, setForm] = useState({
    id: '',
    title: '',
    body: '',
    category: 'general',
    active: true,
  });

  const load = useCallback(async () => {
    const res = await adminFetch('list-support-macros', {});
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Failed to load macros');
      return;
    }
    const list =
      (json as { macros?: Macro[]; data?: Macro[] }).macros ||
      (json as { data?: Macro[] }).data ||
      [];
    setMacros(list);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    const res = await adminFetch('save-support-macro', {
      id: form.id || undefined,
      title: form.title,
      body: form.body,
      category: form.category || null,
      active: form.active,
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Save failed');
      return;
    }
    setMsg(form.id ? 'Macro updated' : 'Macro created');
    setForm({ id: '', title: '', body: '', category: 'general', active: true });
    await load();
  }

  const deskMacros = useAutoDesk(visible, 'macros', { source: macros });
  if (!context) return null;

  return (
    <div className="p-6 max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Support macros</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Templates inserted from the tickets desk. Create/edit here; tickets UI still inserts active macros.
        </p>
      </div>

      <form onSubmit={save} className="rounded-xl border border-border p-4 space-y-2">
        <input
          required
          className="w-full rounded border px-3 py-2 text-sm bg-background"
          placeholder="Title"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />
        <textarea
          required
          rows={5}
          className="w-full rounded border px-3 py-2 text-sm bg-background"
          placeholder="Body"
          value={form.body}
          onChange={(e) => setForm({ ...form, body: e.target.value })}
        />
        <div className="flex flex-wrap gap-2 items-center">
          <input
            className="rounded border px-3 py-2 text-sm bg-background"
            placeholder="Category"
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          />
          <label className="text-sm flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />
            Active
          </label>
          {form.id && (
            <button
              type="button"
              className="text-xs underline text-muted-foreground"
              onClick={() => setForm({ id: '', title: '', body: '', category: 'general', active: true })}
            >
              Clear edit
            </button>
          )}
          <button
            type="submit"
            disabled={busy}
            className="rounded bg-signal text-black px-3 py-2 text-sm font-semibold disabled:opacity-50"
          >
            {busy ? '…' : form.id ? 'Update macro' : 'Create macro'}
          </button>
        </div>
      </form>

      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}

      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search title, body, or category"
        className="w-full rounded border px-3 py-2 text-sm bg-background"
      />

      <AutoToolbar desk={deskMacros} noSearch />
      <ul className="space-y-2">
        {deskMacros.visible.map((m) => (
          <li key={m.id} className="rounded-xl border border-border p-3 text-sm space-y-1">
            <div className="flex justify-between gap-2">
              <span className="font-medium">{m.title}</span>
              <button
                type="button"
                className="text-xs text-signal underline"
                onClick={() =>
                  setForm({
                    id: m.id,
                    title: m.title,
                    body: m.body,
                    category: m.category || 'general',
                    active: m.active,
                  })
                }
              >
                Edit
              </button>
            </div>
            <p className="text-xs text-muted-foreground line-clamp-2 whitespace-pre-wrap">{m.body}</p>
            <p className="text-[10px] font-mono text-muted-foreground">
              {m.category || '—'} · {m.active ? 'active' : 'inactive'}
            </p>
            {m.active ? (
              <button
                type="button"
                className="text-xs text-red-500 underline"
                onClick={async () => {
                  if (!window.confirm(`Deactivate macro “${m.title}”? Tickets will stop offering it.`)) return;
                  const res = await adminFetch('save-support-macro', {
                    id: m.id,
                    title: m.title,
                    body: m.body,
                    category: m.category,
                    active: false,
                  });
                  const json = await res.json().catch(() => ({}));
                  setMsg(res.ok ? 'Macro deactivated' : (json as { error?: string }).error || 'Could not deactivate macro');
                  if (res.ok) await load();
                }}
              >
                Deactivate
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <DeskPager desk={deskMacros} />
    </div>
  );
}
