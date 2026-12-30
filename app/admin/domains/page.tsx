'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAdmin } from '../layout-client';
import { DomainDesk, type DomainDeskView } from '../components/domain-desk';
import { DomainPricingDesk } from '../components/domain-pricing-desk';

type View = DomainDeskView | 'pricing';
const TABS: Array<[View, string]> = [
  ['overview', 'Overview'], ['domains', 'Domains'], ['sales', 'Sales and margins'], ['quote', 'Quote'], ['transfers', 'Transfers'], ['customers', 'Customers'],
  ['pricing', 'Pricing and policies'], ['sync', 'Sync'], ['api', 'API'], ['activity', 'Activity log'],
];

export default function AdminDomainsPage() {
  const context = useAdmin();
  const [view, setViewState] = useState<View>('overview');
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get('view');
    if (v && TABS.some(([id]) => id === v)) setViewState(v as View);
  }, []);
  const setView = useCallback((v: View) => {
    setViewState(v);
    const url = new URL(window.location.href);
    if (v === 'overview') url.searchParams.delete('view'); else url.searchParams.set('view', v);
    window.history.replaceState(window.history.state, '', url.href);
  }, []);
  if (!context) return null;
  const canPrice = (context.admin?.permissions || []).includes('admin.plans.write');
  const tabs = TABS.filter(([id]) => id !== 'pricing' || canPrice);
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Domains</h1>
      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-border">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)} className={`whitespace-nowrap px-3 py-2 text-sm border-b-2 ${view === id ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground'}`}>{label}</button>
        ))}
      </div>
      {view === 'pricing' && canPrice ? <DomainPricingDesk showToast={context.showToast} /> : null}
      <div hidden={view === 'pricing' && canPrice}>
        <DomainDesk showToast={context.showToast} view={view === 'pricing' ? 'overview' : view} onView={setView} />
      </div>
    </div>
  );
}
