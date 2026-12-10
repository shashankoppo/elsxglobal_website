'use client';

import { useState } from 'react';
import { adminFetch } from '../components/admin-fetch';

type Line = { kind: 'in' | 'out'; text: string };

export default function SystemTerminalPage() {
  const [lines, setLines] = useState<Line[]>([
    { kind: 'out', text: 'ELSxGlobal system terminal. Type help. Shell and SQL are not available.' },
  ]);
  const [command, setCommand] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    const text = command.trim();
    if (!text || busy) return;
    setCommand('');
    setLines((prev) => [...prev, { kind: 'in', text }]);
    setBusy(true);
    const res = await adminFetch('system-terminal', { command: text });
    const json = await res.json().catch(() => ({}));
    const output = (json as { output?: string; error?: string }).output || (json as { error?: string }).error || 'no output';
    setLines((prev) => [...prev, { kind: 'out', text: output }]);
    setBusy(false);
  }

  return (
    <div className="p-6 max-w-3xl space-y-3">
      <h1 className="text-xl font-semibold">System terminal</h1>
      <p className="text-sm text-muted-foreground">
        Audited commands for this platform: health, orders, mail, console, and API reload. It is not a server shell.
      </p>
      <div className="rounded-xl bg-black text-green-400 font-mono text-xs p-4 min-h-64 whitespace-pre-wrap">
        {lines.map((line, index) => (
          <div key={`${index}-${line.text.slice(0, 12)}`}>{line.kind === 'in' ? `$ ${line.text}` : line.text}</div>
        ))}
      </div>
      <form onSubmit={run} className="flex gap-2">
        <input
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          placeholder="help"
          className="flex-1 rounded border border-border bg-background px-3 py-2 font-mono text-sm"
          autoFocus
        />
        <button type="submit" disabled={busy} className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black">
          Run
        </button>
      </form>
    </div>
  );
}
