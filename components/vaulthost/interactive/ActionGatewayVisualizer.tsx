'use client';

import { useState } from 'react';
import { AlertTriangle, ArrowRight, ShieldCheck } from 'lucide-react';

type WalkthroughStep = {
  id: string;
  title: string;
  surface: string;
  gate: string;
  outcome: string;
};

const STEPS: WalkthroughStep[] = [
  {
    id: 'ticket',
    title: 'Open a support ticket from the portal assistant',
    surface: 'Signed-in portal chat',
    gate: 'Tier 1 allowlisted write: platform create_ticket',
    outcome:
      'The assistant may create the ticket. The Action Gateway auto-approves that allowlisted write and writes an audit row. This is not a DNS, billing, or hypervisor change.',
  },
  {
    id: 'dns-record',
    title: 'Save a DNS record on the signed-in DNS desk',
    surface: 'Portal DNS desk, not the website assistant',
    gate: 'Tier 1 create_record stays confirmation-gated',
    outcome:
      'The first POST returns require_confirmation. The desk shows a confirmation modal. The record is saved only after the same user confirms. An assistant proposal does not skip that modal.',
  },
  {
    id: 'tier2',
    title: 'A medium-risk mutation such as restart or deploy',
    surface: 'Action Gateway intent plane',
    gate: 'Tier 2 requires a step-up challenge. AGENTS.md treats medium-risk as admin approval.',
    outcome:
      'The gateway returns require_step_up_auth. The website assistant and the portal assistant cannot approve that challenge. The mutation stays held.',
  },
  {
    id: 'tier3',
    title: 'A destructive delete or deprovision',
    surface: 'Staff approval queue',
    gate: 'Tier 3 dual-control: two distinct staff approvals',
    outcome:
      'The request is enqueued. The first staff signer records approval only. A second distinct staff signer is required before execute. The same person cannot be both signers. This walkthrough never executes the delete.',
  },
];

export function ActionGatewayVisualizer() {
  const [activeId, setActiveId] = useState(STEPS[0].id);
  const step = STEPS.find((s) => s.id === activeId) || STEPS[0];

  return (
    <div className="v4-panel p-6 rounded-3xl border-hairline bg-ink-surface/90 space-y-6">
      <div className="flex items-start gap-3">
        <div className="p-2.5 rounded-xl bg-signal/10 border border-signal/30 text-signal shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-xl font-medium text-text-primary-v4">Action Gateway walkthrough</h3>
          <p className="text-xs text-text-muted-v4 mt-1 leading-relaxed">
            This panel is a teaching walkthrough of shipped gates. It does not call production APIs, does not
            mint confirmation tokens, and does not pretend an unsupervised agent mutated DNS, compute, or
            billing. Live writes still go through the signed-in desks or staff queues.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {STEPS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setActiveId(s.id)}
            className={`p-3.5 text-left rounded-2xl border transition-all ${
              activeId === s.id
                ? 'border-signal bg-signal/10'
                : 'border-hairline bg-ink-surface-2 hover:border-hairline-2'
            }`}
          >
            <div className="text-[10px] font-mono uppercase tracking-wider text-text-muted-v4 mb-1">
              {s.surface}
            </div>
            <div className="text-xs font-semibold text-text-primary-v4">{s.title}</div>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl border border-hairline bg-ink-surface-2">
          <div className="text-[10px] font-mono uppercase tracking-wider text-signal mb-2">1. Who asked</div>
          <p className="text-xs text-text-secondary-v4 leading-relaxed">{step.surface}</p>
        </div>
        <div className="p-4 rounded-2xl border border-hairline bg-ink-surface-2">
          <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-400 mb-2">2. Gate</div>
          <p className="text-xs text-text-secondary-v4 leading-relaxed">{step.gate}</p>
        </div>
        <div className="p-4 rounded-2xl border border-hairline bg-ink-surface-2">
          <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 mb-2 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" /> 3. What actually happens
          </div>
          <p className="text-xs text-text-secondary-v4 leading-relaxed">{step.outcome}</p>
        </div>
      </div>

      <p className="text-[11px] font-mono text-text-muted-v4 flex items-center gap-2">
        <ArrowRight className="w-3.5 h-3.5 text-signal" />
        Dual-control is the product. A chat reply is not an infrastructure autopilot.
      </p>
    </div>
  );
}
