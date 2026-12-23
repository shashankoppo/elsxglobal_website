'use client';

import { useState, useEffect, useRef } from 'react';
import { MessageSquare, X, Send, Sparkles, Loader2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type AssistantPersona = 'marketing' | 'portal' | 'admin';

type Msg = {
  role: 'assistant' | 'user';
  text: string;
  agentId?: string;
  toolsUsed?: string[];
};

export type ModularAssistantProps = {
  persona: AssistantPersona;
  title: string;
  subtitle?: string;
  greeting: string;
  suggested?: string[];
  hideOnPrefixes?: string[];
  bottomClassName?: string;
};

function AssistantText({ text }: { text: string }) {
  const parts = text.split(/((?:https?:\/\/[^\s]+)|(?:\/(?:admin|portal|vaulthost|contact)(?:\/[^\s]*)?))/g);
  return (
    <>
      {parts.map((part, i) => {
        const href = part.replace(/[),.;]+$/, '');
        const trail = part.slice(href.length);
        if (/^https?:\/\//.test(href) || /^\/(?:admin|portal|vaulthost|contact)/.test(href)) {
          return (
            <span key={i}>
              <a href={href} className="underline text-sky-300 hover:text-white">
                {href}
              </a>
              {trail}
            </span>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

type StreamDone = {
  reply: string;
  providerLive: boolean;
  toolsUsed: string[];
  agentId?: string;
  sessionId?: string | null;
  plan?: string[];
  groundedSources?: string[];
};

async function streamAssistantChat(input: {
  persona: AssistantPersona;
  message: string;
  history: Msg[];
  sessionId: string | null;
  onProgress?: (label: string) => void;
  onToken?: (text: string) => void;
}): Promise<StreamDone> {
  const res = await fetch('/api/assistant/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({
      persona: input.persona,
      message: input.message,
      sessionId: input.sessionId,
      history: input.history.map((m) => ({ role: m.role, content: m.text })),
    }),
  });

  if (!res.ok || !res.body) {
    // Fallback to non-stream JSON endpoint
    const fallback = await fetch('/api/assistant/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        persona: input.persona,
        message: input.message,
        sessionId: input.sessionId,
        history: input.history.map((m) => ({ role: m.role, content: m.text })),
      }),
    });
    const json = await fallback.json().catch(() => ({}));
    if (!fallback.ok || json?.success === false) {
      throw new Error(json?.error?.message || 'Assistant unavailable');
    }
    const data = json.data || {};
    return {
      reply: String(data.reply || '').trim() || 'No reply returned.',
      providerLive: Boolean(data.providerLive),
      toolsUsed: Array.isArray(data.toolsUsed) ? data.toolsUsed.map(String) : [],
      agentId: data.agentId,
      sessionId: data.sessionId,
      plan: data.plan,
      groundedSources: data.groundedSources,
    };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let donePayload: StreamDone | null = null;
  let errorMessage = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split('\n\n');
    buffer = chunks.pop() || '';

    for (const chunk of chunks) {
      const lines = chunk.split('\n');
      let event = 'message';
      let dataLine = '';
      for (const line of lines) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        if (line.startsWith('data:')) dataLine += line.slice(5).trim();
      }
      if (!dataLine) continue;
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(dataLine);
      } catch {
        continue;
      }

      if (event === 'route') {
        input.onProgress?.(`Routing → ${String(data.agentId || 'agent')}`);
      } else if (event === 'plan') {
        const steps = Array.isArray(data.steps) ? data.steps : [];
        input.onProgress?.(`Plan: ${steps.slice(0, 2).join(' · ')}`);
      } else if (event === 'tool_start') {
        input.onProgress?.(`Tool: ${String(data.name || '')}`);
      } else if (event === 'tool_end') {
        input.onProgress?.(
          `Tool ${String(data.name || '')} ${data.ok ? 'ok' : 'failed'}`
        );
      } else if (event === 'token') {
        const text = String(data.text || data.delta || '').trim();
        if (text) input.onToken?.(text);
      } else if (event === 'done') {
        const nested = (data.result as Record<string, unknown> | undefined) || data;
        donePayload = {
          reply: String(nested.reply || data.reply || '').trim() || 'No reply returned.',
          providerLive: Boolean(nested.providerLive ?? data.providerLive),
          toolsUsed: Array.isArray(nested.toolsUsed)
            ? nested.toolsUsed.map(String)
            : Array.isArray(data.toolsUsed)
              ? data.toolsUsed.map(String)
              : [],
          agentId: typeof nested.agentId === 'string'
            ? nested.agentId
            : typeof data.agentId === 'string'
              ? data.agentId
              : undefined,
          sessionId:
            (nested.sessionId as string | null | undefined) ??
            (data.sessionId as string | null | undefined) ??
            null,
          plan: Array.isArray(nested.plan)
            ? nested.plan.map(String)
            : Array.isArray(data.plan)
              ? data.plan.map(String)
              : [],
          groundedSources: Array.isArray(nested.groundedSources)
            ? nested.groundedSources.map(String)
            : Array.isArray(data.groundedSources)
              ? data.groundedSources.map(String)
              : [],
        };
      } else if (event === 'error') {
        errorMessage = String(data.message || 'Agent failed');
      }
    }
  }

  if (donePayload) return donePayload;
  throw new Error(errorMessage || 'Stream ended without a reply');
}

