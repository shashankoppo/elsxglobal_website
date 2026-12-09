'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Zap } from 'lucide-react';

const SAMPLE = `// Sample only. This editor does not run on an edge isolate.
export default {
  async fetch(request: Request): Promise<Response> {
    return Response.json({
      note: 'No colo, latency, or client address is measured here.'
    });
  }
};`;

export function WorkersPlayground() {
  const [code, setCode] = useState(SAMPLE);
  const [copied, setCopied] = useState(false);

  return (
    <div className="v4-panel rounded-3xl border border-hairline overflow-hidden bg-ink">
      <div className="p-4 border-b border-hairline">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-signal" />
          <h3 className="text-sm font-semibold text-text-primary-v4">Worker sample</h3>
        </div>
        <p className="text-[11px] text-text-muted-v4 mt-1">
          There is no live isolate on this page. PoP names and millisecond timings are not published.
        </p>
      </div>
      <div className="p-4">
        <textarea
          value={code}
          onChange={(event) => setCode(event.target.value)}
          spellCheck={false}
          rows={12}
          className="w-full bg-ink-surface font-mono text-xs text-green-400 p-3 rounded-xl border border-hairline outline-none resize-y"
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(code);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline text-xs"
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy sample'}
          </button>
          <Link href="/portal/cloud/workers" className="inline-flex items-center px-3 py-1.5 rounded-lg v4-btn-primary text-xs font-semibold">
            Open the portal
          </Link>
        </div>
      </div>
    </div>
  );
}
