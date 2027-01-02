'use client';

import { useCallback, useEffect, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { useLeafGatewayConfirm, withGatewayOptions } from '@/components/portal/leaves/LeafGatewayConfirm';
import { asList, dataOf, getJson, mutationError, sendJson, text } from '@/components/portal/leaves/leafHttp';

const HONESTY =
  'Workflows stay on the automation server attached to this deployment. Empty stays empty. Execution counts appear only when the server returns them.';

export default function AutomationDeskPage() {
  const [workflows, setWorkflows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const gateway = useLeafGatewayConfirm({ onSettled: () => load() });

  const load = useCallback(async () => {
    setLoading(true);
    const result = await getJson('/api/cloud/automation');
    if (!result.ok) {
      setError(mutationError(result, 'Workflows could not be loaded.', 'Purchase a paid cloud plan before opening Automation.'));
      setWorkflows([]);
    } else {
      setError(null);
      setWorkflows(asList(dataOf(result.json).workflows));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createWorkflow(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!name.trim()) return;
    setBusy(true);
    const result = await sendJson(
      '/api/cloud/automation',
      'POST',
      withGatewayOptions({ action: 'create', name: name.trim() }, tokens),
    );
    setBusy(false);
    if (gateway.capture(result.json, (next) => createWorkflow(next))) return;
    if (!result.ok || result.status === 202) {
      setError(mutationError(result, 'The workflow is waiting for confirmation on this desk.', 'Purchase a paid cloud plan before creating a workflow.'));
      return;
    }
    setNotice('Workflow recorded.');
    setName('');
    await load();
  }

  async function toggleWorkflow(
    row: Record<string, unknown>,
    tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string },
  ) {
    const id = text(row.id);
    const active = Boolean(row.active);
    setBusy(true);
    const result = await sendJson(
      '/api/cloud/automation',
      'POST',
      withGatewayOptions({ action: 'toggle', id, active: !active }, tokens),
    );
    setBusy(false);
    if (gateway.capture(result.json, (next) => toggleWorkflow(row, next))) return;
    if (!result.ok || result.status === 202) {
      setError(mutationError(result, 'The workflow change is waiting for confirmation on this desk.', 'Purchase a paid cloud plan before changing a workflow.'));
      return;
    }
    setNotice(active ? 'Workflow deactivated.' : 'Workflow activated.');
    await load();
  }

  async function removeWorkflow(
    row: Record<string, unknown>,
    tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string },
  ) {
    const id = text(row.id);
    if (!tokens && !window.confirm(`Delete workflow ${text(row.name, id)}?`)) return;
    setBusy(true);
    const result = await sendJson(`/api/cloud/automation?id=${encodeURIComponent(id)}`, 'DELETE', withGatewayOptions({}, tokens));
    setBusy(false);
    if (gateway.capture(result.json, (next) => removeWorkflow(row, next))) return;
    if (!result.ok || result.status === 202) {
      setError(mutationError(result, 'The workflow delete is waiting for staff approval.', 'Purchase a paid cloud plan before deleting a workflow.'));
      return;
    }
    setNotice('Workflow deleted.');
    await load();
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Automation"
        description="Create, activate, and delete workflows on the automation server for this account."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/compute', label: 'Compute' },
          { label: 'Automation' },
        ]}
      />
      <p className="rounded border border-hairline bg-ink-surface px-3 py-2 text-xs text-text-secondary-v4">{HONESTY}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <HonestMeter label="Workflows" value={loading ? null : workflows.length} />
        <HonestMeter label="Active" value={loading ? null : workflows.filter((row) => Boolean(row.active)).length} />
      </div>
      {error ? <p className="text-sm text-error">{error}</p> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      <ConsoleToolbar>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Workflow name"
          className="h-8 rounded border border-hairline bg-background px-2 text-sm"
        />
        <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void createWorkflow()}>
          Create workflow
        </ConsoleBtn>
        <ConsoleBtn disabled={loading} onClick={() => void load()}>
          Refresh
        </ConsoleBtn>
      </ConsoleToolbar>
      {loading ? <p className="text-sm text-text-muted-v4">Loading workflows…</p> : null}
      {!loading && workflows.length === 0 ? (
        <ConsoleEmpty title="No workflows" hint="Create a workflow to store it on the automation server." />
      ) : (
        <ul className="space-y-2">
          {workflows.map((row) => (
            <li key={text(row.id)} className="flex items-center justify-between rounded border border-hairline p-3">
              <div>
                <p className="text-sm font-medium">{text(row.name, 'Workflow')}</p>
                <p className="text-xs text-text-muted-v4">{Boolean(row.active) ? 'Active' : 'Inactive'}</p>
              </div>
              <div className="flex gap-2">
                <ConsoleBtn disabled={busy} onClick={() => void toggleWorkflow(row)}>
                  {Boolean(row.active) ? 'Deactivate' : 'Activate'}
                </ConsoleBtn>
                <ConsoleBtn disabled={busy} onClick={() => void removeWorkflow(row)}>
                  Delete
                </ConsoleBtn>
              </div>
            </li>
          ))}
        </ul>
      )}
      {gateway.modal}
    </div>
  );
}
