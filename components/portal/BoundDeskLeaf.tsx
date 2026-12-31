'use client';

import { useCallback, useEffect, useState } from 'react';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { DeskConsole } from '@/components/portal/DeskConsole';
import { AccessSettingsConsole } from '@/components/portal/desks/access-settingsConsole';
import { ApiTokensConsole } from '@/components/portal/desks/api-tokensConsole';
import { MembersConsole } from '@/components/portal/desks/membersConsole';
import { ProfileConsole } from '@/components/portal/desks/profileConsole';
import { AccountProductLeaf } from '@/components/portal/leaves/AccountProductLeaf';
import { ZeroTrustDeskLeaf } from '@/components/zerotrust/ZeroTrustDeskLeaf';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { apiErrorMessage, deskContract, extractDeskRows, type DeskRow } from '@/lib/portal/desk-contract';
import { deskActionBody, deskComms, deskCreateBody } from '@/lib/portal/desk-comms';
import { useDeskSync } from '@/hooks/use-desk-sync';

const PRODUCT_DESKS = new Set([
  'domain-list',
  'email-routing',
  'analytics',
  'usage',
  'alerts',
  'integration-apps',
  'oss-stack',
]);

function fallbackRows(payload: unknown): DeskRow[] {
  const extracted = extractDeskRows(payload);
  if (extracted.length) return extracted;
  const root = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const data = root.data && typeof root.data === 'object' ? (root.data as Record<string, unknown>) : root;
  const profile = data.profile && typeof data.profile === 'object' ? (data.profile as Record<string, unknown>) : null;
  if (profile) {
    return [{
      id: String(profile.id || 'profile'),
      name: String(profile.display_name || profile.email || 'Profile'),
      status: 'recorded',
      environment: null,
      metadata: profile,
    }];
  }
  if (typeof data.email === 'string' || typeof root.email === 'string') {
    return [{
      id: 'whoami',
      name: String(data.email || root.email),
      status: String(data.staffRole || root.staffRole || 'signed-in'),
      environment: null,
      metadata: { ...root, ...data },
    }];
  }
  return [];
}

function GenericBoundLeaf({ deskId, leaf }: { deskId: string; leaf: string }) {
  const service = catalogServiceById(deskId);
  const contract = service ? deskContract(service) : null;
  const plan = service ? deskComms(service) : null;
  const [rows, setRows] = useState<DeskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const path = service?.href || '/portal';

  const load = useCallback(async () => {
    if (!plan) return;
    setLoading(true);
    try {
      const res = await fetch(plan.api.list, { cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(apiErrorMessage(json, 'This desk could not be loaded. Retry on this leaf.'));
      } else {
        setError(null);
        setRows(fallbackRows(json));
      }
    } catch {
      setError('This desk could not be loaded. Check the connection and retry.');
    }
    setLoading(false);
  }, [plan]);

  const { live } = useDeskSync({ path, onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  if (!service || !contract || !plan) {
    return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  }
  if (!contract.leaves.some((item) => item.id === leaf)) {
    return (
      <ConsoleEmpty
        title="Unknown leaf"
        hint="That sub-page is not on this desk. Use the desk tabs to open a listed leaf."
      />
    );
  }

  async function create(input: { name: string; environment: string; metadata: Record<string, string> }) {
    if (!plan?.writable) {
      setError('This desk is a read. Writes stay on the owning console.');
      return;
    }
    const res = await fetch(plan.api.create, {
      method: plan.id === 'profile' ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(deskCreateBody(plan, input)),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      setError(apiErrorMessage(json, 'The record was not saved.'));
      return;
    }
    await load();
  }

  async function run(row: DeskRow, action: string, payload?: Record<string, string>) {
    if (!plan) return;
    const method = plan.id === 'alerts' ? 'PATCH' : plan.id === 'profile' ? 'PUT' : 'POST';
    const res = await fetch(plan.api.action, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(deskActionBody(plan, row.id, action, payload)),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      setError(apiErrorMessage(json, 'The desk action was not saved.'));
    }
    await load();
  }

  async function remove(row: DeskRow) {
    if (!plan?.writable) return;
    const res = await fetch(`${plan.api.remove}?id=${encodeURIComponent(row.id)}`, { method: 'DELETE' });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      setError(apiErrorMessage(json, 'The record was not deleted.'));
    }
    await load();
  }

  return (
    <DeskConsole
      contract={contract}
      leaf={leaf}
      rows={rows}
      events={[]}
      loading={loading}
      error={error}
      live={live}
      backendNote={plan.honesty}
      onRefresh={() => void load()}
      onCreate={create}
      onAction={run}
      onDelete={remove}
    />
  );
}

export function BoundDeskLeaf({ deskId, leaf }: { deskId: string; leaf: string }) {
  if (deskId === 'profile') return <ProfileConsole leaf={leaf} />;
  if (deskId === 'members') return <MembersConsole leaf={leaf} />;
  if (deskId === 'api-tokens') return <ApiTokensConsole leaf={leaf} />;
  if (deskId === 'access-settings') return <AccessSettingsConsole leaf={leaf} />;
  if (deskId === 'access') return <ZeroTrustDeskLeaf deskId="access" leaf={leaf} />;
  if (deskId === 'zt-overview') return <ZeroTrustDeskLeaf deskId="zt-overview" leaf={leaf} />;
  if (PRODUCT_DESKS.has(deskId)) {
    return <AccountProductLeaf deskId={deskId} leaf={leaf} />;
  }
  return <GenericBoundLeaf deskId={deskId} leaf={leaf} />;
}
