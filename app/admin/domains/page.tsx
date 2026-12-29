'use client';

import { useState } from 'react';
import { useAdmin } from '../layout-client';
import { DomainDesk } from '../components/domain-desk';
import { DomainPricingDesk } from '../components/domain-pricing-desk';

export default function AdminDomainsPage() {
  const context = useAdmin();
  const [view, setView] = useState<'operations' | 'pricing'>('operations');
  if (!context) return null;
  return (
    <div className="space-y-4">
      <div role="tablist" className="flex gap-1 border-b border-border">
        {([['operations', 'Operations'], ['pricing', 'Pricing and policies']] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)} className={`px-3 py-2 text-sm border-b-2 ${view === id ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground'}`}>{label}</button>
        ))}
      </div>
      {view === 'operations' ? <DomainDesk showToast={context.showToast} /> : <DomainPricingDesk showToast={context.showToast} />}
    </div>
  );
}
