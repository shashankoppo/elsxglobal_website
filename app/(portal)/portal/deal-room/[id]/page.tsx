'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

type Room = {
  id: string;
  title: string;
  kind: string;
  status: string;
  summary?: string | null;
  nda_required: boolean;
  nda_version?: string | null;
  amount_paise?: number | null;
  owner_user_id: string;
};

export default function DealRoomDetailPage() {
  const params = useParams();
  const id = String(params?.id || '');
  const [room, setRoom] = useState<Room | null>(null);
  const [participants, setParticipants] = useState<Array<Record<string, unknown>>>([]);
  const [documents, setDocuments] = useState<Array<Record<string, unknown>>>([]);
  const [activity, setActivity] = useState<Array<Record<string, unknown>>>([]);
  const [ossBindings, setOssBindings] = useState<Array<Record<string, unknown>>>([]);
  const [msg, setMsg] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docBody, setDocBody] = useState('');

  const load = useCallback(async () => {
    if (!id) return;
    const res = await fetch(`/api/deal-room/${id}`);
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error || 'Unable to load');
      return;
    }
    setRoom(json.data.room);
    setParticipants(json.data.participants || []);
    setDocuments(json.data.documents || []);
    setActivity(json.data.activity || []);
    setOssBindings(json.data.ossBindings || []);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function post(action: string, payload: Record<string, unknown> = {}) {
    setMsg('');
    const res = await fetch(`/api/deal-room/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...payload }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(json.error || 'Action failed');
      return;
    }
    await load();
  }

  if (!room && !msg) {
    return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  }

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      <Link href="/portal/deal-room" className="text-sm text-signal underline">
        ← All deal rooms
      </Link>

      {room && (
        <>
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h1 className="text-xl font-semibold">{room.title}</h1>
              <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                {room.status} · {room.kind}
              </span>
            </div>
            {room.summary && (
              <p className="text-sm text-muted-foreground mt-2">{room.summary}</p>
            )}
            {room.amount_paise != null && (
              <p className="text-sm mt-1">
                Amount: ₹{(room.amount_paise / 100).toLocaleString('en-IN')}
              </p>
            )}
          </div>

          {room.nda_required && (
            <div className="rounded-xl border border-border p-4 text-sm space-y-2">
              <p className="font-medium">NDA ({room.nda_version || 'elsx-nda-2026-1'})</p>
              <p className="text-muted-foreground text-xs">
                By accepting, you confirm you will keep non-public commercial terms confidential.
                This is an attestation record, not a DocuSign workflow.
              </p>
              <button
                type="button"
                onClick={() => void post('accept_invite', { accept_nda: true })}
                className="rounded border px-3 py-1.5 text-sm hover:bg-muted/40"
              >
                Accept invite + NDA
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {(['negotiating', 'accepted', 'closed', 'archived'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void post('set_status', { status: s })}
                className="rounded border px-2 py-1 text-xs capitalize hover:bg-muted/40"
              >
                Mark {s}
              </button>
            ))}
          </div>

          <section className="space-y-2 rounded-xl border border-border p-4">
            <h2 className="font-medium">ConeShare / OSS VDR</h2>
            <p className="text-xs text-muted-foreground">
              Binds this room to self-hosted ConeShare (watermarks, NDA gates, page analytics).
              Requires CONESHARE_BASE_URL or an admin oss_integrations row.
            </p>
            {ossBindings.map((b) => (
              <div key={String(b.id)} className="text-sm space-y-1">
                <p className="font-mono text-xs">external: {String(b.external_id || '—')}</p>
                {b.share_url ? (
                  <a
                    href={String(b.share_url)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-signal underline text-xs"
                  >
                    Open share link
                  </a>
                ) : b.external_url ? (
                  <a
                    href={String(b.external_url)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-signal underline text-xs"
                  >
                    Open ConeShare
                  </a>
                ) : null}
              </div>
            ))}
            <button
              type="button"
              onClick={() => void post('bind_oss', { provider: 'coneshare' })}
              className="rounded bg-signal text-black px-3 py-1.5 text-sm font-semibold"
            >
              Bind ConeShare dataroom
            </button>
          </section>

          <section className="space-y-2">
            <h2 className="font-medium">Participants</h2>
            <ul className="text-sm space-y-1">
              {participants.map((p) => (
                <li key={String(p.id)} className="font-mono text-xs">
                  {String(p.email)} · {String(p.role)} · {String(p.invite_status)}
                  {p.nda_accepted_at ? ' · NDA ok' : ''}
                </li>
              ))}
            </ul>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void post('invite', { email: inviteEmail, role: 'partner' }).then(() =>
                  setInviteEmail('')
                );
              }}
            >
              <input
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="Invite email"
                className="flex-1 rounded border px-2 py-1.5 text-sm bg-background"
              />
              <button type="submit" className="rounded border px-3 py-1.5 text-sm">
                Invite
              </button>
            </form>
          </section>

          <section className="space-y-2">
            <h2 className="font-medium">Documents</h2>
            <ul className="space-y-2">
              {documents.map((d) => (
                <li key={String(d.id)} className="rounded border border-border p-3 text-sm">
                  <p className="font-medium">
                    {String(d.title)}{' '}
                    <span className="text-[10px] uppercase text-muted-foreground">
                      {String(d.doc_kind)}
                    </span>
                  </p>
                  {typeof d.body === 'string' && d.body ? (
                    <pre className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground font-sans">
                      {d.body}
                    </pre>
                  ) : null}
                  {typeof d.external_url === 'string' && d.external_url ? (
                    <a
                      href={d.external_url}
                      className="text-xs text-signal underline"
                      target="_blank"
                      rel="noreferrer"
                    >
                      External link
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
            <form
              className="space-y-2 rounded border border-border p-3"
              onSubmit={(e) => {
                e.preventDefault();
                void post('add_document', {
                  title: docTitle,
                  document_body: docBody,
                  doc_kind: 'note',
                }).then(() => {
                  setDocTitle('');
                  setDocBody('');
                });
              }}
            >
              <input
                required
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Document title"
                className="w-full rounded border px-2 py-1.5 text-sm bg-background"
              />
              <textarea
                value={docBody}
                onChange={(e) => setDocBody(e.target.value)}
                placeholder="Notes / term sheet text"
                rows={3}
                className="w-full rounded border px-2 py-1.5 text-sm bg-background"
              />
              <button type="submit" className="rounded border px-3 py-1.5 text-sm">
                Add document
              </button>
            </form>
          </section>

          <section className="space-y-2">
            <h2 className="font-medium">Activity</h2>
            <ul className="text-xs space-y-1 text-muted-foreground max-h-48 overflow-auto">
              {activity.map((a) => (
                <li key={String(a.id)}>
                  {String(a.created_at)} · {String(a.event_type)} · {String(a.message || '')}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {msg && <p className="text-sm text-red-500">{msg}</p>}
    </div>
  );
}
