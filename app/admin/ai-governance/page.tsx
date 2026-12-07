'use client';

import { useAdmin } from '../layout-client';
import { AiGovernanceTab } from '../components/ai-governance-tab';
import { DemoNotLiveBanner } from '../components/demo-banner';

export default function AdminAiGovernancePage() {
  const context = useAdmin();
  if (!context) return null;
  const { showToast } = context;

  return (
    <div>
      <DemoNotLiveBanner surface="AI Governance" />
      <AiGovernanceTab showToast={showToast} />
    </div>
  );
}
