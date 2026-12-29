'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, Flag, Mail, Trash2, X } from 'lucide-react';
import { btn, btnPrimary, ctl, opsCall } from './desk-kit';
import { relativeTime } from '@/lib/admin/deskFilters';

type Note = { id: string; body: string; author_email: string; created_at: string };
type Meta = { tags: string[]; owner_email: string; flagged: boolean };
type Task = { id: string; title: string; status: string; due_at: string | null; assignee_email: string };

const ENTITY_PATH: Record<string, string> = {
  order: 'orders', invoice: 'invoices', service: 'services', user: 'users', ticket: 'tickets', lead: 'leads', payment: 'payments',
};

/** Staff-only notes, tags, owner, follow-ups, and customer messaging for one record. */
export function RecordOps({ entity, id, label, customerEmail, userId, links = [] }: {
  entity: keyof typeof ENTITY_PATH;
  id: string;
  label: string;
  customerEmail?: string;
  userId?: string;
  links?: Array<{ href: string; label: string }>;
}) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [meta, setMeta] = useState<Meta>({ tags: [], owner_email: '', flagged: false });
  const [tasks, setTasks] = useState<Task[]>([]);
  const [canWrite, setCanWrite] = useState(false);
  const [canTask, setCanTask] = useState(false);
  const [note, setNote] = useState('');
  const [tag, setTag] = useState('');
  const [owner, setOwner] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState('');
  const [compose, setCompose] = useState<'' | 'mail' | 'notice'>('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const r = await opsCall<{ data?: { notes: Note[]; meta: Meta; tasks: Task[]; canWrite: boolean; canTask: boolean } }>('get-record-ops', { entity, entityId: id });
    if (!r.ok || !r.data.data) { setStatus({ ok: false, text: r.error || 'Notes could not be loaded' }); return; }
    const d = r.data.data;
    setNotes(d.notes); setMeta(d.meta); setOwner(d.meta.owner_email || ''); setTasks(d.tasks);
    setCanWrite(d.canWrite); setCanTask(d.canTask);
  }, [entity, id]);

  useEffect(() => { void load(); }, [load]);

  const run = async (action: string, payload: Record<string, unknown>, success?: string) => {
    setBusy(true);
    setStatus(null);
    const r = await opsCall(action, payload);
    setBusy(false);
    if (!r.ok) { setStatus({ ok: false, text: r.error }); return false; }
    if (success) setStatus({ ok: true, text: success });
    return true;
  };

  const saveMeta = async (next: Meta) => {
    if (await run('save-record-ops', { entity, entityId: id, ...next })) {
      await load();
      window.dispatchEvent(new CustomEvent('admin-record-ops', { detail: entity }));
    }
  };

  const href = `/admin/${ENTITY_PATH[entity]}/?q=${encodeURIComponent(entity === 'user' ? customerEmail || id : id)}`;
  const allLinks = [
    ...(customerEmail && entity !== 'user' ? [{ href: `/admin/users/?q=${encodeURIComponent(customerEmail)}`, label: 'Customer' }] : []),
    ...links,
  ];

  return (
    <section aria-label="Staff workspace" className="space-y-3 rounded-lg border border-border bg-muted/5 p-3 text-[12.5px]">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[13px] font-semibold">Staff workspace</h3>
        <span className="text-[11px] text-muted-foreground">Internal only</span>
        <div className="ml-auto flex flex-wrap gap-1.5">
          {allLinks.map((l) => <Link key={l.href} href={l.href} className={`${btn} h-7`}>{l.label}</Link>)}
          {customerEmail?.includes('@') ? <button type="button" className={`${btn} h-7`} onClick={() => setCompose(compose === 'mail' ? '' : 'mail')}><Mail className="h-3.5 w-3.5" /> Email</button> : null}
          {userId ? <button type="button" className={`${btn} h-7`} onClick={() => setCompose(compose === 'notice' ? '' : 'notice')}><Bell className="h-3.5 w-3.5" /> Portal notice</button> : null}
          {canWrite ? (
            <button type="button" disabled={busy} aria-pressed={meta.flagged} onClick={() => void saveMeta({ ...meta, flagged: !meta.flagged })}
              className={`${btn} h-7 ${meta.flagged ? '!border-red-500/40 !text-red-500' : ''}`}>
              <Flag className="h-3.5 w-3.5" /> {meta.flagged ? 'Flagged' : 'Flag'}
            </button>
          ) : null}
        </div>
      </div>

      {status ? <p role="status" className={status.ok ? 'text-emerald-600' : 'text-red-500'}>{status.text}</p> : null}

      {compose ? (
        <form className="space-y-2 rounded-md border border-border p-2" onSubmit={async (e) => {
          e.preventDefault();
          const done = compose === 'mail'
            ? await run('send-staff-mail', { to: customerEmail, subject, message }, 'Email sent')
            : await run('notify-customers', { audience: 'user', userId, title: subject, message }, 'Notice delivered to the customer portal');
          if (done) { setCompose(''); setSubject(''); setMessage(''); }
        }}>
          <p className="text-[11px] text-muted-foreground">{compose === 'mail' ? `Email to ${customerEmail}` : 'In-app notification in the customer portal'}</p>
          <input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" aria-label="Subject" className={`${ctl} w-full`} />
          <textarea required rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Message" aria-label="Message" className={`${ctl} h-auto w-full py-1.5`} />
          <button type="submit" disabled={busy} className={btnPrimary}>Send</button>
        </form>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5">
        {meta.tags.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 text-[11px] text-primary">
            {t}
            {canWrite ? <button type="button" aria-label={`Remove tag ${t}`} onClick={() => void saveMeta({ ...meta, tags: meta.tags.filter((x) => x !== t) })}><X className="h-3 w-3" /></button> : null}
          </span>
        ))}
        {canWrite ? (
          <>
            <form onSubmit={(e) => { e.preventDefault(); if (tag.trim()) { void saveMeta({ ...meta, tags: [...meta.tags, tag] }); setTag(''); } }}>
              <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Add tag + Enter" aria-label="Add tag" maxLength={32} className={`${ctl} h-7 w-32`} />
            </form>
            <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); void saveMeta({ ...meta, owner_email: owner }); }}>
              <input type="email" value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Owner email" aria-label="Owner email" className={`${ctl} h-7 w-44`} />
              {owner !== meta.owner_email ? <button type="submit" className={`${btn} h-7`}>Set owner</button> : null}
            </form>
          </>
        ) : meta.owner_email ? <span className="text-muted-foreground">Owner: {meta.owner_email}</span> : null}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Notes</p>
          {canWrite ? (
            <form className="flex gap-1.5" onSubmit={async (e) => { e.preventDefault(); if (await run('add-record-note', { entity, entityId: id, body: note })) { setNote(''); await load(); } }}>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add an internal note" aria-label="Internal note" maxLength={4000} className={`${ctl} min-w-0 flex-1`} />
              <button type="submit" className={btn} disabled={busy || !note.trim()}>Add</button>
            </form>
          ) : null}
          <ul className="max-h-48 space-y-1.5 overflow-y-auto">
            {notes.map((n) => (
              <li key={n.id} className="group rounded-md border border-border/60 bg-background px-2 py-1.5">
                <p className="whitespace-pre-wrap break-words">{n.body}</p>
                <p className="mt-0.5 flex items-center gap-2 text-[10.5px] text-muted-foreground">
                  {n.author_email} · <span title={new Date(n.created_at).toLocaleString()}>{relativeTime(n.created_at)}</span>
                  {canWrite ? (
                    <button type="button" aria-label="Delete note" className="ml-auto opacity-60 hover:text-red-500"
                      onClick={async () => { if (window.confirm('Delete this note?') && await run('delete-record-note', { entity, entityId: id, id: n.id })) await load(); }}>
                      <Trash2 className="h-3 w-3" />
                    </button>
                  ) : null}
                </p>
              </li>
            ))}
            {!notes.length ? <li className="text-muted-foreground">No notes yet.</li> : null}
          </ul>
        </div>
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Follow-ups</p>
          {canTask ? (
            <form className="flex flex-wrap gap-1.5" onSubmit={async (e) => {
              e.preventDefault();
              const done = await run('save-ops-task', {
                title: taskTitle, detail: label, entity, entityId: id, href, assignee_email: meta.owner_email,
                due_at: taskDue ? new Date(`${taskDue}T18:00:00`).toISOString() : null,
              });
              if (done) { setTaskTitle(''); setTaskDue(''); await load(); }
            }}>
              <input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="Follow-up task" aria-label="Follow-up task" className={`${ctl} min-w-[140px] flex-1`} />
              <input type="date" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} aria-label="Due date" className={ctl} />
              <button type="submit" className={btn} disabled={busy || taskTitle.trim().length < 3}>Add</button>
            </form>
          ) : null}
          <ul className="space-y-1">
            {tasks.map((t) => (
              <li key={t.id} className="flex items-center gap-2">
                <input type="checkbox" aria-label={`Complete ${t.title}`} checked={t.status === 'done'} disabled={!canTask || busy}
                  onChange={async (e) => { if (await run('save-ops-task', { id: t.id, status: e.target.checked ? 'done' : 'open' })) await load(); }} />
                <span className={t.status === 'done' ? 'text-muted-foreground line-through' : ''}>{t.title}</span>
                {t.due_at ? <span className="ml-auto text-[11px] text-muted-foreground">{new Date(t.due_at).toLocaleDateString()}</span> : null}
              </li>
            ))}
            {!tasks.length ? <li className="text-muted-foreground">No follow-ups.</li> : null}
          </ul>
        </div>
      </div>
    </section>
  );
}
