'use client';

import { useEffect, useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { Field, LeafShell, LeafTable, Unsupported, inputClass } from '@/components/portal/leaves/LeafShell';
import { asList, asRecord, dataOf, getJson, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';

export function ProfileLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/profile', '/api/portal/profile');
  const profile = asRecord(dataOf(state.payload).profile);
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState('');
  const [company, setCompany] = useState('');
  const [gstin, setGstin] = useState('');
  const [keys, setKeys] = useState<Record<string, unknown>[]>([]);

  useEffect(() => {
    setDisplayName(text(profile.display_name));
    setPhone(text(profile.phone));
    setCountry(text(profile.country));
    setCompany(text(profile.company));
    setGstin(text(profile.gstin));
  }, [profile.display_name, profile.phone, profile.country, profile.company, profile.gstin]);

  async function save() {
    state.setBusy(true);
    const result = await sendJson('/api/portal/profile', 'PUT', {
      display_name: displayName,
      phone,
      country,
      company,
      gstin,
    });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    else state.setNotice('Profile saved.');
    await state.load();
  }

  async function loadKeys() {
    const result = await getJson('/api/portal/api-keys');
    if (!result.ok) state.setError(result.error);
    else setKeys(asList(dataOf(result.json).keys));
  }

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      refreshing={state.refreshing}
      hasData={state.hasData}
      error={state.error}
      notice={state.notice}
      honesty="Profile writes stay on the signed-in user."
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner connected={!state.error} provider="Profile" detail="Profile writes stay on the signed-in user." />
      <HonestMeter label="Display name" value={displayName || null} />
      {leaf === 'records' || leaf === 'details' || leaf === 'settings' || leaf === 'security' || leaf === 'overview' ? (
        <div className="max-w-lg space-y-2 rounded border border-hairline p-3">
          <Field label="Display name">
            <input className={inputClass} value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
          </Field>
          <Field label="Phone">
            <input className={inputClass} value={phone} onChange={(event) => setPhone(event.target.value)} />
          </Field>
          <Field label="Country">
            <input className={inputClass} value={country} onChange={(event) => setCountry(event.target.value)} />
          </Field>
          <Field label="Company">
            <input className={inputClass} value={company} onChange={(event) => setCompany(event.target.value)} />
          </Field>
          <Field label="GSTIN">
            <input className={inputClass} value={gstin} onChange={(event) => setGstin(event.target.value)} />
          </Field>
          <ConsoleBtn variant="primary" disabled={state.busy} onClick={() => void save()}>
            Save profile
          </ConsoleBtn>
        </div>
      ) : null}
      {leaf === 'events' || leaf === 'keys' ? (
        <div className="space-y-3">
          <ConsoleBtn onClick={() => void loadKeys()}>Load API keys</ConsoleBtn>
          <LeafTable
            columns={['Name', 'Prefix', 'Last used']}
            rows={keys.map((row) => ({
              id: text(row.id),
              cells: [text(row.name), text(row.key_prefix, text(row.prefix, '—')), text(row.last_used_at, '—')],
            }))}
            emptyTitle="No API keys loaded"
            emptyHint="Load keys to list account tokens. Secrets are omitted after create."
          />
        </div>
      ) : null}
    </LeafShell>
  );
}

