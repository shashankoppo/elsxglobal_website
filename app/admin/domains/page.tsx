'use client';

import { useState } from 'react';
import { useAdmin } from '../layout-client';
import { DomainDesk, type DomainDeskView } from '../components/domain-desk';
import { DomainPricingDesk } from '../components/domain-pricing-desk';

const TABS: Array<[DomainDeskView | 'pricing', string]> = [
  ['overview', 'Overview'], ['domains', 'Domains'], ['transfers', 'Transfers'], ['customers', 'Customers'],
  ['pricing', 'Pricing and policies'], ['sync', 'Sync'], ['api', 'API'], ['activity', 'Activity'],
];

export default function AdminDomainsPage() {
  const context = useAdmin();
  const [view, setView] = useState<DomainDeskView | 'pricing'>('overview');
  if (!context) return null;
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Domains</h1>
      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)} className={`whitespace-nowrap px-3 py-2 text-sm border-b-2 ${view === id ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground'}`}>{label}</button>
        ))}
      </div>
      {view === 'pricing' ? <DomainPricingDesk showToast={context.showToast} /> : null}
      <div hidden={view === 'pricing'}>
        <DomainDesk showToast={context.showToast} view={view === 'pricing' ? 'overview' : view} onView={setView} />
      </div>
    </div>
  );
}
