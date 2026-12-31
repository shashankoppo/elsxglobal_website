'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { apiErrorMessage } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { createClient } from '@/lib/supabase/client';

const KIND = 'access-settings';

type Entity = { entityType: string; entityId: string; role: string; source: string };
type Grant = { id: string; action: string; status: string; expires_at: string | null };

export function AccessSettingsConsole({ leaf }: { leaf?: string }) {
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const activeLeaf = leaf || 'overview';
  const [email, setEmail] = useState('');
  const [userId, setUserId] = useState('');
  const [staffRole, setStaffRole] = useState('');
  const [aal, setAal] = useState('');
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [entities, setEntities] = useState<Entity[]>([]);
  const [grants, setGrants] = useState<Grant[]>([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const loadedOnce = useRef(false);
  const loadInFlight = useRef(false);

  const load = useCallback(async (quiet = false) => {
    if (loadInFlight.current && quiet) return;
    loadInFlight.current = true;
    if (!quiet || !loadedOnce.current) setLoading(true);
    try {
      const supabase = createClient();
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) {
        setConnected(false);
        setError('Sign in to load access settings.');
        return;
      }

      try {
        const aalRes = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        setAal(`${aalRes.data?.currentLevel || 'unknown'} → ${aalRes.data?.nextLevel || 'unknown'}`);
        const factors = await supabase.auth.mfa.listFactors();
        setMfaEnabled(Boolean(factors.data?.totp?.some((factor) => factor.status === 'verified')));
      } catch {
        setAal('');
        setMfaEnabled(false);
      }

      const res = await fetch('/api/iam/whoami', { cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (res.ok) {
        const payload = json?.data && typeof json.data === 'object' ? json.data : json;
        setConnected(true);
        setError(null);
        setEmail(String(payload?.email || authData.user.email || ''));
        setUserId(String(payload?.userId || authData.user.id || ''));
        setStaffRole(String(payload?.staffRole || 'none'));
        setEntities(Array.isArray(payload?.entities) ? payload.entities : []);
        setGrants(Array.isArray(payload?.pamGrants) ? payload.pamGrants : []);
        loadedOnce.current = true;
        return;
      }
      setConnected(false);
      setEmail(authData.user.email || '');
      setUserId(authData.user.id);
      setStaffRole('');
      setEntities([]);
      setGrants([]);
      setError(apiErrorMessage(json, res.status === 401 ? 'Authenticator verification may be required.' : 'Access settings could not be loaded.'));
    } finally {
      loadInFlight.current = false;
      setLoading(false);
    }
  }, []);

  const { live } = useDeskSync({ path: '/portal/access', onRemoteChange: () => void load(true) });

  useEffect(() => {
    void load();
  }, [load]);

  const filteredEntities = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entities;
    return entities.filter((row) => `${row.entityType} ${row.entityId} ${row.role} ${row.source}`.toLowerCase().includes(q));
  }, [entities, search]);

  const filteredGrants = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return grants;
    return grants.filter((row) => `${row.action} ${row.status} ${row.id}`.toLowerCase().includes(q));
  }, [grants, search]);

  if (!service) return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  if (leaf && !leaves.some((item) => item.id === leaf) && !['records', 'events'].includes(leaf)) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on this desk." />;
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Access settings"
        description="Staff rights come from app_metadata on the server identity record. Organization roles never grant staff admin."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/access', label: 'Access' },
        ]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <ProviderStatusBanner
        connected={connected}
        provider="IAM identity"
        detail={connected ? 'Whoami loaded staff role, entity bindings, and PAM grants.' : 'IAM whoami is unavailable. The desk shows the whoami API error. Session revoke is not offered here.'}
      />
      <div className="grid gap-2 sm:grid-cols-4">
        <HonestMeter label="Staff role" value={loading ? null : staffRole || 'none'} />
        <HonestMeter label="MFA" value={loading ? null : mfaEnabled ? 'enabled' : 'off'} />
        <HonestMeter label="Entities" value={loading ? null : entities.length} />
        <HonestMeter label="PAM grants" value={loading ? null : grants.length} />
      </div>
      <p className="text-xs text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'}. This desk reads the signed-in identity. Enterprise SSO is not attached.</p>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading access…</p> : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter access" />

      {(activeLeaf === 'overview' || activeLeaf === 'records' || activeLeaf === 'identity') && !loading ? (
        <div className="space-y-3">
          <p className="text-sm">
            Signed in as {email || 'unknown'}
            {userId ? ` · user ${userId}` : ''}
            {aal ? ` · AAL ${aal}` : ''}
          </p>
          {filteredEntities.length === 0 ? (
            <ConsoleEmpty title="No entity bindings" hint="Customer self-binding appears after the identity record loads." />
          ) : (
            <div className="overflow-x-auto rounded border border-hairline">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-text-muted-v4">
                  <tr>
                    <th className="p-2">Entity</th>
                    <th className="p-2">Id</th>
                    <th className="p-2">Role</th>
                    <th className="p-2">Source</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEntities.map((row, index) => (
                    <tr key={`${row.entityType}-${row.entityId}-${index}`} className="border-t border-hairline">
                      <td className="p-2">{row.entityType}</td>
                      <td className="p-2">{row.entityId}</td>
                      <td className="p-2">{row.role}</td>
                      <td className="p-2">{row.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {activeLeaf === 'settings' && !loading ? (
        <div className="space-y-3 rounded border border-hairline p-4 text-sm">
          <p>
            Signed in as {email || 'unknown'}
            {aal ? ` · AAL ${aal}` : ''}
            {mfaEnabled ? ' · authenticator TOTP enabled' : ' · authenticator TOTP off'}
          </p>
          <p>Staff role {staffRole || 'none'} is read from app_metadata on the server identity record.</p>
          <p>Authenticator enrollment and password changes live on profile security.</p>
          <p>
            <Link href="/portal/profile/settings" className="underline">
              Open profile security
            </Link>
          </p>
          <ConsoleBtn
            disabled={loading}
            onClick={() => {
              const supabase = createClient();
              void supabase.auth.signOut().then(() => {
                window.location.href = '/portal/login';
              });
            }}
          >
            Sign out this session
          </ConsoleBtn>
          <p className="text-xs text-text-muted-v4">This desk signs out the current browser session only. A list of other device sessions is not attached. Enterprise SSO is not attached.</p>
        </div>
      ) : null}

      {(activeLeaf === 'events' || activeLeaf === 'grants') && !loading ? (
        filteredGrants.length === 0 ? (
          <ConsoleEmpty title="No PAM grants" hint="Empty stays empty until a privileged grant is recorded." />
        ) : (
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Grant</th>
                  <th className="p-2">Action</th>
                  <th className="p-2">Status</th>
                  <th className="p-2">Expires</th>
                </tr>
              </thead>
              <tbody>
                {filteredGrants.map((row) => (
                  <tr key={row.id} className="border-t border-hairline">
                    <td className="p-2">{row.id}</td>
                    <td className="p-2">{row.action}</td>
                    <td className="p-2">{row.status}</td>
                    <td className="p-2">{row.expires_at || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}
    </div>
  );
}

export default AccessSettingsConsole;