export function MembersLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/organization', '/api/portal/organizations');
  const payload = dataOf(state.payload);
  const memberships = asList(payload.memberships);
  const invites = asList(payload.pendingInvites);
  const [search, setSearch] = useState('');
  const [orgName, setOrgName] = useState('');
  const [orgId, setOrgId] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('viewer');
  const [members, setMembers] = useState<Record<string, unknown>[]>([]);
  const selected = memberships.find((row) => text(row.org_id, text(asRecord(row.organizations).id, text(row.id))) === orgId) || memberships[0] || null;
  const selectedOrgId = selected ? text(selected.org_id, text(asRecord(selected.organizations).id)) : '';

  useEffect(() => {
    if (selectedOrgId) void loadMembers(selectedOrgId);
    // Load seats for the selected organization.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOrgId, state.loading]);

  async function loadMembers(id: string) {
    const result = await sendJson('/api/portal/organizations', 'POST', { action: 'list_members', org_id: id });
    if (!result.ok) {
      state.setError(result.error);
      setMembers([]);
      return;
    }
    setMembers(asList(dataOf(result.json).members));
  }

  async function createOrg() {
    state.setBusy(true);
    const result = await sendJson('/api/portal/organizations', 'POST', { action: 'create', name: orgName.trim() });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  async function invite() {
    if (!selectedOrgId) return;
    state.setBusy(true);
    const result = await sendJson('/api/portal/organizations', 'POST', {
      action: 'invite',
      org_id: selectedOrgId,
      email: email.trim(),
      role,
    });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    await loadMembers(selectedOrgId);
    await state.load();
  }

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      refreshing={state.refreshing}
      hasData={state.hasData}
      error={state.error}
      notice={state.notice}
      honesty="Members are organization seats on this account."
      metrics={[{ label: 'Organizations', value: memberships.length }]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner connected={!state.error} provider="Organizations" detail="Members are organization seats on this account." />
      <HonestMeter label="Organizations" value={memberships.length} />
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter organizations">
        <select
          className={inputClass}
          value={selectedOrgId}
          onChange={(event) => {
            setOrgId(event.target.value);
            void loadMembers(event.target.value);
          }}
        >
          {memberships.map((row) => {
            const org = asRecord(row.organizations);
            const id = text(row.org_id, text(org.id));
            return (
              <option key={id} value={id}>
                {text(org.name, id)}
              </option>
            );
          })}
        </select>
      </ConsoleToolbar>
      {leaf === 'records' || leaf === 'roster' || leaf === 'overview' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input className={inputClass} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="teammate@example.com" />
            <select className={inputClass} value={role} onChange={(event) => setRole(event.target.value)}>
              <option value="viewer">viewer</option>
              <option value="billing">billing</option>
              <option value="operator">operator</option>
              <option value="owner">owner</option>
            </select>
            <ConsoleBtn variant="primary" disabled={!email.trim() || !selectedOrgId} onClick={() => void invite()}>
              Invite
            </ConsoleBtn>
          </div>
          <LeafTable
            columns={['Member', 'Role', 'Status']}
            rows={members
              .filter((row) => matchesQuery(`${text(row.invited_email)} ${text(row.email)} ${text(row.role)}`, search))
              .map((row) => ({
                id: text(row.id, text(row.user_id)),
                cells: [text(row.invited_email, text(row.email, text(row.user_id))), text(row.role), text(row.status, 'active')],
              }))}
            emptyTitle="No members loaded"
            emptyHint="Select an organization to list seats. Invite a teammate to add a pending row."
          />
        </div>
      ) : null}
      {leaf === 'events' || leaf === 'invites' ? (
        <LeafTable
          columns={['Invite', 'Status']}
          rows={invites.map((row, index) => ({
            id: text(row.id, String(index)),
            cells: [text(row.org_name, text(row.email, text(row.org_id))), text(row.status, 'pending')],
          }))}
          emptyTitle="No pending invites"
          emptyHint="Empty stays empty until an organization invite is waiting."
        />
      ) : null}
      {leaf === 'settings' ? (
        <div className="max-w-md space-y-2 rounded border border-hairline p-3">
          <Field label="Organization name">
            <input className={inputClass} value={orgName} onChange={(event) => setOrgName(event.target.value)} />
          </Field>
          <ConsoleBtn variant="primary" disabled={!orgName.trim() || state.busy} onClick={() => void createOrg()}>
            Create organization
          </ConsoleBtn>
        </div>
      ) : null}
    </LeafShell>
  );
}

export function MarketplaceLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/marketplace', '/api/marketplace/installs');
  const installs = asList(dataOf(state.payload).installs);
  const [listings, setListings] = useState<Record<string, unknown>[]>([]);
  const [search, setSearch] = useState('');
  const [slug, setSlug] = useState('');

  useEffect(() => {
    if (leaf === 'settings' || leaf === 'catalog') void loadListings();
    // Load published listings when the settings leaf opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaf]);

  async function loadListings() {
    const result = await getJson(`/api/marketplace/listings${search ? `?q=${encodeURIComponent(search)}` : ''}`);
    if (!result.ok) state.setError(result.error);
    else setListings(asList(dataOf(result.json).listings));
  }

  async function install() {
    state.setBusy(true);
    const result = await sendJson('/api/marketplace/installs', 'POST', { slug: slug.trim() });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  async function uninstall(nextSlug: string) {
    const result = await sendJson('/api/marketplace/installs', 'POST', { slug: nextSlug, action: 'uninstall' });
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      refreshing={state.refreshing}
      hasData={state.hasData}
      error={state.error}
      notice={state.notice}
      honesty="Enable module writes an entitlement. It does not download a package."
      metrics={[{ label: 'Enabled', value: installs.length }]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner connected={!state.error} provider="Marketplace" detail="Enable module writes an entitlement. It does not download a package." />
      <HonestMeter label="Enabled" value={installs.length} />
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter modules">
        <ConsoleBtn onClick={() => void loadListings()}>Load catalog</ConsoleBtn>
      </ConsoleToolbar>
      {leaf === 'records' || leaf === 'installs' || leaf === 'overview' ? (
        <LeafTable
          columns={['Module', 'Status', '']}
          rows={installs
            .filter((row) => {
              const listing = asRecord(row.listing);
              return matchesQuery(`${text(row.slug, text(listing.slug))} ${text(row.name, text(listing.name))} ${text(row.status)}`, search);
            })
            .map((row) => {
              const listing = asRecord(row.listing);
              const slugValue = text(row.slug, text(listing.slug));
              return {
                id: text(row.id, slugValue),
                cells: [
                  text(row.name, text(listing.name, slugValue)),
                  text(row.status, 'enabled'),
                  <ConsoleBtn key={slugValue} variant="danger" onClick={() => void uninstall(slugValue)}>
                    Disable
                  </ConsoleBtn>,
                ],
              };
            })}
          emptyTitle="No enabled modules"
          emptyHint="Enable a module from the catalog. This writes an entitlement only."
        />
      ) : null}
      {leaf === 'events' ? (
        <Unsupported title="Install events are not a separate feed" hint="Enabled modules are listed on Records. Catalog search uses /api/marketplace/listings." />
      ) : null}
      {leaf === 'settings' || leaf === 'catalog' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input className={inputClass} value={slug} onChange={(event) => setSlug(event.target.value)} placeholder="module-slug" />
            <ConsoleBtn variant="primary" disabled={!slug.trim()} onClick={() => void install()}>
              Enable module
            </ConsoleBtn>
          </div>
          <LeafTable
            columns={['Listing', 'Category', '']}
            rows={listings
              .filter((row) => matchesQuery(`${text(row.slug)} ${text(row.name)}`, search))
              .map((row) => ({
                id: text(row.slug, text(row.id)),
                cells: [
                  text(row.name, text(row.slug)),
                  text(row.category, '—'),
                  <ConsoleBtn
                    key={text(row.slug)}
                    onClick={() => {
                      setSlug(text(row.slug));
                    }}
                  >
                    Use slug
                  </ConsoleBtn>,
                ],
              }))}
            emptyTitle="Catalog not loaded"
            emptyHint="Load the module catalog to pick a slug."
          />
        </div>
      ) : null}
    </LeafShell>
  );
}

function ossSummary(row: Record<string, unknown>): string {
  const raw = text(row.role, text(row.summary, '—'));
  if (/s3-compatible/i.test(raw)) return 'Object store adapter for VaultHost storage blobs';
  return raw;
}

export function OpensourceLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/opensource', '/api/opensource/catalog');
  const payload = dataOf(state.payload);
  const catalog = asList(payload.catalog);
  const connectors = asList(payload.connectors);
  const [search, setSearch] = useState('');
  const rows = leaf === 'events' ? connectors : catalog;
  const filtered = useMemo(
    () => rows.filter((row) => matchesQuery(`${text(row.name, text(row.provider, text(row.id)))} ${text(row.status)} ${text(row.role, text(row.summary))}`, search)),
    [rows, search],
  );

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      refreshing={state.refreshing}
      hasData={state.hasData}
      error={state.error}
      notice={state.notice}
      honesty="Open-source stack reports adapter reachability. Unreachable stays unreachable."
      metrics={[
        { label: 'Catalog', value: catalog.length },
        { label: 'Connectors', value: connectors.length },
      ]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner connected={!state.error} provider="Open-source adapters" detail="Unreachable stays unreachable." />
      <HonestMeter label="Catalog" value={catalog.length} />
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter adapters" />
      {leaf === 'settings' ? (
        <Unsupported title="Adapter settings are read-only here" hint="This desk reports probe status. Writes stay on the owning product console." />
      ) : (
        <LeafTable
          columns={['Name', 'Family', 'Status', 'Summary']}
          rows={filtered.map((row, index) => ({
            id: text(row.id, text(row.provider, String(index))),
            cells: [
              text(row.name, text(row.provider, text(row.id))),
              text(row.family, text(row.license, '—')),
              text(row.status, 'unknown'),
              ossSummary(row),
            ],
          }))}
          emptyTitle="No adapters reported"
          emptyHint="Unreachable stays unreachable. Empty stays empty until the catalog returns rows."
        />
      )}
    </LeafShell>
  );
}

export function AccessSettingsLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/access', '/api/iam/whoami');
  const payload = asRecord(state.payload);
  const entities = asList(payload.entities);
  const grants = asList(payload.pamGrants);
  const [search, setSearch] = useState('');

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      refreshing={state.refreshing}
      hasData={state.hasData}
      error={state.error}
      notice={state.notice}
      honesty="Staff rights come from app_metadata on the server identity record."
      metrics={[{ label: 'Staff role', value: text(payload.staffRole, 'none') }]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner connected={!state.error} provider="IAM identity" detail="Staff rights come from app_metadata on the server identity record." />
      <HonestMeter label="Staff role" value={text(payload.staffRole, 'none')} />
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter access" />
      {leaf === 'records' || leaf === 'identity' || leaf === 'settings' || leaf === 'overview' ? (
        <div className="space-y-3">
          <p className="text-sm">
            Signed in as {text(payload.email, 'unknown')} · user {text(payload.userId)}
          </p>
          <LeafTable
            columns={['Entity', 'Id', 'Role', 'Source']}
            rows={entities
              .filter((row) => matchesQuery(`${text(row.entityType)} ${text(row.role)}`, search))
              .map((row, index) => ({
                id: `${text(row.entityType)}-${text(row.entityId, String(index))}`,
                cells: [text(row.entityType), text(row.entityId), text(row.role), text(row.source, 'binding')],
              }))}
            emptyTitle="No entity bindings"
            emptyHint="Customer self-binding appears after the identity record loads."
          />
        </div>
      ) : null}
      {leaf === 'events' || leaf === 'grants' ? (
        <LeafTable
          columns={['Grant', 'Action', 'Status', 'Expires']}
          rows={grants.map((row) => ({
            id: text(row.id),
            cells: [text(row.id), text(row.action), text(row.status), text(row.expires_at, text(row.expiresAt, '—'))],
          }))}
          emptyTitle="No PAM grants"
          emptyHint="Empty stays empty until a privileged grant is recorded."
        />
      ) : null}
    </LeafShell>
  );
}
