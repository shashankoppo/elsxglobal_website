import { BillingDeskTabs } from './BillingDeskTabs';

export default function BillingDeskLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <BillingDeskTabs />
      {children}
    </div>
  );
}
