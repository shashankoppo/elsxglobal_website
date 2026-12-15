'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type Sop = {
  id: string;
  slug: string;
  title: string;
  category: string;
  audience: string;
  risk_tier: number;
  summary: string;
  kb_slug: string | null;
  steps?: Array<{ step_order: number; title: string; body: string; is_human_gate: boolean }>;
};

export default function PortalSopsPage() {
  const [sops, setSops] = useState<Sop[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    (async () => {
      const res = await fetch('/api/platform/sops?audience=all&status=published&steps=1');
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error?.message || 'Could not load SOPs');
        return;
      }
      const rows = (json.data?.sops || []).filter(
        (s: Sop) => s.audience === 'customer' || s.audience === 'reseller' || s.audience === 'partner' || s.audience === 'public'
      );
      setSops(rows);
    })();
  }, []);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Operating guides</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Published procedures for your account type. Staff runbooks stay in the admin SOP console.
        </p>
      </div>
      {err && <p className="text-sm text-rose-400">{err}</p>}
      <ul className="space-y-3">
        {sops.map((s) => (
          <li key={s.id} className="rounded border border-border p-4">
            <button type="button" className="w-full text-left" onClick={() => setOpen(open === s.slug ? null : s.slug)}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium">{s.title}</span>
                <span className="text-xs text-muted-foreground font-mono">
                  {s.category} · tier {s.risk_tier}
                </span>
              </div>
              <p className="text-sm text-muted-foreground mt-1">{s.summary}</p>
            </button>
            {open === s.slug && (
              <div className="mt-3 space-y-2 border-t border-border pt-3">
                <ol className="list-decimal pl-5 text-sm space-y-2">
                  {(s.steps || []).map((st) => (
                    <li key={st.step_order}>
                      <span className="font-medium">{st.title}</span>
                      {st.is_human_gate && <span className="text-amber-400 text-xs ml-2">needs human</span>}
                      <p className="text-muted-foreground">{st.body}</p>
                    </li>
                  ))}
                </ol>
                {s.kb_slug && (
                  <Link href={`/vaulthost/kb/${s.kb_slug}`} className="text-sm text-signal inline-block">
                    Related knowledge base article →
                  </Link>
                )}
              </div>
            )}
          </li>
        ))}
        {!sops.length && !err && <li className="text-sm text-muted-foreground">No published customer/reseller SOPs yet.</li>}
      </ul>
      <p className="text-xs text-muted-foreground">
        Resellers: also see <Link href="/portal/reseller" className="text-signal">Reseller console</Link> ·{' '}
        <Link href="/vaulthost/kb" className="text-signal">
          Knowledge base
        </Link>
      </p>
    </div>
  );
}
