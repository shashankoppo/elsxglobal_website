'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Loader2, Send } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty } from '@/components/console/ConsoleKit';
import { CONTACT } from '@/lib/contact';
import type { NormalizedReply, NormalizedTicket } from '@/lib/support/tickets';
import { computeSlaClock, formatSlaBadge } from '@/lib/support/sla';

function apiError(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string') return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

export default function TicketDetailPage() {
  const params = useParams();
  const id = String(params.id || '');
  const [ticket, setTicket] = useState<NormalizedTicket | null>(null);
  const [replies, setReplies] = useState<NormalizedReply[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [replyMessage, setReplyMessage] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [replyError, setReplyError] = useState('');
  const [csatScore, setCsatScore] = useState(5);
  const [csatComment, setCsatComment] = useState('');
  const [csatSaving, setCsatSaving] = useState(false);
  const [csatError, setCsatError] = useState('');
  const [attachments, setAttachments] = useState<Array<{ id: string; file_name: string; byte_size?: number }>>([]);
  const [attachMsg, setAttachMsg] = useState('');

  const loadTicket = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/portal/support/${id}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTicket(null);
        setReplies([]);
        setError(apiError(json, 'Ticket not found or you do not have permission to view it.'));
        return;
      }
      const data = json.data || json;
      setTicket(data.ticket || null);
      setReplies(Array.isArray(data.replies) ? data.replies : []);
      setAttachments(Array.isArray(data.attachments) ? data.attachments : []);
    } catch {
      setTicket(null);
      setError('Ticket could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) void loadTicket();
  }, [id, loadTicket]);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyMessage.trim() || !ticket) return;
    setSendingReply(true);
    setReplyError('');
    try {
      const res = await fetch(`/api/portal/support/${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: replyMessage.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setReplyError(apiError(json, 'Failed to send reply. Please try again.'));
        return;
      }
      setReplyMessage('');
      await loadTicket();
    } catch {
      setReplyError('Failed to send reply. Please try again.');
    } finally {
      setSendingReply(false);
    }
  };

  if (loading) {
    return (
      <div className="console-page flex items-center gap-2 py-16 text-xs text-text-muted-v4">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading ticket…
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="console-page">
        <ConsoleEmpty
          title="Ticket unavailable"
          hint={error || 'Ticket not found'}
          action={
            <Link href="/portal/support">
              <ConsoleBtn>Back to tickets</ConsoleBtn>
            </Link>
          }
        />
      </div>
    );
  }

  const status = String(ticket.status || 'open').toLowerCase();
  const closed = status === 'closed';
  const resolved = ['resolved', 'closed'].includes(status) || Boolean(ticket.resolved_at);
  const sla = computeSlaClock({
    priority: ticket.priority,
    created_at: ticket.created_at ? String(ticket.created_at) : null,
    first_response_at: ticket.first_response_at ? String(ticket.first_response_at) : null,
    resolved_at: ticket.resolved_at ? String(ticket.resolved_at) : null,
  });

  return (
    <div className="console-page space-y-4">
      <ConsolePageHeader
        title={ticket.title}
        description={`#${ticket.id.slice(0, 8)} · ${status.replace('_', ' ')} · ${ticket.priority} · ${formatSlaBadge(sla)}`}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/support', label: 'Support' },
          { label: ticket.title },
        ]}
        actions={
          <Link href="/portal/support">
            <ConsoleBtn>All tickets</ConsoleBtn>
          </Link>
        }
      />

      <div className="grid gap-3 md:grid-cols-3 text-xs">
        <div className="rounded-lg border border-hairline p-3">
          <p className="text-text-muted-v4">Opened</p>
          <p className="mt-1 text-text-primary-v4">
            {ticket.created_at ? new Date(String(ticket.created_at)).toLocaleString() : '—'}
          </p>
        </div>
        <div className="rounded-lg border border-hairline p-3">
          <p className="text-text-muted-v4">First staff reply</p>
          <p className="mt-1 text-text-primary-v4">
            {ticket.first_response_at ? new Date(String(ticket.first_response_at)).toLocaleString() : 'Not recorded yet'}
          </p>
        </div>
        <div className="rounded-lg border border-hairline p-3">
          <p className="text-text-muted-v4">Resolved</p>
          <p className="mt-1 text-text-primary-v4">
            {ticket.resolved_at ? new Date(String(ticket.resolved_at)).toLocaleString() : 'Still open'}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-hairline bg-ink-surface p-4">
        <p className="text-[11px] uppercase tracking-wider text-text-muted-v4 mb-2">Original request</p>
        <p className="text-sm text-text-secondary-v4 whitespace-pre-wrap leading-relaxed">
          {ticket.message || 'No description was saved with this ticket.'}
        </p>
      </div>

      <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-2">
        <p className="text-[11px] uppercase tracking-wider text-text-muted-v4">Attachments</p>
        {attachments.length === 0 ? (
          <p className="text-xs text-text-muted-v4">No files attached yet. PDF, PNG, JPEG, or text up to 2 MB.</p>
        ) : (
          <ul className="space-y-1 text-xs">
            {attachments.map((file) => (
              <li key={file.id}>
                <a
                  className="underline"
                  href={`/api/portal/support/${id}/attachments?attachment_id=${encodeURIComponent(file.id)}`}
                >
                  {file.file_name}
                </a>
              </li>
            ))}
          </ul>
        )}
        {!closed ? (
          <input
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.txt,.log"
            className="text-xs"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setAttachMsg('');
              const buf = await file.arrayBuffer();
              const bytes = new Uint8Array(buf);
              let binary = '';
              bytes.forEach((b) => {
                binary += String.fromCharCode(b);
              });
              const res = await fetch(`/api/portal/support/${id}/attachments`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  file_name: file.name,
                  content_type: file.type || 'text/plain',
                  content_base64: btoa(binary),
                }),
              });
              const json = await res.json().catch(() => ({}));
              if (!res.ok) {
                setAttachMsg(apiError(json, 'Attachment could not be saved'));
                return;
              }
              await loadTicket();
            }}
          />
        ) : null}
        {attachMsg ? <p className="text-xs text-red-500">{attachMsg}</p> : null}
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-text-primary-v4">Conversation</h2>
        {replies.length === 0 ? (
          <p className="rounded-lg border border-dashed border-hairline p-4 text-xs text-text-muted-v4">
            No replies yet. Add more detail below if you have it. Staff replies will appear here.
          </p>
        ) : (
          replies.map((reply) => (
            <div
              key={reply.id}
              className={`rounded-xl border p-3 ${reply.is_staff ? 'border-signal/30 bg-signal/5' : 'border-hairline bg-ink-surface'}`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-text-muted-v4">
                <span className="font-semibold text-text-primary-v4">{reply.is_staff ? 'ELSx support' : 'You'}</span>
                <span>{reply.created_at ? new Date(reply.created_at).toLocaleString() : ''}</span>
              </div>
              <p className="mt-1 text-sm text-text-secondary-v4 whitespace-pre-wrap">{reply.message}</p>
            </div>
          ))
        )}
      </div>

      {closed ? (
        <ConsoleEmpty
          title="This ticket is closed"
          hint={`Open a new ticket if you still need help, or email ${CONTACT.email.support}.`}
          action={
            <Link href="/portal/support">
              <ConsoleBtn variant="primary">Open a new ticket</ConsoleBtn>
            </Link>
          }
        />
      ) : (
        <form onSubmit={handleSendReply} className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-3">
          <label className="block text-xs text-text-secondary-v4">
            Reply
            <textarea
              value={replyMessage}
              onChange={(e) => setReplyMessage(e.target.value)}
              rows={4}
              required
              className="mt-1 w-full rounded-lg border border-hairline bg-ink-surface-2 px-3 py-2 text-sm text-text-primary-v4 outline-none focus:border-signal resize-y"
              placeholder="Add details or answer a staff question"
            />
          </label>
          {replyError ? <p className="text-xs text-red-400">{replyError}</p> : null}
          <div className="flex justify-end">
            <ConsoleBtn variant="primary" type="submit" disabled={sendingReply || !replyMessage.trim()}>
              {sendingReply ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Send reply
            </ConsoleBtn>
          </div>
        </form>
      )}

      {resolved ? (
        <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-3">
          <h3 className="text-sm font-semibold text-text-primary-v4">Rate this support experience</h3>
          {ticket.csat_score ? (
            <p className="text-xs text-text-secondary-v4">Thanks — you rated this {String(ticket.csat_score)}/5.</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCsatScore(n)}
                    className={`px-3 py-1.5 rounded-md text-xs border ${
                      csatScore === n ? 'border-signal bg-signal/10 text-signal' : 'border-hairline text-text-secondary-v4'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <textarea
                value={csatComment}
                onChange={(e) => setCsatComment(e.target.value)}
                rows={2}
                placeholder="Optional comment"
                className="w-full rounded-lg border border-hairline bg-ink-surface-2 px-3 py-2 text-xs outline-none focus:border-signal"
              />
              {csatError ? <p className="text-xs text-red-400">{csatError}</p> : null}
              <ConsoleBtn
                disabled={csatSaving}
                onClick={async () => {
                  setCsatSaving(true);
                  setCsatError('');
                  try {
                    const res = await fetch('/api/portal/support/csat', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        ticket_id: id,
                        score: csatScore,
                        comment: csatComment || null,
                      }),
                    });
                    const body = await res.json().catch(() => ({}));
                    if (!res.ok) {
                      setCsatError(apiError(body, 'Could not save rating'));
                      return;
                    }
                    await loadTicket();
                  } finally {
                    setCsatSaving(false);
                  }
                }}
              >
                {csatSaving ? 'Saving…' : 'Submit score'}
              </ConsoleBtn>
            </>
          )}
        </div>
      ) : (
        <p className="text-[11px] text-text-muted-v4">
          Next: wait for a staff reply, or add more detail above. Contact {CONTACT.email.support} if this is an access emergency.
        </p>
      )}
    </div>
  );
}