export function ModularAssistant({
  persona,
  title,
  subtitle = 'Multi-agent · LiteLLM · tools',
  greeting,
  suggested = [],
  hideOnPrefixes = [],
  bottomClassName = 'bottom-6',
}: ModularAssistantProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [showPrompt, setShowPrompt] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [live, setLive] = useState(true);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [lastAgent, setLastAgent] = useState<string | null>(null);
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
  }, [messages, busy, progress]);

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

    setMessages((prev) => [...prev, { role: 'user', text: content }]);
    setInput('');
    setBusy(true);
    setProgress('Thinking…');
    let draftStarted = false;

    try {
      const result = await streamAssistantChat({
        persona,
        message: content,
        history: messages.filter((m) => m.role === 'user' || m.role === 'assistant'),
        sessionId,
        onProgress: setProgress,
        onToken: (text) => {
          setProgress('');
          setMessages((prev) => {
            if (!draftStarted) {
              draftStarted = true;
              return [...prev, { role: 'assistant', text }];
            }
            const next = [...prev];
            const last = next[next.length - 1];
            if (last?.role === 'assistant') {
              next[next.length - 1] = { ...last, text };
              return next;
            }
            return [...next, { role: 'assistant', text }];
          });
        },
      });
      setLive(result.providerLive);
      if (result.sessionId) setSessionId(result.sessionId);
      if (result.agentId) setLastAgent(result.agentId);
      setMessages((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        if (last?.role === 'assistant' && draftStarted) {
          next[next.length - 1] = {
            ...last,
            text: result.reply || last.text,
            agentId: result.agentId,
            toolsUsed: result.toolsUsed,
          };
          return next;
        }
        return [
          ...next,
          {
            role: 'assistant',
            text: result.reply,
            agentId: result.agentId,
            toolsUsed: result.toolsUsed,
          },
        ];
      });
    } catch (e: unknown) {
      setLive(false);
      const msg = e instanceof Error ? e.message : 'Assistant failed.';
      setMessages((prev) => {
        if (draftStarted) {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last?.role === 'assistant') {
            next[next.length - 1] = { ...last, text: msg };
            return next;
          }
        }
        return [...prev, { role: 'assistant', text: msg }];
      });
    } finally {
      setBusy(false);
      setProgress('');
    }
  }

  const fabBottom = bottomClassName;

  return (
    <>
      {showPrompt && !open && persona === 'marketing' && (
        <div
          className={cn(
            'fixed right-6 z-40 max-w-[280px] animate-slide-up',
            fabBottom === 'bottom-6' ? 'bottom-24' : 'bottom-28'
          )}
        >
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
                style={{
                  background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--accent)))',
                }}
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
              maxHeight: '560px',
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
                  className="text-[11px] font-medium mt-0.5 truncate"
                  style={{ color: live ? 'rgba(52,211,153,0.9)' : 'rgba(251,191,36,0.95)' }}
                >
                  {live
                    ? `● ${subtitle}${lastAgent ? ` · ${lastAgent}` : ''}`
                    : '○ Inference offline — contact still available'}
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
                    className="max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap"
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
                    {m.role === 'assistant' ? <AssistantText text={m.text} /> : m.text}
                    {m.role === 'assistant' && (m.agentId || (m.toolsUsed && m.toolsUsed.length > 0)) && (
                      <p className="mt-2 text-[10px] opacity-60">
                        {[m.agentId ? `agent:${m.agentId}` : null, m.toolsUsed?.length ? `tools:${m.toolsUsed.join(',')}` : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                </div>
              ))}
              {busy && (
                <div className="flex justify-start">
                  <div
                    className="rounded-2xl px-3.5 py-2.5 text-sm text-white/70 flex items-center gap-2 max-w-[88%]"
                    style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }}
                  >
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                    <span className="truncate">{progress || 'Thinking…'}</span>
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
                placeholder="Ask the agent mesh…"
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
