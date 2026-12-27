'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import {
  DEAL_ROOM_STATUSES,
  dealRoomKindLabel,
  dealRoomStatusLabel,
  documentKindLabel,
  participantRoleLabel,
} from '@/lib/deal-room/labels';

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

type Viewer = {
  role?: string;
  invite_status?: string;
  nda_accepted_at?: string | null;
};

const TABS = ['overview', 'people', 'documents', 'activity'] as const;

function DealRoomDetailPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const id = String(params?.id || '');
  const inviteFromUrl = String(searchParams.get('invite') || '').trim();
  const [room, setRoom] = useState<Room | null>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [participants, setParticipants] = useState<Array<Record<string, unknown>>>([]);
  const [documents, setDocuments] = useState<Array<Record<string, unknown>>>([]);
  const [activity, setActivity] = useState<Array<Record<string, unknown>>>([]);
  const [ossBindings, setOssBindings] = useState<Array<Record<string, unknown>>>([]);
  const [msg, setMsg] = useState('');
  const [tab, setTab] = useState<(typeof TABS)[number]>('overview');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('partner');
  const [docTitle, setDocTitle] = useState('');
  const [docBody, setDocBody] = useState('');
  const [docKind, setDocKind] = useState('note');
  const [inviteToken, setInviteToken] = useState(inviteFromUrl);

  const load = useCallback(async () => {
    if (!id) return;
    const res = await fetch(`/api/deal-room/${id}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(json.error || 'Unable to load this room');
      return;
    }
    setRoom(json.data.room);
    setViewer(json.data.viewer || null);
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
      return false;
    }
    await load();
    return true;
  }

  if (!room && !msg) {
    return <div className="p-6 text-sm text-muted-foreground">Loading room…</div>;
  }

  const pending = viewer?.invite_status === 'pending';
  const isOwner = viewer?.role === 'owner';

  return (
    <div className="space-y-6">
      <Link href="/portal/deal-room/" className="text-sm text-signal underline">
        ← All deal rooms
      </Link>

      {room && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold">{room.title}</h1>
              <p className="text-xs text-muted-foreground mt-1">
                {dealRoomKindLabel(room.kind)} · {dealRoomStatusLabel(room.status)}
              </p>
              {room.summary && <p className="text-sm text-muted-foreground mt-2 max-w-2xl">{room.summary}</p>}
              {room.amount_paise != null && (
                <p className="text-sm mt-1">Amount: ₹{(room.amount_paise / 100).toLocaleString('en-IN')}</p>
              )}
            </div>
          </div>

          {pending && (
            <div className="rounded-xl border border-signal/30 bg-signal/10 p-4 text-sm space-y-2">
              <p className="font-medium">You were invited to this room</p>
              <p className="text-muted-foreground text-xs">
                Accept the invite to see documents and activity.
                {room.nda_required ? ' Accepting also records NDA confidentiality for this room.' : ''}
              </p>
              <input
                value={inviteToken}
                onChange={(e) => setInviteToken(e.target.value)}
                placeholder="Invite token"
                className="w-full rounded border border-border bg-background px-2 py-1.5 text-sm"
              />
              <button
                type="button"
                onClick={() => void post('accept_invite', { accept_nda: true, invite_token: inviteToken })}
                className="rounded bg-signal text-black px-3 py-1.5 text-sm font-semibold"
              >
                Accept invite{room.nda_required ? ' and NDA' : ''}
              </button>
            </div>
          )}

          {!pending && (
            <>
              <div className="flex flex-wrap gap-2">
                {TABS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTab(key)}
                    className={`rounded-full border px-3 py-1 text-xs capitalize ${
                      tab === key ? 'border-signal/40 bg-signal/10' : 'border-border text-muted-foreground'
                    }`}
                  >
                    {key}
                  </button>
                ))}
              </div>

              {tab === 'overview' && (
                <div className="space-y-4">
                  {room.nda_required && !viewer?.nda_accepted_at && (
                    <div className="rounded-xl border border-border p-4 text-sm space-y-2">
                      <p className="font-medium">NDA ({room.nda_version || 'elsx-nda-2026-1'})</p>
                      <p className="text-muted-foreground text-xs">
                        Accepting records that you will keep non-public commercial terms confidential. This is an attestation in the room, not a separate e-sign envelope.
                      </p>
                      <button
                        type="button"
                        onClick={() => void post('accept_invite', { accept_nda: true })}
                        className="rounded border px-3 py-1.5 text-sm hover:bg-muted/40"
                      >
                        Record NDA acceptance
                      </button>
                    </div>
                  )}

                  {isOwner && (
                    <div className="flex flex-wrap gap-2">
                      {DEAL_ROOM_STATUSES.map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => void post('set_status', { status })}
                          className="rounded border px-2 py-1 text-xs hover:bg-muted/40"
                        >
                          Mark {dealRoomStatusLabel(status).toLowerCase()}
                        </button>
                      ))}
                    </div>
                  )}

                  <p className="text-xs text-muted-foreground">
                    Need the published figures for this room?{' '}
                    <Link href="/portal/data-room/" className="text-signal underline">
                      Open the claims pack
                    </Link>
                    .
                  </p>

                  <section className="space-y-2 rounded-xl border border-border p-4">
                    <h2 className="font-medium">VaultVDR</h2>
                    <p className="text-xs text-muted-foreground">
                      Turn on watermarked viewing and NDA gates for files in this room.
                    </p>
                    {ossBindings.map((binding) => (
                      <div key={String(binding.id)} className="text-sm space-y-1">
                        {binding.share_url ? (
                          <a href={String(binding.share_url)} target="_blank" rel="noreferrer" className="text-signal underline text-xs">
                            Open share link
                          </a>
                        ) : binding.external_url ? (
                          <a href={String(binding.external_url)} target="_blank" rel="noreferrer" className="text-signal underline text-xs">
                            Open VaultVDR
                          </a>
                        ) : (
                          <p className="text-xs text-muted-foreground">VaultVDR is enabled for this room.</p>
                        )}
                      </div>
                    ))}
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => void post('bind_oss', { provider: 'coneshare' })}
                        className="rounded bg-signal text-black px-3 py-1.5 text-sm font-semibold"
                      >
                        Enable VaultVDR
                      </button>
                    )}
                  </section>
                </div>
              )}

              {tab === 'people' && (
                <section className="space-y-3">
                  <ul className="text-sm space-y-2">
                    {participants.map((participant) => (
                      <li key={String(participant.id)} className="rounded border border-border px-3 py-2">
                        <p className="font-medium">{String(participant.email)}</p>
                        <p className="text-xs text-muted-foreground">
                          {participantRoleLabel(participant.role)} · {String(participant.invite_status)}
                          {participant.nda_accepted_at ? ' · NDA recorded' : ''}
                        </p>
                      </li>
                    ))}
                  </ul>
                  {isOwner && (
                    <form
                      className="flex flex-wrap gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void post('invite', { email: inviteEmail, role: inviteRole }).then((ok) => {
                          if (ok) setInviteEmail('');
                        });
                      }}
                    >
                      <input
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="Invite email"
                        className="flex-1 min-w-[12rem] rounded border px-2 py-1.5 text-sm bg-background"
                      />
                      <select
                        value={inviteRole}
                        onChange={(e) => setInviteRole(e.target.value)}
                        className="rounded border px-2 py-1.5 text-sm bg-background"
                      >
                        <option value="partner">Partner</option>
                        <option value="buyer">Buyer</option>
                        <option value="investor">Investor</option>
                        <option value="counsel">Counsel</option>
                        <option value="viewer">Viewer</option>
                      </select>
                      <button type="submit" className="rounded border px-3 py-1.5 text-sm">
                        Invite
                      </button>
                    </form>
                  )}
                </section>
              )}

              {tab === 'documents' && (
                <section className="space-y-3">
                  {documents.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No documents yet. Add a note, term sheet, or quote.</p>
                  ) : (
                    <ul className="space-y-2">
                      {documents.map((document) => (
                        <li key={String(document.id)} className="rounded border border-border p-3 text-sm">
                          <p className="font-medium">
                            {String(document.title)}{' '}
                            <span className="text-[10px] uppercase text-muted-foreground">
                              {documentKindLabel(document.doc_kind)}
                            </span>
                          </p>
                          {typeof document.body === 'string' && document.body ? (
                            <pre className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground font-sans">
                              {document.body}
                            </pre>
                          ) : null}
                          {typeof document.external_url === 'string' && document.external_url ? (
                            <a href={document.external_url} className="text-xs text-signal underline" target="_blank" rel="noreferrer">
                              Open link
                            </a>
                          ) : null}
                          {typeof document.storage_path === 'string' && document.storage_path ? (
                            <a
                              href={`/api/deal-room/${id}/document?document_id=${encodeURIComponent(String(document.id))}`}
                              className="mt-1 block text-xs text-signal underline"
                            >
                              Download file
                            </a>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                  <form
                    className="space-y-2 rounded border border-border p-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void post('add_document', {
                        title: docTitle,
                        document_body: docBody,
                        doc_kind: docKind,
                      }).then((ok) => {
                        if (ok) {
                          setDocTitle('');
                          setDocBody('');
                        }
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
                    <select
                      value={docKind}
                      onChange={(e) => setDocKind(e.target.value)}
                      className="w-full rounded border px-2 py-1.5 text-sm bg-background"
                    >
                      <option value="note">Note</option>
                      <option value="term_sheet">Term sheet</option>
                      <option value="quote">Quote</option>
                      <option value="sow">Statement of work</option>
                      <option value="nda">NDA</option>
                      <option value="other">Other</option>
                    </select>
                    <textarea
                      value={docBody}
                      onChange={(e) => setDocBody(e.target.value)}
                      placeholder="Notes or term sheet text"
                      rows={4}
                      className="w-full rounded border px-2 py-1.5 text-sm bg-background"
                    />
                    <input
                      type="file"
                      className="text-xs"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const buf = await file.arrayBuffer();
                        const bytes = new Uint8Array(buf);
                        let binary = '';
                        bytes.forEach((b) => {
                          binary += String.fromCharCode(b);
                        });
                        const ok = await post('add_document', {
                          title: docTitle || file.name,
                          doc_kind: docKind === 'note' ? 'other' : docKind,
                          file_name: file.name,
                          content_type: file.type || 'application/octet-stream',
                          content_base64: btoa(binary),
                        });
                        if (ok) setDocTitle('');
                      }}
                    />
                    <button type="submit" className="rounded border px-3 py-1.5 text-sm">
                      Add document
                    </button>
                  </form>
                </section>
              )}

              {tab === 'activity' && (
                <ul className="text-xs space-y-1 text-muted-foreground max-h-80 overflow-auto">
                  {activity.length === 0 ? <li>No activity yet.</li> : null}
                  {activity.map((item) => (
                    <li key={String(item.id)}>
                      {item.created_at ? new Date(String(item.created_at)).toLocaleString('en-IN') : ''} · {String(item.message || item.event_type)}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}

      {msg && <p className="text-sm text-red-500">{msg}</p>}
    </div>
  );
}

export default function DealRoomDetailRoute() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading room…</div>}>
      <DealRoomDetailPage />
    </Suspense>
  );
}
