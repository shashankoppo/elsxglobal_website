'use client';

import Link from 'next/link';
import { useAdmin } from '../layout-client';
import { CloudResourceConsole } from '../components/cloud-resource-console';

export default function AdminAiGovernancePage() {
  const context = useAdmin();
  if (!context) return null;
  return (
    <div className="space-y-4">
      <div className="mx-6 mt-6 rounded-xl border border-border p-4 text-sm">
        <p className="font-medium">LiteLLM control plane</p>
        <p className="text-muted-foreground mt-1">
          Provider rows below are inventory. Live proxy health, master key, and model list live under{' '}
          <Link href="/admin/settings-provisioning/" className="text-signal underline">
            Settings → Provisioning
          </Link>
          . Customer chat is entitled beta via <code className="text-xs">/api/cloud/ai-gateway</code> — no fabricated
          spend or cache hit rates here.
        </p>
      </div>
      <CloudResourceConsole kind="ai_providers" showToast={context.showToast} />
    </div>
  );
}
