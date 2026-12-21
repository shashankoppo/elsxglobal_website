'use client';

import { useState, useEffect, useRef } from 'react';
import { MessageSquare, X, Send, Sparkles, Loader2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
type AssistantPersona = 'marketing' | 'portal' | 'admin';

type Msg = { role: 'assistant' | 'user'; text: string };

export type ModularAssistantProps = {
  persona: AssistantPersona;
  title: string;
  subtitle?: string;
  greeting: string;
  suggested?: string[];
  /** Hide FAB on these path prefixes (marketing widget). */
  hideOnPrefixes?: string[];
  /** Offset FAB when stacked with other widgets. */
  bottomClassName?: string;
};

async function postAssistantChat(input: {
  persona: AssistantPersona;
  message: string;
  history: Msg[];
}): Promise<{ reply: string; providerLive: boolean; toolsUsed: string[] }> {
  const res = await fetch('/api/assistant/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({
      persona: input.persona,
      message: input.message,
      history: input.history.map((m) => ({ role: m.role, content: m.text })),
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.success === false) {
    const msg =
      json?.error?.message ||
      (res.status === 401
        ? 'Sign in required.'
        : res.status === 403
          ? 'Admin privilege required.'
          : 'Assistant is temporarily unavailable.');
    throw new Error(msg);
  }
  const data = json?.data || {};
  return {
    reply: String(data.reply || '').trim() || 'No reply returned.',
    providerLive: Boolean(data.providerLive),
    toolsUsed: Array.isArray(data.toolsUsed) ? data.toolsUsed.map(String) : [],
  };
}

export function ModularAssistant({
  persona,
  title,
  subtitle = 'Live — LiteLLM + tools',
  greeting,
  suggested = [],
  hideOnPrefixes = [],
  bottomClassName = 'bottom-6',
}: ModularAssistantProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [live, setLive] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const path = window.location.pathname || '';
    setHidden(
      hideOnPrefixes.some((p) => {
        const base = p.replace(/\/$/, '');
        return path === base || path.startsWith(`${base}/`);
      })
    );
  }, [hideOnPrefixes]);

  useEffect(() => {
    if (hidden || persona !== 'marketing') return;
    const timer = setTimeout(() => setShowPrompt(true), 25000);
    return () => clearTimeout(timer);
  }, [hidden, persona]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, busy]);

  if (hidden) return null;

  function handleOpen() {
    setOpen(true);
    setShowPrompt(false);
    if (messages.length === 0) {
      setMessages([{ role: 'assistant', text: greeting }]);
    }
  }

  async function send(text?: string) {
    const content = (text ?? input).trim();
    if (!content || busy) return;

    const nextHistory = [...messages, { role: 'user' as const, text: content }];
    setMessages(nextHistory);
    setInput('');
    setBusy(true);

    try {
      const result = await postAssistantChat({
        persona,
        message: content,
        history: messages.filter((m) => m.role === 'user' || m.role === 'assistant'),
      });
      setLive(result.providerLive);
      setMessages((prev) => [...prev, { role: 'assistant', text: result.reply }]);
    } catch (e: unknown) {
      setLive(false);
      const msg = e instanceof Error ? e.message : 'Assistant failed.';
      setMessages((prev) => [...prev, { role: 'assistant', text: msg }]);
    } finally {
      setBusy(false);
    }
  }

  const fabBottom = bottomClassName;

  return (
    <>
      {showPrompt && !open && persona === 'marketing' && (
        <div className={cn('fixed right-6 z-40 max-w-[280px] animate-slide-up', fabBottom === 'bottom-6' ? 'bottom-24' : 'bottom-28')}>
          <div
            className="rounded-2xl p-4 shadow-xl"
            style={{
              background: 'rgba(10,14,26,0.96)',
              border: '1px solid rgba(255,255,255,0.1)',
              boxShadow: '0 16px 48px rgba(0,0,0,0.6)',
            }}
          >
            <div className="flex items-start gap-2.5">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-full shrink-0"
                style={{ background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--accent)))' }}
              >
                <Sparkles className="h-4 w-4 text-white" />
              </div>
              <div>
                <p className="text-sm text-white/90 leading-relaxed">{greeting}</p>
                <button onClick={handleOpen} className="mt-2 text-xs font-medium text-primary hover:underline">
                  Start conversation →
                </button>
              </div>
              <button onClick={() => setShowPrompt(false)} className="text-white/30 hover:text-white/70 shrink-0">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <button
        onClick={() => (open ? setOpen(false) : handleOpen())}
        className={cn(
          'fixed right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg transition-all duration-200 hover:scale-110 isolate',
          fabBottom
        )}
        style={{
          background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--accent)))',
          boxShadow: '0 8px 24px hsl(var(--primary)/0.45)',
        }}
        aria-label={`Open ${title}`}
      >
        {open ? <X className="h-6 w-6 relative z-10" /> : <MessageSquare className="h-6 w-6 relative z-10" />}
      </button>

      {open && (
        <div
          className={cn(
            'fixed right-6 z-40 w-[calc(100vw-3rem)] max-w-sm animate-scale-in',
            fabBottom === 'bottom-6' ? 'bottom-24' : 'bottom-28'
          )}
        >
          <div
            className="rounded-2xl overflow-hidden flex flex-col"
            style={{
              maxHeight: '520px',
              background: 'rgba(10, 14, 26, 0.96)',
              border: '1px solid rgba(255,255,255,0.08)',
              boxShadow: '0 32px 80px rgba(0,0,0,0.75)',
            }}
          >
            <div
              className="flex items-center gap-3 px-4 py-3 shrink-0"
              style={{ background: 'rgba(14,22,44,0.98)', borderBottom: '1px solid rgba(255,255,255,0.07)' }}
            >
              <div
                className="flex h-9 w-9 items-center justify-center rounded-full"
                style={{ background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--accent)))' }}
              >
                <Sparkles className="h-4 w-4 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-white leading-tight">{title}</p>
                <p
                  className="text-[11px] font-medium mt-0.5"
                  style={{ color: live ? 'rgba(52,211,153,0.9)' : 'rgba(251,191,36,0.95)' }}
                >
                  {live ? `● ${subtitle}` : '○ Inference offline — contact still available'}
                </p>
              </div>
            </div>

            <div
              ref={scrollRef}
              className="flex-1 overflow-y-auto px-4 py-4 space-y-3 min-h-[200px]"
              style={{ background: 'rgba(8,11,22,0.6)' }}
            >
              {messages.map((m, i) => (
                <div key={i} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                  <div
                    className="max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap"
                    style={
                      m.role === 'user'
                        ? {
                            background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary)/0.8))',
                            color: 'white',
                          }
                        : {
                            background: 'rgba(255,255,255,0.06)',
                            border: '1px solid rgba(255,255,255,0.08)',
                            color: 'rgba(255,255,255,0.88)',
                          }
                    }
                  >
                    {m.text}
                  </div>
                </div>
              ))}
              {busy && (
                <div className="flex justify-start">
                  <div
                    className="rounded-2xl px-3.5 py-2.5 text-sm text-white/70 flex items-center gap-2"
                    style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }}
                  >
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Thinking…
                  </div>
                </div>
              )}
            </div>

            {messages.length <= 1 && suggested.length > 0 && (
              <div className="px-4 pb-3 pt-1 flex flex-wrap gap-1.5" style={{ background: 'rgba(8,11,22,0.6)' }}>
                {suggested.map((s) => (
                  <button
                    key={s}
                    disabled={busy}
                    onClick={() => void send(s)}
                    className="text-[11px] px-2.5 py-1.5 rounded-full disabled:opacity-50"
                    style={{
                      background: 'rgba(255,255,255,0.05)',
                      border: '1px solid rgba(255,255,255,0.1)',
                      color: 'rgba(255,255,255,0.55)',
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            <div
              className="flex items-center gap-2 px-3 py-3 shrink-0"
              style={{ background: 'rgba(14,18,32,0.98)', borderTop: '1px solid rgba(255,255,255,0.07)' }}
            >
              <Input
                placeholder="Ask anything…"
                value={input}
                disabled={busy}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void send();
                }}
                className="h-9 text-sm border-0 text-white placeholder:text-white/30 focus-visible:ring-1 focus-visible:ring-primary/40 rounded-xl"
                style={{ background: 'rgba(255,255,255,0.07)' }}
              />
              <button
                onClick={() => void send()}
                disabled={busy || !input.trim()}
                className="h-9 w-9 shrink-0 rounded-xl flex items-center justify-center disabled:opacity-40"
                style={{
                  background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--accent)))',
                  boxShadow: '0 4px 14px hsl(var(--primary)/0.4)',
                }}
                aria-label="Send"
              >
                <Send className="h-4 w-4 text-white" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
