'use client';

import { useCallback, useEffect, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { useLeafGatewayConfirm, withGatewayOptions } from '@/components/portal/leaves/LeafGatewayConfirm';
import { asList, dataOf, getJson, mutationError, sendJson, text } from '@/components/portal/leaves/leafHttp';

const HONESTY =
  'Repositories stay on the git server attached to this deployment. Empty stays empty. Clone URLs appear only after the server records them.';

export default function GitDeskPage() {
  const [repos, setRepos] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const gateway = useLeafGatewayConfirm({ onSettled: () => load() });

  const load = useCallback(async () => {
    setLoading(true);
    const result = await getJson('/api/cloud/git');
    if (!result.ok) {
      setError(mutationError(result, 'Repositories could not be loaded.', 'Purchase a Pages plan before opening Git.'));
      setRepos([]);
    } else {
      setError(null);
      setRepos(asList(dataOf(result.json).repos));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createRepo(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!name.trim()) return;
    setBusy(true);
    const result = await sendJson('/api/cloud/git', 'POST', withGatewayOptions({ name: name.trim(), isPrivate: true }, tokens));
    setBusy(false);
    if (gateway.capture(result.json, (next) => createRepo(next))) return;
    if (!result.ok || result.status === 202) {
      setError(mutationError(result, 'The repository is waiting for confirmation on this desk.', 'Purchase a Pages plan before creating a repository.'));
      return;
    }
    setNotice('Repository recorded.');
    setName('');
    await load();
  }

  async function removeRepo(
    repo: Record<string, unknown>,
    tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string },
  ) {
    const id = text(repo.id, text(repo.name));
    if (!tokens && !window.confirm(`Delete repository ${text(repo.name, id)}?`)) return;
    setBusy(true);
    const result = await sendJson(`/api/cloud/git?id=${encodeURIComponent(id)}`, 'DELETE', withGatewayOptions({}, tokens));
    setBusy(false);
    if (gateway.capture(result.json, (next) => removeRepo(repo, next))) return;
    if (!result.ok || result.status === 202) {
      setError(mutationError(result, 'The repository delete is waiting for staff approval.', 'Purchase a Pages plan before deleting a repository.'));
      return;
    }
    setNotice('Repository deleted.');
    await load();
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Git"
        description="Create and delete repositories on the git server for this account."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/compute', label: 'Compute' },
          { label: 'Git' },
        ]}
      />
      <p className="rounded border border-hairline bg-ink-surface px-3 py-2 text-xs text-text-secondary-v4">{HONESTY}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <HonestMeter label="Repositories" value={loading ? null : repos.length} />
        <HonestMeter label="Adapter" value={error ? 'Unavailable' : 'Connected or empty'} />
      </div>
      {error ? <p className="text-sm text-error">{error}</p> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      <ConsoleToolbar>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Repository name"
          className="h-8 rounded border border-hairline bg-background px-2 text-sm"
        />
        <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void createRepo()}>
          Create repository
        </ConsoleBtn>
        <ConsoleBtn disabled={loading} onClick={() => void load()}>
          Refresh
        </ConsoleBtn>
      </ConsoleToolbar>
      {loading ? <p className="text-sm text-text-muted-v4">Loading repositories…</p> : null}
      {!loading && repos.length === 0 ? (
        <ConsoleEmpty title="No repositories" hint="Create a repository to store it on the git server." />
      ) : (
        <ul className="space-y-2">
          {repos.map((repo) => (
            <li key={text(repo.id, text(repo.name))} className="flex items-center justify-between rounded border border-hairline p-3">
              <div>
                <p className="text-sm font-medium">{text(repo.name, text(repo.full_name, 'Repository'))}</p>
                <p className="text-xs text-text-muted-v4">{text(repo.clone_url, 'Clone URL appears after the server records it.')}</p>
              </div>
              <ConsoleBtn disabled={busy} onClick={() => void removeRepo(repo)}>
                Delete
              </ConsoleBtn>
            </li>
          ))}
        </ul>
      )}
      {gateway.modal}
    </div>
  );
}
